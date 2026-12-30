import { ChevronLeft, ChevronRight, Plus, Repeat, Search, Tags, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { accountsApi, categoriesApi, recurringApi, recurringTransfersApi, transactionsApi, transfersApi } from '../api/endpoints'
import type { Category, Transaction, TransactionType, Transfer } from '../api/types'
import { DailyBars, type DailyPoint } from '../components/charts'
import TransactionList from '../components/TransactionList'
import { Button, Delta, EmptyState, ErrorMessage, Kpi, KpiStrip, Loading, LoadingRows, Modal, PageHeader, Section, Tabs } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { currentMonth, formatDate, formatMoney, formatMonth, formatMonthShort, monthRange, shiftMonth, today } from '../lib/format'
import { plannedFrom } from '../lib/planned'
import { isRefund, refundsByExpense } from '../lib/refunds'
import { inputClass } from '../lib/styles'
import { categoryColor, chartColors } from '../lib/theme'
import TransactionForm from './TransactionForm'

type TypeFilter = TransactionType | 'TRANSFER' | 'ALL'

function totals(list: Transaction[]) {
  const income = list.filter((t) => t.type === 'INCOME').reduce((sum, t) => sum + t.netAmount, 0)
  const expense = list.filter((t) => t.type === 'EXPENSE').reduce((sum, t) => sum + t.netAmount, 0)
  return { income, expense, savings: income - expense }
}

export default function Transactions() {
  const [month, setMonth] = useState(currentMonth())
  const [type, setType] = useState<TypeFilter>('ALL')
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null)
  const [editingTransfer, setEditingTransfer] = useState<Transfer | null>(null)
  const navigate = useNavigate()
  const [actionError, setActionError] = useState<unknown>()

  const prevMonth = shiftMonth(month, -1)
  const { from: prevFrom } = monthRange(prevMonth)
  const { to } = monthRange(month)
  // Se piden el mes elegido y el anterior (para comparar). Filtro de tipo y busqueda se aplican aqui.
  // Cada resultado lleva su mes: al cambiar de mes se sigue viendo el anterior (atenuado) hasta que llega el nuevo
  const transactions = useApi(['transactions', 'month', month], async () => ({ month, list: await transactionsApi.list({ from: prevFrom, to }) }))
  // Las cuentas y categorias solo hacen falta para el formulario: si fallan, la lista sigue funcionando
  const accounts = useApi(['accounts', { onlyActive: true }], () => accountsApi.list(true))
  const categories = useApi(['categories'], () => categoriesApi.list())
  // Traspasos entre cuentas propias del mes: se ven en la lista, pero no cuentan como ingresos ni gastos
  const transfers = useApi(['transfers', 'month', month], async () => ({ month, list: await transfersApi.list({ from: monthRange(month).from, to }) }))
  // Recurrentes que aun no se han apuntado, hasta el final del mes elegido (solo en el mes actual y los siguientes)
  const daysToMonthEnd = Math.round((new Date(`${to}T12:00:00`).getTime() - new Date(`${today()}T12:00:00`).getTime()) / 86_400_000)
  const plannedDays = daysToMonthEnd >= 0 ? Math.min(366, Math.max(1, daysToMonthEnd)) : 0
  const upcoming = useApi(['recurring', 'planned', plannedDays], async () =>
    plannedDays === 0 ? [] : plannedFrom(await recurringApi.upcoming(plannedDays), await recurringTransfersApi.upcoming(plannedDays)),
  )
  // Para la tarjeta de recurrentes: lo que suman al mes
  const recurringSummary = useApi(['recurring', 'summary'], () => recurringApi.summary())

  // Mes de los datos que se muestran: el elegido, o el anterior mientras llegan los del nuevo
  const shownMonth = transactions.data?.month ?? month
  const shownPrev = shiftMonth(shownMonth, -1)
  const ready = transactions.data !== undefined
  const stale = ready && transactions.loading
  const list = transactions.data?.list ?? []
  const all = list.filter((t) => t.transactionDate.startsWith(shownMonth))
  const previous = list.filter((t) => t.transactionDate.startsWith(shownPrev))
  const now = totals(all)
  const before = totals(previous)
  const prevLabel = formatMonthShort(shownPrev)
  // Indicadores: hueco mientras cargan por primera vez; '—' si fallan
  const kpi = (value: string) => (ready ? value : transactions.error ? '—' : undefined)

  // Gasto de cada dia del mes
  const [y, m] = shownMonth.split('-').map(Number)
  const daysInMonth = new Date(y, m, 0).getDate()
  const daily: DailyPoint[] = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1
    const iso = `${shownMonth}-${String(day).padStart(2, '0')}`
    return {
      day,
      label: new Date(y, m - 1, day).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }),
      value: all.filter((t) => t.type === 'EXPENSE' && t.transactionDate === iso).reduce((s, t) => s + t.netAmount, 0),
    }
  })

  const query = search.trim().toLowerCase()
  // Las devoluciones van dentro de su gasto: no cuentan como movimientos, pero la busqueda tambien mira en las cargadas
  const refunds = refundsByExpense(list)
  const own = all.filter((t) => !isRefund(t))
  const matches = (t: Transaction) => [t.description, t.categoryName, t.accountName, t.counterparty].some((v) => v?.toLowerCase().includes(query))
  const visible = own.filter(
    (t) => (type === 'ALL' || t.type === type) && (!query || matches(t) || (refunds.get(t.id) ?? []).some(matches)),
  )
  const monthTransfers = (transfers.data?.list ?? []).filter((t) => t.transferDate.startsWith(shownMonth))
  // Los de hoy ya se han apuntado (la API los genera al arrancar y cada noche): solo los de despues
  const monthPlanned = (upcoming.data ?? []).filter((p) => p.date.startsWith(shownMonth) && p.date > today())
  const visiblePlanned = monthPlanned.filter((p) => (type === 'ALL' || type === p.kind) && (!query || [p.description, p.detail].some((v) => v.toLowerCase().includes(query))))
  const visibleTransfers = monthTransfers.filter(
    (t) => (type === 'ALL' || type === 'TRANSFER') && (!query || [t.description, t.fromAccountName, t.toAccountName].some((v) => v?.toLowerCase().includes(query))),
  )

  // Tarjeta de recurrentes: el siguiente pendiente del mes que se ve (si es el actual o futuro)
  const nextPlanned = monthPlanned[0]
  // Tarjeta de categorias: las de mas gasto del mes
  const topCategories = expenseByCategory(own, categories.data ?? [])

  async function handleDeleteTransfer(t: Transfer) {
    if (!confirm(`¿Eliminar el traspaso de ${t.fromAccountName ?? 'cuenta borrada'} a ${t.toAccountName ?? 'cuenta borrada'}?`)) return
    try {
      await transfersApi.remove(t.id)
      transfers.reload()
    } catch (err) {
      setActionError(err)
    }
  }

  async function handleDelete(t: Transaction) {
    if (!confirm(`¿Eliminar "${t.description}"?`)) return
    try {
      await transactionsApi.remove(t.id)
      transactions.reload()
    } catch (err) {
      setActionError(err)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Ingresos y gastos"
        title="Movimientos"
        fab={{ label: 'Nuevo movimiento', onClick: () => setEditing('new') }}
        actions={
          <Button icon={Plus} onClick={() => setEditing('new')}>
            Nuevo
          </Button>
        }
      />

      <MonthSwitcher month={month} onChange={setMonth} />

      <KpiStrip className="mb-10">
        <Kpi label="Ingresos" marker={chartColors.income} value={kpi(formatMoney(now.income))} footer={<Delta current={now.income} previous={before.income} upIsGood label={prevLabel} />} />
        <Kpi label="Gastos" marker={chartColors.expense} value={kpi(formatMoney(now.expense))} footer={<Delta current={now.expense} previous={before.expense} upIsGood={false} label={prevLabel} />} />
        <Kpi label="Ahorro" value={kpi(formatMoney(now.savings))} footer={<Delta current={now.savings} previous={before.savings} upIsGood label={prevLabel} />} />
        <Kpi label="Movimientos" value={kpi(String(all.length))} footer={<span className="text-xs text-slate-500">{previous.length} en {prevLabel}</span>} />
      </KpiStrip>

      {/* PC: grafico a la izquierda y accesos a la derecha. Movil: primero los accesos, uno al lado del otro */}
      <div className="mb-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <Section title="Gasto diario" subtitle={formatMonth(shownMonth)} className={`transition-opacity duration-200 ${stale ? 'opacity-50' : ''}`}>
          {!ready && !transactions.error ? <Loading className="h-44" /> : <DailyBars data={daily} />}
        </Section>

        <Section title="Organiza" className="order-first lg:order-none">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
            <ShortcutCard
              icon={Repeat}
              title="Recurrentes"
              value={recurringValue(recurringSummary.data)}
              detail={nextPlanned ? `Próximo: ${nextPlanned.description} · ${formatDate(nextPlanned.date).replace(/ \d{4}$/, '')}` : 'Nada pendiente este mes'}
              onClick={() => navigate('/recurrentes')}
            />
            <ShortcutCard
              icon={Tags}
              title="Categorías"
              value={topCategories[0] ? topCategories[0].name : 'Sin gastos'}
              detail={topCategories[0] ? `La que más: ${formatMoney(topCategories[0].total)}` : `En ${formatMonth(shownMonth)}`}
              onClick={() => navigate('/categorias')}
            >
              <CategoryBar items={topCategories} />
            </ShortcutCard>
          </div>
        </Section>
      </div>

      <section className={`animate-rise transition-opacity duration-200 ${stale ? 'opacity-50' : ''}`}>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <Tabs
            value={type}
            onChange={setType}
            options={[
              { value: 'ALL', label: 'Todos', count: own.length },
              { value: 'EXPENSE', label: 'Gastos', count: own.filter((t) => t.type === 'EXPENSE').length },
              { value: 'INCOME', label: 'Ingresos', count: own.filter((t) => t.type === 'INCOME').length },
              ...(monthTransfers.length > 0 ? [{ value: 'TRANSFER' as const, label: 'Traspasos', count: monthTransfers.length }] : []),
            ]}
          />
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-500" />
            <input className={`${inputClass} rounded-full pl-10`} placeholder="Buscar movimiento, categoría…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {actionError != null && (
          <div className="mb-4">
            <ErrorMessage error={actionError} />
          </div>
        )}

        {!ready && !transactions.error ? (
          <LoadingRows rows={6} />
        ) : transactions.error && !stale ? (
          <ErrorMessage error={transactions.error} />
        ) : visible.length === 0 && visibleTransfers.length === 0 && visiblePlanned.length === 0 ? (
          <EmptyState title={all.length === 0 && monthTransfers.length === 0 && monthPlanned.length === 0 ? 'No hay movimientos este mes' : 'Nada coincide con el filtro'}>
            {all.length === 0 && monthTransfers.length === 0 && monthPlanned.length === 0 ? 'Añade el primero con «Nuevo».' : 'Prueba con otra búsqueda o tipo.'}
          </EmptyState>
        ) : (
          <TransactionList
            grouped
            transactions={type === 'TRANSFER' ? [] : visible}
            transfers={visibleTransfers}
            planned={visiblePlanned}
            onOpenPlanned={() => navigate('/recurrentes')}
            categories={categories.data}
            onEdit={setEditing}
            onDelete={handleDelete}
            onEditTransfer={setEditingTransfer}
            onDeleteTransfer={handleDeleteTransfer}
          />
        )}
      </section>

      {editingTransfer && (
        <Modal title="Editar traspaso" onClose={() => setEditingTransfer(null)}>
          <TransactionForm
            transfer={editingTransfer}
            accounts={accounts.data ?? []}
            categories={categories.data ?? []}
            onCancel={() => setEditingTransfer(null)}
            onSaved={() => {
              setEditingTransfer(null)
              transfers.reload()
            }}
          />
        </Modal>
      )}

      {editing && (
        <Modal title={editing === 'new' ? 'Nuevo movimiento' : 'Editar movimiento'} onClose={() => setEditing(null)}>
          <TransactionForm
            transaction={editing === 'new' ? undefined : editing}
            accounts={accounts.data ?? []}
            categories={categories.data ?? []}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null)
              transactions.reload()
            }}
          />
        </Modal>
      )}
    </>
  )
}

