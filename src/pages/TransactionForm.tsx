import { ArrowDownRight, ArrowLeftRight, ArrowUpRight, Repeat, Sparkles, Undo2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { recurringApi, recurringTransfersApi, transactionsApi, transfersApi } from '../api/endpoints'
import type { Account, Category, PaymentMethod, Transaction, TransactionRequest, TransactionType, Transfer, TransferRequest } from '../api/types'
import { accountOptions } from '../components/accountOptions'
import { Combobox, type ComboboxOption } from '../components/Combobox'
import { RecurrenceFields, type Recurrence } from '../components/RecurrenceFields'
import { DatePicker } from '../components/DatePicker'
import { Select } from '../components/Select'
import { ErrorMessage, Field, FormActions, Segmented } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { autoDescription } from '../lib/autoDescription'
import { formatDate, formatMoney, paymentMethodLabels, today } from '../lib/format'
import { isSubscriptionCategory } from '../lib/recurrence'
import { inputClass } from '../lib/styles'
import CategoryIcon from '../components/CategoryIcon'
import { categoryColor, tint } from '../lib/theme'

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
  const [notes, setNotes] = useState(transaction?.notes ?? transfer?.notes ?? '')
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
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Tipo. Un traspaso solo se elige al crear (un movimiento no se convierte en traspaso ni al reves) */}
      {!transfer && (
        <Segmented<Kind>
          fullWidth
          size="md"
          value={kind}
          onChange={changeKind}
          options={[
            { value: 'EXPENSE', label: 'Gasto', icon: ArrowDownRight, indicatorClassName: 'bg-expense/15 ring-1 ring-expense/30', activeClassName: 'text-expense-text' },
            { value: 'INCOME', label: 'Ingreso', icon: ArrowUpRight, indicatorClassName: 'bg-income/15 ring-1 ring-income/30', activeClassName: 'text-income-text' },
            ...(creating ? [{ value: 'TRANSFER' as const, label: 'Traspaso', icon: ArrowLeftRight, indicatorClassName: 'bg-primary-400/15 ring-1 ring-primary-400/30', activeClassName: 'text-primary-200' }] : []),
          ]}
        />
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

      {/* Importe grande */}
      <div className="text-center">
        <div className="inline-flex items-baseline gap-1">
          {!isTransfer && <span className={`text-2xl font-semibold ${isIncome ? 'text-income-text' : 'text-expense-text'}`}>{isIncome ? '+' : '−'}</span>}
          <input
            aria-label="Importe"
            className="w-44 bg-transparent text-center text-4xl font-bold tracking-tight text-white tabular-nums placeholder:text-slate-700 focus:outline-none"
            inputMode="decimal"
            required
            placeholder="0,00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            autoFocus
          />
          <span className="text-2xl font-semibold text-slate-500">€</span>
        </div>
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-3">
        <Field label="Descripción">
          <div className="relative">
            <input
              className={`${inputClass} ${isAuto ? 'pr-16' : ''}`}
              required={!isTransfer}
              maxLength={255}
              placeholder={isTransfer ? 'Ahorro mensual · opcional' : 'Compra semanal'}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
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
        <Field label="Fecha">
          <DatePicker aria-label="Fecha" required value={date} onChange={changeDate} />
        </Field>
      </div>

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
      {/* Categoria como pastillas */}
      <div>
        <span className="mb-1.5 block text-xs font-medium tracking-wide text-slate-400 uppercase">Categoría</span>
        {typeCategories.length === 0 ? (
          <p className="text-sm text-slate-500">No hay categorías de {isIncome ? 'ingresos' : 'gastos'}. Puedes crearlas en «Categorías».</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {typeCategories.map((c) => {
              const selected = categoryId === c.id
              const color = categoryColor(c)
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => changeCategory(selected ? null : c.id)}
                  className={`inline-flex items-center gap-2 rounded-full py-1 pr-3.5 pl-1 text-sm transition-all ${
                    selected ? 'text-white ring-1' : 'text-slate-400 ring-1 ring-white/[0.08] hover:text-slate-200 hover:ring-white/20'
                  }`}
                  style={selected ? { backgroundColor: tint(color, 0.14), boxShadow: `inset 0 0 0 1px ${tint(color, 0.6)}` } : undefined}
                >
                  <span className="grid size-6 place-items-center rounded-full" style={{ backgroundColor: tint(color, 0.18), color }}>
                    <CategoryIcon name={c.name} className="size-3.5" />
                  </span>
                  {c.name}
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Cuenta">
          <Select
            aria-label="Cuenta"
            value={accountId}
            onChange={setAccountId}
            options={[
              { value: '', label: 'Sin cuenta' },
              // Sin cuentas de dinero bloqueado (depositos, inversiones...), salvo la que ya tuviera el movimiento
              ...accountOptions(accounts, { onlySpendable: true, keepId: transaction?.accountId }),
            ]}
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

      {creating && (
        <div className="space-y-4 rounded-2xl px-4 py-3 ring-1 ring-white/[0.08]">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm text-slate-200">
              <Repeat className="size-4 text-slate-400" />
              Se repite
            </span>
            <input type="checkbox" className="peer sr-only" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
            <span className="relative h-6 w-11 shrink-0 rounded-full bg-slate-700 transition-colors peer-checked:bg-primary-400 peer-focus-visible:ring-2 peer-focus-visible:ring-primary-300 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
          </label>
          {repeat && (
            <div className="animate-fade-in space-y-3 pb-1">
              <RecurrenceFields value={recurrence} onChange={setRecurrence} startDate={date} />
              <p className="text-xs text-slate-500">Este cuenta como el primero; los siguientes se apuntarán solos en cada fecha.</p>
            </div>
          )}
        </div>
      )}

      <Field label="Notas">
        <textarea className={inputClass} rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>

      <ErrorMessage error={error} />
      <FormActions onCancel={onCancel} saving={saving} />
    </form>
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
