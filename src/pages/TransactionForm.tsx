import { ArrowDownRight, ArrowLeftRight, ArrowUpRight, Check, ChevronLeft, Repeat, Sparkles, Undo2 } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { recurringApi, recurringTransfersApi, transactionsApi, transfersApi } from '../api/endpoints'
import type { Account, Category, PaymentMethod, Transaction, TransactionRequest, TransactionType, Transfer, TransferRequest } from '../api/types'
import { AccountAvatar } from '../components/AccountAvatar'
import { accountOptions } from '../components/accountOptions'
import { CategoryPicker } from '../components/CategoryPicker'
import { Combobox, type ComboboxOption } from '../components/Combobox'
import { RecurrenceFields, type Recurrence } from '../components/RecurrenceFields'
import { DatePicker } from '../components/DatePicker'
import { Select } from '../components/Select'
import { ErrorMessage, Field, FormActions, Segmented } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { autoDescription } from '../lib/autoDescription'
import { guessCategoryFromText, normalizeText } from '../lib/categoryGuess'
import { formatDate, formatMoney, ownedBalance, paymentMethodLabels, today } from '../lib/format'
import { isSubscriptionCategory } from '../lib/recurrence'
import { inputClass } from '../lib/styles'

/** Dias hacia atras en los que se buscan gastos para vincular una devolucion. */
const REIMBURSE_DAYS = 90

function shiftDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

interface Props {
  transaction?: Transaction
  /** Traspaso entre cuentas propias que se edita (en lugar de un movimiento). */
  transfer?: Transfer
  accounts: Account[]
  categories: Category[]
  onSaved: () => void
  onCancel: () => void
}

type Kind = TransactionType | 'TRANSFER'