/** Selector de mes: en su propia fila, centrado en movil; vuelve al mes actual con un toque. */
function MonthSwitcher({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  const thisMonth = currentMonth()
  return (
    <div className="-mt-2 mb-8 flex items-center justify-center gap-3 sm:justify-start">
      <div className="flex items-center gap-1 rounded-full bg-white/[0.04] p-1 ring-1 ring-white/[0.07]">
        <button
          type="button"
          className="grid size-9 place-items-center rounded-full text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
          onClick={() => onChange(shiftMonth(month, -1))}
          aria-label="Mes anterior"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span key={month} className="w-40 animate-fade-in text-center text-sm font-semibold text-white capitalize">
          {formatMonth(month)}
        </span>
        <button
          type="button"
          className="grid size-9 place-items-center rounded-full text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
          onClick={() => onChange(shiftMonth(month, 1))}
          aria-label="Mes siguiente"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      {month !== thisMonth && (
        <button
          type="button"
          onClick={() => onChange(thisMonth)}
          className="animate-fade-in rounded-full px-3 py-1.5 text-xs font-semibold text-primary-300 ring-1 ring-primary-400/30 transition-colors hover:bg-primary-400/10"
        >
          Hoy
        </button>
      )}
    </div>
  )
}

/** Acceso a otra pagina con un resumen de lo que hay en ella. */
function ShortcutCard({
  icon: Icon,
  title,
  value,
  detail,
  onClick,
  children,
}: {
  icon: LucideIcon
  title: string
  value: string
  detail: string
  onClick: () => void
  children?: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-w-0 flex-col gap-3 rounded-2xl bg-white/[0.03] p-4 text-left ring-1 ring-white/[0.07] transition-colors hover:bg-white/[0.05] hover:ring-white/[0.12] active:scale-[0.99]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2.5 text-sm font-semibold text-slate-200">
          <span className="grid size-8 place-items-center rounded-full bg-primary-400/12 text-primary-300">
            <Icon className="size-4" />
          </span>
          {title}
        </span>
        <ChevronRight className="size-4 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-400" />
      </div>
      <div className="min-w-0">
        <p className="truncate text-base font-semibold text-white tabular-nums">{value}</p>
        <p className="mt-0.5 truncate text-xs text-slate-500">{detail}</p>
      </div>
      {children}
    </button>
  )
}

/** Lo que suponen los recurrentes al mes (gastos e ingresos), en la moneda principal. */
function recurringValue(summaries: { monthlyExpenses: number; monthlyIncome: number; currency: string }[] | undefined): string {
  const s = summaries?.[0]
  if (!s) return '—'
  if (s.monthlyExpenses === 0 && s.monthlyIncome === 0) return 'Ninguno'
  return s.monthlyExpenses > 0 ? `−${formatMoney(s.monthlyExpenses, s.currency)}/mes` : `+${formatMoney(s.monthlyIncome, s.currency)}/mes`
}

interface CategoryTotal {
  key: string
  name: string
  total: number
  color: string
}

/** Gasto del mes por categoria, de mayor a menor (las de despues de la cuarta, juntas en "Otras"). */
function expenseByCategory(transactions: Transaction[], categories: Category[]): CategoryTotal[] {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const totals = new Map<string, CategoryTotal>()
  for (const t of transactions) {
    if (t.type !== 'EXPENSE' || t.netAmount <= 0) continue
    const key = String(t.categoryId ?? 'none')
    const current = totals.get(key) ?? {
      key,
      name: t.categoryName ?? 'Sin categoría',
      total: 0,
      color: t.categoryId != null ? categoryColor(byId.get(t.categoryId) ?? { id: t.categoryId, color: null }) : chartColors.other,
    }
    current.total += t.netAmount
    totals.set(key, current)
  }
  const sorted = [...totals.values()].sort((a, b) => b.total - a.total)
  if (sorted.length <= 4) return sorted
  const rest = sorted.slice(4).reduce((sum, c) => sum + c.total, 0)
  return [...sorted.slice(0, 4), { key: 'rest', name: 'Otras', total: rest, color: chartColors.other }]
}

/** Barra fina con el reparto del gasto entre categorias. */
function CategoryBar({ items }: { items: CategoryTotal[] }) {
  const total = items.reduce((sum, c) => sum + c.total, 0)
  if (total <= 0) return <div className="h-1.5 rounded-full bg-white/[0.06]" />
  return (
    <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full" title={items.map((c) => `${c.name}: ${formatMoney(c.total)}`).join(' · ')}>
      {items.map((c) => (
        <span key={c.key} className="h-full rounded-full" style={{ width: `${(c.total / total) * 100}%`, backgroundColor: c.color }} />
      ))}
    </div>
  )
}
