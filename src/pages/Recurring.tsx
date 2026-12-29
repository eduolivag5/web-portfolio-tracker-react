import { ArrowDownRight, ArrowLeftRight, ArrowUpRight, Pause, Pencil, Play, Plus, Repeat, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { accountsApi, categoriesApi, recurringApi, recurringTransfersApi } from '../api/endpoints'
import type { Account, Category, RecurringTransaction, RecurringTransactionRequest, RecurringTransfer, RecurringTransferRequest } from '../api/types'
import { accountOptions } from '../components/accountOptions'
import CategoryIcon from '../components/CategoryIcon'
import { MerchantAvatar } from '../components/MerchantAvatar'
import { DatePicker } from '../components/DatePicker'
import { RecurrenceFields, type Recurrence } from '../components/RecurrenceFields'
import { RecurringCalendar } from '../components/RecurringCalendar'
import { RecurringTimeline } from '../components/RecurringTimeline'
import { Select } from '../components/Select'
import { SwipeableRow } from '../components/SwipeableRow'
import { Button, EmptyState, ErrorMessage, Field, FormActions, IconButton, Kpi, KpiStrip, LoadingRows, Modal, PageHeader, Section, Segmented } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { formatDate, formatMoney, frequencyLabels, today } from '../lib/format'
import { inputClass } from '../lib/styles'
import { merchantLogo } from '../lib/merchants'
import { isSubscriptionCategory } from '../lib/recurrence'
import { buildEntries } from '../lib/recurringEntries'
import { categoryColor, tint } from '../lib/theme'

/**
 * Como se agrupa un recurrente: gasto, ingreso o traspaso entre cuentas propias. Las suscripciones son gastos con la
 * categoria Suscripciones: se listan aparte, pero se crean como un gasto mas.
 */
type Kind = 'EXPENSE' | 'SUBSCRIPTION' | 'INCOME' | 'TRANSFER'
type FormKind = Exclude<Kind, 'SUBSCRIPTION'>

/** Un recurrente, sea ingreso, gasto o traspaso, con lo que hace falta para listarlo. */
type Item =
  | { kind: Exclude<Kind, 'TRANSFER'>; key: string; r: RecurringTransaction }
  | { kind: 'TRANSFER'; key: string; r: RecurringTransfer }

const DAYS_AHEAD = 30

const kindLabels: Record<Kind, string> = { EXPENSE: 'Gasto', SUBSCRIPTION: 'Suscripción', INCOME: 'Ingreso', TRANSFER: 'Traspaso' }

function kindOf(r: RecurringTransaction): Exclude<Kind, 'TRANSFER'> {
  if (r.type === 'INCOME') return 'INCOME'
  return isSubscriptionCategory(r.categoryName) ? 'SUBSCRIPTION' : 'EXPENSE'
}

export default function Recurring() {
  const recurring = useApi(['recurring'], () => recurringApi.list())
  const transfers = useApi(['recurring-transfers'], () => recurringTransfersApi.list())
  const summary = useApi(['recurring', 'summary'], () => recurringApi.summary())
  const upcoming = useApi(['recurring', 'upcoming', DAYS_AHEAD], () => recurringApi.upcoming(DAYS_AHEAD))
  const upcomingTransfers = useApi(['recurring-transfers', 'upcoming', DAYS_AHEAD], () => recurringTransfersApi.upcoming(DAYS_AHEAD))
  const accounts = useApi(['accounts', { onlyActive: true }], () => accountsApi.list(true))
  const categories = useApi(['categories'], () => categoriesApi.list())
  const [editing, setEditing] = useState<Item | 'new' | null>(null)
  const [actionError, setActionError] = useState<unknown>()

  const items: Item[] = [
    ...(recurring.data ?? []).map((r) => ({ kind: kindOf(r), key: `r-${r.id}`, r })),
    ...(transfers.data ?? []).map((r) => ({ kind: 'TRANSFER' as const, key: `t-${r.id}`, r })),
  ]
  const byKind = (kind: Kind) => items.filter((i) => i.kind === kind)

  // Resumen en la moneda principal (la primera que da la API, normalmente EUR)
  const s = summary.data?.[0]
  // Suscripciones: los gastos recurrentes vigentes con la categoria Suscripciones
  const subscriptions = byKind('SUBSCRIPTION').filter((i) => i.r.active && i.r.nextDate)
  const subscriptionsMonthly = subscriptions.reduce((sum, i) => sum + i.r.monthlyAmount, 0)
  const subscriptionsAnnual = subscriptions.reduce((sum, i) => sum + i.r.annualAmount, 0)
  const transfersMonthly = (transfers.data ?? []).filter((r) => r.active && r.nextDate).reduce((sum, r) => sum + r.monthlyAmount, 0)
  const ready = recurring.data !== undefined && transfers.data !== undefined
  const kpi = (value: string) => (summary.data && transfers.data ? value : summary.error ? '—' : undefined)

  // Proximos cobros, pagos y traspasos, por fecha
  const next = buildEntries(upcoming.data ?? [], upcomingTransfers.data ?? [], recurring.data ?? [], categories.data ?? [])

  function reload() {
    recurring.reload()
  }

  async function toggleActive(item: Item) {
    setActionError(undefined)
    try {
      if (item.kind === 'TRANSFER') await recurringTransfersApi.update(item.r.id, { ...transferRequest(item.r), active: !item.r.active })
      else await recurringApi.update(item.r.id, { ...transactionRequest(item.r), active: !item.r.active })
      reload()
    } catch (err) {
      setActionError(err)
    }
  }

  async function remove(item: Item) {
    const name = item.kind === 'TRANSFER' ? item.r.description || 'este traspaso recurrente' : item.r.description
    if (!confirm(`¿Eliminar «${name}»? Lo que ya se haya apuntado se conserva.`)) return
    setActionError(undefined)
    try {
      if (item.kind === 'TRANSFER') await recurringTransfersApi.remove(item.r.id)
      else await recurringApi.remove(item.r.id)
      reload()
    } catch (err) {
      setActionError(err)
    }
  }

  const rowProps = { categories: categories.data ?? [], onEdit: (i: Item) => setEditing(i), onToggle: toggleActive, onDelete: remove }
  const groups: { kind: Kind; title: string }[] = [
    { kind: 'SUBSCRIPTION', title: 'Suscripciones' },
    { kind: 'EXPENSE', title: 'Gastos recurrentes' },
    { kind: 'INCOME', title: 'Ingresos recurrentes' },
    { kind: 'TRANSFER', title: 'Traspasos recurrentes' },
  ]

  return (
    <>
      <PageHeader
        eyebrow="Movimientos"
        title="Recurrentes"
        fab={{ label: 'Nuevo recurrente', onClick: () => setEditing('new') }}
        description="Lo que se repite: se apunta solo en cada fecha."
        actions={
          <Button icon={Plus} onClick={() => setEditing('new')}>
            Nuevo recurrente
          </Button>
        }
      />

      <KpiStrip className="mb-10">
        <Kpi label="Ingresos recurrentes" value={kpi(formatMoney(s?.monthlyIncome ?? 0))} footer={<span className="text-xs text-slate-500">al mes</span>} />
        <Kpi label="Gastos recurrentes" value={kpi(formatMoney(s?.monthlyExpenses ?? 0))} footer={<span className="text-xs text-slate-500">al mes, suscripciones incluidas</span>} />
        <Kpi
          label="Suscripciones"
          value={kpi(formatMoney(subscriptionsMonthly))}
          footer={
            <span className="text-xs text-slate-500">
              {subscriptions.length} activas · {formatMoney(subscriptionsAnnual)} al año
            </span>
          }
        />
        <Kpi label="Traspasos recurrentes" value={kpi(formatMoney(transfersMonthly))} footer={<span className="text-xs text-slate-500">al mes, entre tus cuentas</span>} />
      </KpiStrip>

      {actionError != null && (
        <div className="mb-6">
          <ErrorMessage error={actionError} />
        </div>
      )}

      {!ready && !recurring.error && !transfers.error ? (
        <LoadingRows rows={5} />
      ) : recurring.error || transfers.error ? (
        <ErrorMessage error={recurring.error ?? transfers.error} />
      ) : items.length === 0 ? (
        <EmptyState title="Aún no tienes recurrentes" icon={Repeat}>
          Crea uno con «Nuevo recurrente», o marca «Se repite» al añadir un movimiento.
        </EmptyState>
      ) : (
        <div className="space-y-10">
          <Section title="Calendario">
            <RecurringCalendar
              recurring={recurring.data ?? []}
              categories={categories.data ?? []}
              asideTitle={`Próximos ${DAYS_AHEAD} días${next.length > 0 ? ` · ${next.length}` : ''}`}
              aside={<RecurringTimeline entries={next} />}
            />
          </Section>

          {groups.map(({ kind, title }) => {
            const list = byKind(kind)
            if (list.length === 0) return null
            const monthly = list.filter((i) => i.r.active && i.r.nextDate).reduce((sum, i) => sum + i.r.monthlyAmount, 0)
            return (
              <Section key={kind} title={title} subtitle={`${formatMoney(monthly)} al mes`}>
                <ul>
                  {list.map((i) => (
                    <FixedRow key={i.key} item={i} {...rowProps} />
                  ))}
                </ul>
              </Section>
            )
          })}
        </div>
      )}

      {editing && (
        <Modal title={editing === 'new' ? 'Nuevo recurrente' : `Editar ${kindLabels[editing.kind].toLowerCase()}`} onClose={() => setEditing(null)}>
          <RecurringForm
            item={editing === 'new' ? undefined : editing}
            accounts={accounts.data ?? []}
            categories={categories.data ?? []}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null)
              reload()
            }}
          />
        </Modal>
      )}
    </>
  )
}