export default function TransactionForm({ transaction, transfer, accounts, categories, onSaved, onCancel }: Props) {
  const creating = !transaction && !transfer
  const [type, setType] = useState<TransactionType>(transaction?.type ?? 'EXPENSE')
  // Traspaso entre cuentas propias: no es ingreso ni gasto
  const [isTransfer, setIsTransfer] = useState(transfer !== undefined)
  const [fromAccountId, setFromAccountId] = useState(transfer?.fromAccountId ? String(transfer.fromAccountId) : '')
  const [toAccountId, setToAccountId] = useState(transfer?.toAccountId ? String(transfer.toAccountId) : '')
  const [amount, setAmount] = useState(transaction ? String(transaction.amount) : transfer ? String(transfer.amount) : '')
  const [date, setDate] = useState(transaction?.transactionDate ?? transfer?.transferDate ?? today())
  const [description, setDescription] = useState(transaction?.description ?? transfer?.description ?? '')
  const [categoryId, setCategoryId] = useState<number | null>(transaction?.categoryId ?? null)
  const [accountId, setAccountId] = useState(transaction?.accountId ? String(transaction.accountId) : '')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>(transaction?.paymentMethod ?? '')
  // Las notas ya no se editan aqui: las que tuviera se conservan al guardar
  const notes = transaction?.notes ?? transfer?.notes ?? ''
  // Al crearlo se puede marcar que se repite: se crea tambien el recurrente, con este como primera repeticion
  const [repeat, setRepeat] = useState(false)
  const [recurrence, setRecurrence] = useState<Recurrence>({ frequency: 'MONTHLY', endDate: '' })
  // Destinatario (gasto) o remitente (ingreso) de un Bizum; se guarda en el campo counterparty de la API
  const [counterparty, setCounterparty] = useState(transaction?.counterparty ?? '')
  const isBizum = paymentMethod === 'BIZUM'
  const bizums = useApi(['transactions', 'bizum'], () => transactionsApi.list({ paymentMethod: 'BIZUM' }))
  // Bizum recibido que devuelve (parte de) un gasto ya apuntado: no cuenta como ingreso, reduce ese gasto
  const [reimbursedId, setReimbursedId] = useState<number | null>(transaction?.reimbursedTransactionId ?? null)
  const canReimburse = isBizum && type === 'INCOME'
  const reimbursable = useReimbursableExpenses(canReimburse, date, reimbursedId, transaction)
  const [saving, setSaving] = useState(false)
  // En dos pasos, para que todo quepa sin desplazarse: 1) que y cuanto, 2) cuando y de donde
  const [step, setStep] = useState<1 | 2>(1)
  const [error, setError] = useState<unknown>()

  // Destinatarios (o remitentes) ya usados: de mas a menos Bizums de este tipo; los del otro tipo, despues
  const people = new Map<string, { name: string; count: number; total: number }>()
  for (const t of bizums.data ?? []) {
    const name = t.counterparty?.trim()
    if (!name || t.id === transaction?.id) continue
    const key = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const person = people.get(key) ?? { name, count: 0, total: 0 }
    person.total += 1
    if (t.type === type) person.count += 1
    people.set(key, person)
  }
  const counterpartyOptions: ComboboxOption[] = [...people.values()]
    .sort((a, b) => b.count - a.count || b.total - a.total || a.name.localeCompare(b.name))
    .map((p) => ({
      value: p.name,
      hint: p.count > 0 ? `${p.count} ${type === 'INCOME' ? (p.count === 1 ? 'recibido' : 'recibidos') : p.count === 1 ? 'envío' : 'envíos'}` : undefined,
    }))

  const typeCategories = categories.filter((c) => c.type === type)

  // Categoria del ultimo movimiento del ultimo medio año con la misma descripcion ("Mercadona" -> Supermercado)
  const recent = useApi(['transactions', 'recent', type], () => transactionsApi.list({ type, from: shiftDays(today(), -180) }))
  // Categoria puesta sola a partir de la descripcion (null si la ha elegido la persona o no hay ninguna puesta sola)
  const [autoCategoryId, setAutoCategoryId] = useState<number | null>(null)

  /**
   * Categoria que toca a una descripcion: la de la ultima vez que se apunto igual (ultimo medio año) o, si no, la que
   * sugieren sus palabras ("Vuelos" -> Viajes, "Cena" -> Restaurantes).
   */
  function suggestedCategory(text: string): number | null {
    const key = normalizeText(text)
    if (key.length < 3) return null
    // La API los da del mas reciente al mas antiguo: vale el primero que coincida
    const previous = (recent.data ?? []).find((t) => t.categoryId != null && t.id !== transaction?.id && normalizeText(t.description) === key)
    if (previous?.categoryId != null && typeCategories.some((c) => c.id === previous.categoryId)) return previous.categoryId
    return guessCategoryFromText(text, typeCategories)?.id ?? null
  }

  /**
   * Al escribir la descripcion de uno nuevo, se completa la categoria segun lo escrito. Nunca cambia una elegida a mano:
   * solo rellena una vacia o corrige la que puso sola.
   */
  function changeDescription(text: string) {
    setDescription(text)
    if (!creating || isTransfer) return
    if (categoryId != null && categoryId !== autoCategoryId) return
    const next = suggestedCategory(text)
    setCategoryId(next)
    setAutoCategoryId(next)
  }

  const isIncome = !isTransfer && type === 'INCOME'
  const kind: Kind = isTransfer ? 'TRANSFER' : type

  function changeKind(next: Kind) {
    if (next === 'TRANSFER') {
      setIsTransfer(true)
      return
    }
    setIsTransfer(false)
    changeType(next)
  }

  const suggest = (catId: number | null, d: string) => autoDescription(categories.find((c) => c.id === catId), d)
  // Ultima descripcion puesta automaticamente. Al editar, solo si la guardada coincide con la que tocaria.
  const [autoText, setAutoText] = useState<string | null>(() => {
    if (!transaction) return null
    const s = suggest(transaction.categoryId ?? null, transaction.transactionDate)
    return s && s === transaction.description ? s : null
  })
  const isAuto = autoText !== null && description === autoText

  /** Recalcula la descripcion automatica si la actual esta vacia o tambien es automatica (nunca pisa lo escrito a mano). */
  function refreshDescription(catId: number | null, d: string) {
    if (description.trim() !== '' && !isAuto) return
    const next = suggest(catId, d)
    setDescription(next ?? '')
    setAutoText(next)
  }

  function changeCategory(next: number | null) {
    setCategoryId(next)
    setAutoCategoryId(null)
    refreshDescription(next, date)
  }

  function changeDate(next: string) {
    setDate(next)
    refreshDescription(categoryId, next)
  }

  function changeType(next: TransactionType) {
    setType(next)
    // La categoria tiene que ser del mismo tipo que el movimiento
    if (!categories.some((c) => c.id === categoryId && c.type === next)) changeCategory(null)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    // El primer paso solo pasa al segundo (el navegador ya ha validado sus campos)
    if (step === 1) {
      setStep(2)
      return
    }
    setSaving(true)
    setError(undefined)
    if (isTransfer) {
      await saveTransfer()
      return
    }
    const data: TransactionRequest = {
      type,
      amount: Number(amount.replace(',', '.')),
      transactionDate: date,
      description: description.trim(),
      categoryId,
      accountId: accountId ? Number(accountId) : null,
      paymentMethod: paymentMethod || null,
      notes: notes.trim() || null,
      // Campos que el formulario aun no edita: se conservan al actualizar
      currency: transaction?.currency,
      // Con Bizum, el destinatario o remitente escrito; con otro medio de pago se conserva el que hubiera
      counterparty: isBizum ? counterparty.trim() || null : (transaction?.counterparty ?? null),
      // Solo los ingresos devuelven gastos; con Bizum se elige aqui, con otro medio se conserva el que hubiera
      reimbursedTransactionId: type !== 'INCOME' ? null : isBizum ? reimbursedId : (transaction?.reimbursedTransactionId ?? null),
    }
    try {
      if (transaction) {
        await transactionsApi.update(transaction.id, data)
      } else {
        const created = await transactionsApi.create(data)
        if (repeat) {
          await recurringApi.create({
            type,
            amount: data.amount,
            description: data.description,
            frequency: recurrence.frequency,
            startDate: date,
            endDate: recurrence.endDate || null,
            // Es una suscripcion si su categoria es la de suscripciones
            subscription: type === 'EXPENSE' && isSubscriptionCategory(categories.find((c) => c.id === categoryId)?.name),
            categoryId,
            accountId: data.accountId,
            notes: data.notes,
            fromTransactionId: created.id,
          })
        }
      }
      onSaved()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  async function saveTransfer() {
    if (!fromAccountId || !toAccountId) {
      setError(new Error('Elige la cuenta de origen y la de destino'))
      setSaving(false)
      return
    }
    const data: TransferRequest = {
      fromAccountId: Number(fromAccountId),
      toAccountId: Number(toAccountId),
      amount: Number(amount.replace(',', '.')),
      transferDate: date,
      description: description.trim() || null,
      notes: notes.trim() || null,
      // Campos que el formulario aun no edita: se conservan al actualizar
      method: transfer?.method,
    }
    try {
      if (transfer) {
        await transfersApi.update(transfer.id, data)
      } else {
        const created = await transfersApi.create(data)
        if (repeat) {
          await recurringTransfersApi.create({
            fromAccountId: data.fromAccountId,
            toAccountId: data.toAccountId,
            amount: data.amount,
            description: data.description,
            frequency: recurrence.frequency,
            startDate: date,
            endDate: recurrence.endDate || null,
            notes: data.notes,
            fromTransferId: created.id,
          })
        }
      }
      onSaved()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
      <StepDots step={step} />
      {step === 1 && (
        <>
          {/* Tipo. Un traspaso solo se elige al crear (un movimiento no se convierte en traspaso ni al reves) */}
          {!transfer && (
            <div className="flex justify-center">
              <Segmented<Kind>
                value={kind}
                onChange={changeKind}
                options={[
                  { value: 'EXPENSE', label: 'Gasto', icon: ArrowDownRight, indicatorClassName: 'bg-expense/15 ring-1 ring-expense/30', activeClassName: 'text-expense-text' },
                  { value: 'INCOME', label: 'Ingreso', icon: ArrowUpRight, indicatorClassName: 'bg-income/15 ring-1 ring-income/30', activeClassName: 'text-income-text' },
                  ...(creating ? [{ value: 'TRANSFER' as const, label: 'Traspaso', icon: ArrowLeftRight, indicatorClassName: 'bg-primary-400/15 ring-1 ring-primary-400/30', activeClassName: 'text-primary-200' }] : []),
                ]}
              />
            </div>
          )}

          {transaction?.recurringTransactionId != null && (
            <p className="flex items-center gap-2 rounded-xl bg-white/[0.03] px-3 py-2 text-xs text-slate-400 ring-1 ring-white/[0.06]">
              <Repeat className="size-3.5 shrink-0 text-primary-300" />
              <span>
                Lo generó un recurrente. Aquí solo cambias este; los siguientes, en{' '}
                <Link to="/recurrentes" className="font-medium text-primary-300 hover:text-primary-200">
                  Recurrentes
                </Link>
                .
              </span>
            </p>
          )}

          {/* Importe grande. El teclado solo sale solo al crear: al editar casi nunca se cambia el importe */}
          <div className="text-center">
            <span className="block text-[11px] font-semibold tracking-[0.18em] text-slate-500 uppercase">Cantidad</span>
            <div className="inline-flex items-baseline gap-1">
              <input
                aria-label="Importe"
                className="w-48 bg-transparent text-center text-[2.5rem] leading-[1.15] font-bold tracking-tight text-white tabular-nums placeholder:text-slate-700 focus:outline-none"
                inputMode="decimal"
                enterKeyHint="next"
                required
                placeholder="0,00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                autoFocus={creating}
              />
              <span className="text-3xl font-semibold text-slate-500">€</span>
            </div>
          </div>

          <Field label="Descripción">
            <div className="relative">
              <input
                className={`${inputClass} ${isAuto ? 'pr-16' : ''}`}
                required={!isTransfer}
                maxLength={255}
                enterKeyHint="done"
                placeholder={isTransfer ? 'Ahorro mensual · opcional' : 'Compra semanal'}
                value={description}
                onChange={(e) => changeDescription(e.target.value)}
              />
              {isAuto && (
                <span
                  className="pointer-events-none absolute top-1/2 right-3 inline-flex -translate-y-1/2 items-center gap-1 text-[10px] font-semibold tracking-wide text-primary-300 uppercase"
                  title="Descripción automática según la categoría y la fecha. Escribe para cambiarla."
                >
                  <Sparkles className="size-3" />
                  Auto
                </span>
              )}
            </div>
          </Field>

          {!isTransfer && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Categoría">
                <CategoryPicker
                  categories={typeCategories}
                  value={categoryId}
                  onChange={changeCategory}
                  emptyText={`No hay categorías de ${isIncome ? 'ingresos' : 'gastos'}. Puedes crearlas en «Categorías».`}
                />
              </Field>
              <Field label="Medio de pago">
                <Select<PaymentMethod | ''>
                  aria-label="Medio de pago"
                  value={paymentMethod}
                  onChange={setPaymentMethod}
                  options={[{ value: '', label: '—' }, ...(Object.entries(paymentMethodLabels) as [PaymentMethod, string][]).map(([value, label]) => ({ value, label }))]}
                />
              </Field>
            </div>
          )}

        </>
      )}

      {step === 2 && (
        <>
          <StepSummary
            amount={amount}
            description={description}
            detail={isTransfer ? 'Traspaso' : (categories.find((c) => c.id === categoryId)?.name ?? 'Sin categoría')}
            tone={isTransfer ? 'transfer' : isIncome ? 'income' : 'expense'}
            onBack={() => setStep(1)}
          />

          {/* Fecha: hoy y ayer a un toque; otra, escrita o en el calendario */}
          <Group label="Fecha">
            <div className="flex gap-2">
              {[
                { label: 'Hoy', value: today() },
                { label: 'Ayer', value: shiftDays(today(), -1) },
              ].map((d) => (
                <QuickChip key={d.label} selected={date === d.value} onClick={() => changeDate(d.value)}>
                  {d.label}
                </QuickChip>
              ))}
              <div className="min-w-0 flex-1">
                <DatePicker aria-label="Fecha" required value={date} onChange={changeDate} />
              </div>
              {/* Al crearlo, se puede marcar que se repite (en la misma fila, para no ocupar otra) */}
              {creating && (
                <button
                  type="button"
                  onClick={() => setRepeat((v) => !v)}
                  aria-pressed={repeat}
                  aria-label="Se repite"
                  title="Se repite"
                  className={`grid size-10 shrink-0 place-items-center rounded-full transition-all active:scale-[0.95] ${
                    repeat ? 'bg-primary-400/15 text-primary-200 ring-1 ring-primary-400/50' : 'text-slate-400 ring-1 ring-white/[0.1] hover:text-white hover:ring-white/25'
                  }`}
                >
                  <Repeat className="size-4" />
                </button>
              )}
            </div>
            {creating && repeat && (
              <div className="mt-3 animate-fade-in space-y-3 rounded-2xl p-4 ring-1 ring-white/[0.08]">
                <p className="flex items-center gap-2 text-sm font-medium text-slate-200">
                  <Repeat className="size-4 text-primary-300" /> Se repite
                </p>
                <RecurrenceFields value={recurrence} onChange={setRecurrence} startDate={date} />
                <p className="text-xs text-slate-500">Este cuenta como el primero; los siguientes se apuntarán solos en cada fecha.</p>
              </div>
            )}
          </Group>

          {isTransfer && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Desde">
                <Select
                  aria-label="Cuenta de origen"
                  value={fromAccountId}
                  onChange={setFromAccountId}
                  options={[{ value: '', label: 'Elige cuenta' }, ...accountOptions(accounts, { keepId: transfer?.fromAccountId })]}
                />
              </Field>
              <Field label="Hacia">
                <Select
                  aria-label="Cuenta de destino"
                  value={toAccountId}
                  onChange={setToAccountId}
                  options={[
                    { value: '', label: 'Elige cuenta' },
                    ...accountOptions(accounts, { keepId: transfer?.toAccountId }).filter((o) => o.value !== fromAccountId),
                  ]}
                />
              </Field>
            </div>
          )}

          {!isTransfer && (
            <>
              <Group label="Cuenta">
                {/* Sin cuentas de dinero bloqueado (depositos, inversiones...), salvo la que ya tuviera el movimiento */}
                <AccountCards
                  accounts={accountOptions(accounts, { onlySpendable: true, keepId: transaction?.accountId })
                    .map((o) => accounts.find((a) => String(a.id) === o.value))
                    .filter((a): a is Account => a !== undefined)}
                  value={accountId}
                  onChange={setAccountId}
                />
              </Group>

              {isBizum && (
                <Field label={isIncome ? 'Remitente del Bizum' : 'Destinatario del Bizum'} className="animate-fade-in">
                  <Combobox
                    aria-label={isIncome ? 'Remitente del Bizum' : 'Destinatario del Bizum'}
                    maxLength={100}
                    placeholder={isIncome ? '¿Quién te lo ha enviado?' : '¿A quién se lo envías?'}
                    newLabel={isIncome ? 'Nuevo remitente' : 'Nuevo destinatario'}
                    value={counterparty}
                    onChange={setCounterparty}
                    options={counterpartyOptions}
                  />
                </Field>
              )}

              {canReimburse && (
                <Field label="¿Devuelve un gasto?" className="animate-fade-in">
                  <Select<string>
                    aria-label="Gasto que devuelve"
                    value={reimbursedId == null ? '' : String(reimbursedId)}
                    onChange={(v) => setReimbursedId(v ? Number(v) : null)}
                    options={[
                      { value: '', label: 'No, es un ingreso' },
                      ...reimbursable.map(({ expense, pending }) => ({
                        value: String(expense.id),
                        label: expense.description,
                        hint: `${formatDate(expense.transactionDate)} · quedan ${formatMoney(pending, expense.currency)} de ${formatMoney(expense.amount, expense.currency)}`,
                        icon: <Undo2 className="size-4 text-slate-500" />,
                      })),
                    ]}
                  />
                </Field>
              )}
        </>
      )}

        </>
      )}

      <ErrorMessage error={error} />
      <FormActions
        wide
        onCancel={onCancel}
        saving={saving}
        submitLabel={step === 1 ? 'Siguiente' : isTransfer ? 'Guardar traspaso' : 'Guardar movimiento'}
      />
    </form>
  )
}

/**
 * Cuentas como tarjetas pequeñas: en movil, en una fila que se desliza; en PC, todas a la vista en una cuadricula.
 * Logo, nombre y saldo. La elegida lleva borde verde y un check;
 * tocarla otra vez la quita (movimiento sin cuenta).
 */
function AccountCards({ accounts, value, onChange }: { accounts: Account[]; value: string; onChange: (id: string) => void }) {
  if (accounts.length === 0) return <p className="text-sm text-slate-500">No tienes cuentas para elegir.</p>
  return (
    <div className="-mx-5 flex snap-x scroll-px-5 gap-2 overflow-x-auto px-5 pt-0.5 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pt-1.5 sm:pb-0 [&::-webkit-scrollbar]:hidden">
      {accounts.map((a) => {
        const selected = value === String(a.id)
        return (
          <button
            key={a.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(selected ? '' : String(a.id))}
            className={`relative flex w-32 shrink-0 snap-start items-center gap-2 rounded-xl py-2 pr-5 pl-2.5 text-left sm:w-auto transition-[background-color,box-shadow,transform] duration-200 active:scale-[0.97] ${
              selected ? 'bg-primary-400/[0.08] ring-2 ring-primary-400' : 'bg-white/[0.03] ring-1 ring-white/[0.08] hover:ring-white/20'
            }`}
          >
            <AccountAvatar account={a} className="size-7" iconClassName="size-3.5" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium text-slate-100">{a.name}</span>
              <span className="block truncate text-[11px] text-slate-500 tabular-nums">{formatMoney(ownedBalance(a), a.currency)}</span>
            </span>
            <span
              className={`absolute top-1 right-1 grid size-4 place-items-center rounded-full bg-primary-400 text-slate-950 transition-[opacity,transform] duration-200 ${
                selected ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
              }`}
            >
              <Check className="size-2.5" strokeWidth={3.5} />
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** Indicador del paso: dos rayitas, la del paso actual mas larga y verde. */
function StepDots({ step }: { step: 1 | 2 }) {
  return (
    <div className="flex justify-center gap-1.5" aria-label={`Paso ${step} de 2`} role="img">
      {[1, 2].map((n) => (
        <span
          key={n}
          className={`h-1 rounded-full transition-all duration-300 ease-smooth ${n === step ? 'w-6 bg-primary-400' : 'w-3 bg-white/15'}`}
        />
      ))}
    </div>
  )
}

/** Resumen del primer paso al principio del segundo: tocarlo vuelve atras para cambiarlo. */
function StepSummary({
  amount,
  description,
  detail,
  tone,
  onBack,
}: {
  amount: string
  description: string
  detail: string
  tone: 'income' | 'expense' | 'transfer'
  onBack: () => void
}) {
  const value = Number(amount.replace(',', '.'))
  return (
    <button
      type="button"
      onClick={onBack}
      className="flex w-full animate-fade-in items-center gap-3 rounded-2xl bg-white/[0.03] px-4 py-3 text-left ring-1 ring-white/[0.07] transition-colors active:bg-white/[0.06]"
    >
      <ChevronLeft className="size-4 shrink-0 text-slate-500" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-slate-100">{description.trim() || 'Sin descripción'}</span>
        <span className="block truncate text-xs text-slate-500">{detail}</span>
      </span>
      <span
        className={`text-lg font-semibold whitespace-nowrap tabular-nums ${
          tone === 'income' ? 'text-income-text' : tone === 'expense' ? 'text-expense-text' : 'text-white'
        }`}
      >
        {Number.isFinite(value) ? formatMoney(value) : amount}
      </span>
    </button>
  )
}

/** Grupo con titulo como Field, pero sin <label>: dentro hay varios botones, y un label los pulsaria al tocar el titulo. */
function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <span className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">{label}</span>
      {children}
    </div>
  )
}

/** Pastilla de opcion rapida (fecha, medio de pago), con buen tamaño para el dedo. */
function QuickChip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`inline-flex h-10 shrink-0 items-center rounded-full px-4 text-sm transition-all active:scale-[0.97] ${
        selected ? 'bg-primary-400/15 font-medium text-primary-100 ring-1 ring-primary-400/50' : 'text-slate-300 ring-1 ring-white/[0.1] hover:text-white hover:ring-white/25'
      }`}
    >
      {children}
    </button>
  )
}

/**
 * Gastos a los que puede ir una devolucion: los de los ultimos REIMBURSE_DAYS dias hasta la fecha del ingreso que aun
 * tienen algo pendiente de devolver, del mas reciente al mas antiguo. El ya vinculado aparece siempre, aunque sea antiguo.
 * Lo pendiente no cuenta lo que devuelve este mismo ingreso (al editarlo).
 */
function useReimbursableExpenses(enabled: boolean, date: string, linkedId: number | null, transaction?: Transaction) {
  const from = shiftDays(date, -REIMBURSE_DAYS)
  const expenses = useApi(['transactions', 'reimbursable', enabled, from, date], () =>
    enabled ? transactionsApi.list({ type: 'EXPENSE', from, to: date }) : Promise.resolve([]),
  )
  const list = expenses.data ?? []
  const savedLink = transaction?.reimbursedTransactionId ?? null
  const missingLinked = enabled && linkedId != null && !list.some((e) => e.id === linkedId) ? linkedId : null
  const linked = useApi(['transactions', 'one', missingLinked], () => (missingLinked == null ? Promise.resolve(null) : transactionsApi.get(missingLinked)))

  const all = linked.data && linked.data.id === missingLinked ? [...list, linked.data] : list
  return all
    .map((expense) => ({
      expense,
      pending: expense.netAmount + (transaction && expense.id === savedLink ? transaction.amount : 0),
    }))
    .filter(({ expense, pending }) => pending > 0 || expense.id === linkedId)
    .sort((a, b) => b.expense.transactionDate.localeCompare(a.expense.transactionDate) || b.expense.id - a.expense.id)
}
