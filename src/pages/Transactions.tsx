import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { accountsApi, categoriesApi, transactionsApi } from '../api/endpoints'
import type { Transaction, TransactionType } from '../api/types'
import { DailyBars, type DailyPoint } from '../components/charts'
import TransactionList from '../components/TransactionList'
import { Button, Delta, EmptyState, ErrorMessage, Kpi, KpiStrip, Loading, LoadingRows, Modal, PageHeader, Section, Tabs } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { currentMonth, formatMoney, formatMonth, formatMonthShort, monthRange, shiftMonth } from '../lib/format'
import { inputClass } from '../lib/styles'
import { chartColors } from '../lib/theme'
import TransactionForm from './TransactionForm'

type TypeFilter = TransactionType | 'ALL'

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
  const visible = all.filter(
    (t) =>
      (type === 'ALL' || t.type === type) &&
      (!query || [t.description, t.categoryName, t.accountName, t.counterparty].some((v) => v?.toLowerCase().includes(query))),
  )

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
        actions={
          <>
            <div className="flex items-center gap-1 rounded-full bg-white/[0.04] p-1 ring-1 ring-white/[0.07]">
              <button
                type="button"
                className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-white/5 hover:text-white"
                onClick={() => setMonth(shiftMonth(month, -1))}
                aria-label="Mes anterior"
              >
                <ChevronLeft className="size-4" />
              </button>
              <span className="w-36 text-center text-sm font-semibold text-white">{formatMonth(month)}</span>
              <button
                type="button"
                className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-white/5 hover:text-white"
                onClick={() => setMonth(shiftMonth(month, 1))}
                aria-label="Mes siguiente"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
            <Button icon={Plus} onClick={() => setEditing('new')}>
              Nuevo
            </Button>
          </>
        }
      />

      <KpiStrip className="mb-10">
        <Kpi label="Ingresos" marker={chartColors.income} value={kpi(formatMoney(now.income))} footer={<Delta current={now.income} previous={before.income} upIsGood label={prevLabel} />} />
        <Kpi label="Gastos" marker={chartColors.expense} value={kpi(formatMoney(now.expense))} footer={<Delta current={now.expense} previous={before.expense} upIsGood={false} label={prevLabel} />} />
        <Kpi label="Ahorro" value={kpi(formatMoney(now.savings))} footer={<Delta current={now.savings} previous={before.savings} upIsGood label={prevLabel} />} />
        <Kpi label="Movimientos" value={kpi(String(all.length))} footer={<span className="text-xs text-slate-500">{previous.length} en {prevLabel}</span>} />
      </KpiStrip>

      <Section title="Gasto diario" subtitle={formatMonth(month)} className={`mb-10 transition-opacity duration-200 ${stale ? 'opacity-50' : ''}`}>
        {!ready && !transactions.error ? <Loading className="h-44" /> : <DailyBars data={daily} />}
      </Section>

      <section className={`animate-rise transition-opacity duration-200 ${stale ? 'opacity-50' : ''}`}>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <Tabs
            value={type}
            onChange={setType}
            options={[
              { value: 'ALL', label: 'Todos', count: all.length },
              { value: 'EXPENSE', label: 'Gastos', count: all.filter((t) => t.type === 'EXPENSE').length },
              { value: 'INCOME', label: 'Ingresos', count: all.filter((t) => t.type === 'INCOME').length },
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
        ) : visible.length === 0 ? (
          <EmptyState title={all.length === 0 ? 'No hay movimientos este mes' : 'Nada coincide con el filtro'}>
            {all.length === 0 ? 'Añade el primero con «Nuevo».' : 'Prueba con otra búsqueda o tipo.'}
          </EmptyState>
        ) : (
          <TransactionList grouped transactions={visible} categories={categories.data} onEdit={setEditing} onDelete={handleDelete} />
        )}
      </section>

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