function FixedRow({
  item,
  categories,
  onEdit,
  onToggle,
  onDelete,
}: {
  item: Item
  categories: Category[]
  onEdit: (i: Item) => void
  onToggle: (i: Item) => void
  onDelete: (i: Item) => void
}) {
  const r = item.r
  const ended = r.nextDate === null
  const brokenTransfer = item.kind === 'TRANSFER' && (item.r.fromAccountId === null || item.r.toAccountId === null)
  const category = item.kind !== 'TRANSFER' ? categories.find((c) => c.id === item.r.categoryId) : undefined
  const color = category ? categoryColor(category) : '#64748b'

  const title = item.kind === 'TRANSFER' ? item.r.description || 'Traspaso' : item.r.description
  const logo = item.kind !== 'TRANSFER' ? merchantLogo(item.r.description) : undefined
  const where =
    item.kind === 'TRANSFER' ? `${item.r.fromAccountName ?? 'Cuenta borrada'} → ${item.r.toAccountName ?? 'Cuenta borrada'}` : item.r.accountName
  const status = !r.active ? 'En pausa' : ended ? 'Terminado' : `Próximo: ${formatDate(r.nextDate!)}`
  const meta = [frequencyLabels[r.frequency], status, where].filter(Boolean)
  const sign = item.kind === 'INCOME' ? '+' : item.kind === 'TRANSFER' ? '' : '−'

  return (
    <li className={`-mx-3 ${!r.active || ended ? 'opacity-55' : ''}`}>
      <SwipeableRow
        onTap={() => onEdit(item)}
        actions={[
          ...(brokenTransfer || ended
            ? []
            : [
                {
                  key: 'toggle',
                  label: r.active ? 'Pausar' : 'Reanudar',
                  icon: r.active ? Pause : Play,
                  className: 'bg-slate-600 text-white',
                  onClick: () => onToggle(item),
                },
              ]),
          { key: 'edit', label: 'Editar', icon: Pencil, className: 'bg-primary-500 text-white', onClick: () => onEdit(item) },
          { key: 'delete', label: 'Borrar', icon: Trash2, className: 'bg-loss text-white', onClick: () => onDelete(item) },
        ]}
      >
        <div className="group flex items-center gap-4 rounded-2xl px-3 py-3 transition-colors hover:bg-white/[0.025]">
          {item.kind === 'TRANSFER' ? (
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-400/12 text-primary-300">
              <ArrowLeftRight className="size-[18px]" />
            </span>
          ) : logo ? (
            <MerchantAvatar logo={logo} />
          ) : (
            <span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ backgroundColor: tint(color, 0.14), color }}>
              <CategoryIcon name={item.r.categoryName} className="size-[18px]" strokeWidth={2} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-100">{title}</p>
            <p className="mt-0.5 truncate text-xs text-slate-500">{meta.join(' · ')}</p>
          </div>
          <div className="text-right">
            <p className={`text-sm font-semibold whitespace-nowrap tabular-nums ${item.kind === 'INCOME' ? 'text-income-text' : item.kind === 'TRANSFER' ? 'text-slate-300' : 'text-slate-100'}`}>
              {sign}
              {formatMoney(r.amount, r.currency)}
            </p>
            {/* Lo que no es mensual, en su equivalente al mes para poder comparar */}
            {r.frequency !== 'MONTHLY' && <p className="text-[11px] whitespace-nowrap text-slate-500 tabular-nums">≈ {formatMoney(r.monthlyAmount, r.currency)}/mes</p>}
          </div>
          <div className="flex gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:hidden">
            {!brokenTransfer && !ended && <IconButton icon={r.active ? Pause : Play} label={r.active ? 'Pausar' : 'Reanudar'} onClick={() => onToggle(item)} />}
            <IconButton icon={Pencil} label="Editar" onClick={() => onEdit(item)} />
            <IconButton icon={Trash2} label="Borrar" tone="danger" onClick={() => onDelete(item)} />
          </div>
        </div>
      </SwipeableRow>
    </li>
  )
}

/** Datos de un recurrente tal cual, para guardarlo cambiando solo algo (pausar...). */
function transactionRequest(r: RecurringTransaction): RecurringTransactionRequest {
  return {
    type: r.type,
    amount: r.amount,
    currency: r.currency,
    description: r.description,
    frequency: r.frequency,
    startDate: r.startDate,
    endDate: r.endDate,
    subscription: r.subscription,
    active: r.active,
    categoryId: r.categoryId,
    accountId: r.accountId,
    notes: r.notes,
  }
}

function transferRequest(r: RecurringTransfer): RecurringTransferRequest {
  return {
    fromAccountId: r.fromAccountId!,
    toAccountId: r.toAccountId!,
    amount: r.amount,
    description: r.description,
    frequency: r.frequency,
    startDate: r.startDate,
    endDate: r.endDate,
    active: r.active,
    notes: r.notes,
  }
}

function RecurringForm({ item, accounts, categories, onSaved, onCancel }: { item?: Item; accounts: Account[]; categories: Category[]; onSaved: () => void; onCancel: () => void }) {
  const tx = item && item.kind !== 'TRANSFER' ? item.r : undefined
  const tr = item?.kind === 'TRANSFER' ? item.r : undefined
  const [kind, setKind] = useState<FormKind>(!item || item.kind === 'SUBSCRIPTION' ? 'EXPENSE' : item.kind)
  const [amount, setAmount] = useState(item ? String(item.r.amount).replace('.', ',') : '')
  const [description, setDescription] = useState(item?.r.description ?? '')
  const [startDate, setStartDate] = useState(item?.r.startDate ?? today())
  const [recurrence, setRecurrence] = useState<Recurrence>({ frequency: item?.r.frequency ?? 'MONTHLY', endDate: item?.r.endDate ?? '' })
  const [categoryId, setCategoryId] = useState(tx?.categoryId ? String(tx.categoryId) : '')
  const [accountId, setAccountId] = useState(tx?.accountId ? String(tx.accountId) : '')
  const [fromAccountId, setFromAccountId] = useState(tr?.fromAccountId ? String(tr.fromAccountId) : '')
  const [toAccountId, setToAccountId] = useState(tr?.toAccountId ? String(tr.toAccountId) : '')
  const [notes, setNotes] = useState(item?.r.notes ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()

  const isTransfer = kind === 'TRANSFER'
  const txType = kind === 'INCOME' ? 'INCOME' : 'EXPENSE'
  const kindCategories = categories.filter((c) => c.type === txType)
  const firstLabel = isTransfer ? 'Primer traspaso' : kind === 'INCOME' ? 'Primer cobro' : 'Primer pago'

  function changeKind(next: FormKind) {
    setKind(next)
    // La categoria tiene que ser del mismo tipo (gasto o ingreso)
    const nextType = next === 'INCOME' ? 'INCOME' : 'EXPENSE'
    if (!categories.some((c) => String(c.id) === categoryId && c.type === nextType)) setCategoryId('')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(undefined)
    if (isTransfer && (!fromAccountId || !toAccountId)) {
      setError(new Error('Elige la cuenta de origen y la de destino'))
      return
    }
    setSaving(true)
    const common = {
      amount: Number(amount.replace(',', '.')),
      frequency: recurrence.frequency,
      startDate,
      endDate: recurrence.endDate || null,
      notes: notes.trim() || null,
    }
    try {
      if (isTransfer) {
        const data: RecurringTransferRequest = { ...common, fromAccountId: Number(fromAccountId), toAccountId: Number(toAccountId), description: description.trim() || null, active: tr?.active }
        if (tr) await recurringTransfersApi.update(tr.id, data)
        else await recurringTransfersApi.create(data)
      } else {
        const data: RecurringTransactionRequest = {
          ...common,
          type: txType,
          description: description.trim(),
          // Es una suscripcion si su categoria es la de suscripciones (lo usa el resumen de la API)
          subscription: txType === 'EXPENSE' && isSubscriptionCategory(categories.find((c) => String(c.id) === categoryId)?.name),
          categoryId: categoryId ? Number(categoryId) : null,
          accountId: accountId ? Number(accountId) : null,
          currency: tx?.currency,
          active: tx?.active,
        }
        if (tx) await recurringApi.update(tx.id, data)
        else await recurringApi.create(data)
      }
      onSaved()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Un traspaso no se convierte en movimiento al editarlo, ni al reves */}
      <Segmented<FormKind>
        size="md"
        fullWidth
        value={kind}
        onChange={changeKind}
        options={(
          [
            { value: 'EXPENSE', label: 'Gasto', icon: ArrowDownRight, indicatorClassName: 'bg-expense/15 ring-1 ring-expense/30', activeClassName: 'text-expense-text' },
            { value: 'INCOME', label: 'Ingreso', icon: ArrowUpRight, indicatorClassName: 'bg-income/15 ring-1 ring-income/30', activeClassName: 'text-income-text' },
            { value: 'TRANSFER', label: 'Traspaso', icon: ArrowLeftRight, indicatorClassName: 'bg-primary-400/15 ring-1 ring-primary-400/30', activeClassName: 'text-primary-200' },
          ] as const
        ).filter((o) => !item || (item.kind === 'TRANSFER' ? o.value === 'TRANSFER' : o.value !== 'TRANSFER'))}
      />

      <div className="text-center">
        <div className="inline-flex items-baseline gap-1">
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
          <input
            className={inputClass}
            required={!isTransfer}
            maxLength={255}
            placeholder={isTransfer ? 'Ahorro mensual · opcional' : kind === 'INCOME' ? 'Nómina' : 'Alquiler, Netflix…'}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <Field label={firstLabel}>
          <DatePicker aria-label={firstLabel} required value={startDate} onChange={setStartDate} />
        </Field>
      </div>

      <RecurrenceFields value={recurrence} onChange={setRecurrence} startDate={startDate} />
      {!item && startDate < today() && <p className="-mt-2 text-xs text-slate-500">Como la fecha ya ha pasado, solo fija el día: no se apuntan los anteriores a hoy.</p>}

      {isTransfer ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Desde">
            <Select aria-label="Cuenta de origen" value={fromAccountId} onChange={setFromAccountId} options={[{ value: '', label: 'Elige cuenta' }, ...accountOptions(accounts, { keepId: tr?.fromAccountId })]} />
          </Field>
          <Field label="Hacia">
            <Select
              aria-label="Cuenta de destino"
              value={toAccountId}
              onChange={setToAccountId}
              options={[{ value: '', label: 'Elige cuenta' }, ...accountOptions(accounts, { keepId: tr?.toAccountId }).filter((o) => o.value !== fromAccountId)]}
            />
          </Field>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Categoría">
            <Select
              aria-label="Categoría"
              value={categoryId}
              onChange={setCategoryId}
              options={[
                { value: '', label: 'Sin categoría' },
                ...kindCategories.map((c) => ({
                  value: String(c.id),
                  label: c.name,
                  icon: (
                    <span className="grid size-5 place-items-center rounded-full" style={{ backgroundColor: tint(categoryColor(c), 0.18), color: categoryColor(c) }}>
                      <CategoryIcon name={c.name} className="size-3" />
                    </span>
                  ),
                })),
              ]}
            />
          </Field>
          <Field label="Cuenta">
            <Select
              aria-label="Cuenta"
              value={accountId}
              onChange={setAccountId}
              options={[{ value: '', label: 'Sin cuenta' }, ...accountOptions(accounts, { onlySpendable: true, keepId: tx?.accountId })]}
            />
          </Field>
        </div>
      )}

      <Field label="Notas">
        <textarea className={inputClass} rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>

      {item && <p className="text-xs text-slate-500">Los cambios valen para los próximos; lo que ya se apuntó no cambia.</p>}
      <ErrorMessage error={error} />
      <FormActions onCancel={onCancel} saving={saving} />
    </form>
  )
}
