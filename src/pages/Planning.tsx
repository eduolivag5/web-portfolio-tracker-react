import { ArrowDownLeft, ArrowUpRight, CalendarRange, Check, ChevronLeft, ChevronRight, TreePalm, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { queries } from '../api/queries'
import type { Category, PlannedMovement } from '../api/types'
import CategoryIcon from '../components/CategoryIcon'
import { PlannedMovementModal } from '../components/planning/PlannedMovementModal'
import { Button, EmptyState, ErrorMessage, IconButton, Kpi, KpiStrip, LoadingRows, PageHeader, Section } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { currentMonth, formatMoney, formatMonth, formatMonthShort, formatPercent, formatSignedMoney } from '../lib/format'
import { monthOf, monthsInYear, netByMonth, plannedPendingIn, signedAmount } from '../lib/planning'
import { categoryColor, chartColors, tint } from '../lib/theme'

type Editing = { movement?: PlannedMovement } | null

const count = (n: number) => `${n} ${n === 1 ? 'planificado' : 'planificados'}`
const signedClass = (value: number) => (value > 0 ? 'text-income-text' : 'text-white')

export default function Planning() {
  const thisMonth = currentMonth()
  const [year, setYear] = useState(() => Number(thisMonth.slice(0, 4)))
  const [editing, setEditing] = useState<Editing>(null)
  const planned = useApi(...queries.plannedMovements())
  const categories = useApi(...queries.categories())

  const inYear = (planned.data ?? []).filter((p) => monthsInYear(p, year) > 0)
  const once = inYear.filter((p) => p.frequency === 'ONCE')
  const monthly = inYear.filter((p) => p.frequency === 'MONTHLY')
  // De lo compartido cuenta solo tu parte
  const inYearTotal = (p: PlannedMovement) => p.ownedAmount * monthsInYear(p, year)
  const incomes = inYear.filter((p) => p.type === 'INCOME').reduce((s, p) => s + inYearTotal(p), 0)
  const expenses = inYear.filter((p) => p.type === 'EXPENSE').reduce((s, p) => s + inYearTotal(p), 0)
  const byMonth = netByMonth(inYear, year)
  // Lo que aun cuenta en la prevision este año (igual que en la API: sin lo hecho ni los meses pasados)
  let pending = 0
  for (let m = 1; m <= 12; m++) {
    const month = monthOf(year, m)
    for (const p of inYear) if (plannedPendingIn(p, month, thisMonth)) pending += signedAmount(p)
  }
  const max = Math.max(...byMonth.map(Math.abs), 1)
  const netOf = (items: PlannedMovement[]) => items.reduce((s, p) => s + Math.sign(signedAmount(p)) * inYearTotal(p), 0)
  const newMovement = () => setEditing({})
  const categoryOf = (p: PlannedMovement) => categories.data?.find((c) => c.id === p.categoryId)
  const edit = (movement: PlannedMovement) => setEditing({ movement })

  return (
    <>
      <PageHeader
        title="Planificación"
        fab={{ label: 'Planificar', onClick: newMovement }}
        actions={
          <>
            <div className="flex items-center gap-1 rounded-full px-1 ring-1 ring-white/10">
              <IconButton icon={ChevronLeft} label="Año anterior" onClick={() => setYear((y) => y - 1)} />
              <span className="min-w-12 text-center text-sm font-semibold text-white tabular-nums">{year}</span>
              <IconButton icon={ChevronRight} label="Año siguiente" onClick={() => setYear((y) => y + 1)} />
            </div>
            <Link
              to={`/planificacion/vacaciones?año=${year}`}
              className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-slate-200 ring-1 ring-white/10 transition-colors hover:bg-white/[0.05] hover:text-white"
            >
              <TreePalm className="size-4" />
              Vacaciones
            </Link>
            <Button icon={Plus} onClick={newMovement}>
              Planificar
            </Button>
          </>
        }
      />

      {planned.error ? (
        <ErrorMessage error={planned.error} />
      ) : planned.loading && !planned.data ? (
        <LoadingRows rows={5} />
      ) : (
        <>
          <KpiStrip className="mb-10">
            <Kpi label={`Ingresos en ${year}`} marker={chartColors.income} value={formatMoney(incomes)} footer={<span className="text-xs text-slate-500">{count(inYear.filter((p) => p.type === 'INCOME').length)}</span>} />
            <Kpi label={`Gastos en ${year}`} marker={chartColors.expense} value={formatMoney(expenses)} footer={<span className="text-xs text-slate-500">{count(inYear.filter((p) => p.type === 'EXPENSE').length)}</span>} />
            <Kpi label="Neto" value={formatSignedMoney(incomes - expenses)} footer={<span className="text-xs text-slate-500">Ingresos menos gastos</span>} />
            <Kpi label="Por llegar" value={formatSignedMoney(pending)} footer={<span className="text-xs text-slate-500">Cuenta en la previsión</span>} />
          </KpiStrip>

          {inYear.length === 0 ? (
            <EmptyState title={`Nada planificado para ${year}`} icon={CalendarRange}>
              Apunta los gastos que sabes que llegarán (un ordenador, un viaje, un gasto fijo nuevo cada mes) y los ingresos extra (una paga, una
              devolución), y la previsión del patrimonio en{' '}
              <Link to="/" className="font-semibold text-primary-300 hover:text-primary-200">
                Inicio
              </Link>{' '}
              los tendrá en cuenta.
            </EmptyState>
          ) : (
            <div className="space-y-10">
              <Section title="Mes a mes" subtitle={`${year} · ingresos menos gastos`}>
                {/* Casillas anchas (3, 4 o 6 por fila) para que el importe se vea entero */}
                <ol className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                  {byMonth.map((net, i) => {
                    const month = monthOf(year, i + 1)
                    return (
                      <li
                        key={month}
                        className={`flex flex-col rounded-2xl p-3 ring-1 ${month === thisMonth ? 'bg-white/[0.05] ring-primary-400/40' : 'bg-white/[0.02] ring-white/[0.06]'} ${month < thisMonth ? 'opacity-50' : ''}`}
                      >
                        <span className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{formatMonthShort(month)}</span>
                        <span className={`mt-1 text-[15px] font-semibold whitespace-nowrap tabular-nums ${net === 0 ? 'text-slate-600' : signedClass(net)}`}>
                          {net === 0 ? '—' : formatSignedMoney(net).replace(/,00(?=\s)/, '')}
                        </span>
                        <span className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                          <span
                            className="block h-full rounded-full"
                            style={{ width: `${(Math.abs(net) / max) * 100}%`, backgroundColor: net > 0 ? chartColors.income : chartColors.expense }}
                          />
                        </span>
                      </li>
                    )
                  })}
                </ol>
              </Section>

              {once.length > 0 && (
                <Section title="Puntuales" subtitle={formatSignedMoney(netOf(once))}>
                  <PlanList
                    items={once}
                    categoryOf={categoryOf}
                    onEdit={edit}
                    render={(p) => ({
                      detail: formatMonth(p.startMonth),
                      amount: formatSignedMoney(signedAmount(p)),
                      sub: p.done ? (p.type === 'INCOME' ? 'Cobrado' : 'Hecho') : p.startMonth < thisMonth ? 'Sin marcar' : null,
                      done: p.done,
                    })}
                  />
                </Section>
              )}

              {monthly.length > 0 && (
                <Section title="Mensuales" subtitle={`${formatSignedMoney(netOf(monthly))} en ${year}`}>
                  <PlanList
                    items={monthly}
                    categoryOf={categoryOf}
                    onEdit={edit}
                    render={(p) => ({
                      detail: `Desde ${formatMonth(p.startMonth).toLowerCase()}${p.endMonth ? ` hasta ${formatMonth(p.endMonth).toLowerCase()}` : ', sin fin'}`,
                      amount: `${formatSignedMoney(signedAmount(p))}/mes`,
                      sub: `${formatSignedMoney(Math.sign(signedAmount(p)) * inYearTotal(p))} en ${year}`,
                      done: p.endMonth !== null && p.endMonth <= thisMonth,
                    })}
                  />
                </Section>
              )}

              <p className="max-w-prose text-sm leading-relaxed text-slate-400">
                Lo que está por llegar cuenta en la previsión del patrimonio de{' '}
                <Link to="/" className="font-semibold text-slate-300 hover:text-white">
                  Inicio
                </Link>
                : los ingresos suman y los gastos restan. La previsión ya sigue la tendencia de tus ingresos y gastos de siempre, así que apunta aquí solo
                lo extraordinario o lo que aún no tienes (si ya cobras la nómina o pagas los suministros cada mes, no los planifiques o contarán dos
                veces). Marca los puntuales como hechos cuando lleguen.
              </p>
            </div>
          )}
        </>
      )}

      {editing && (
        <PlannedMovementModal
          movement={editing.movement}
          year={year}
          categories={categories.data ?? []}
          onClose={() => setEditing(null)}
          onSaved={() => planned.reload()}
        />
      )}
    </>
  )
}

function PlanList({
  items,
  categoryOf,
  onEdit,
  render,
}: {
  items: PlannedMovement[]
  categoryOf: (p: PlannedMovement) => Category | undefined
  onEdit: (p: PlannedMovement) => void
  render: (p: PlannedMovement) => { detail: string; amount: string; sub: string | null; done: boolean }
}) {
  return (
    <ul className="border-t border-white/[0.05]">
      {items.map((p) => {
        const r = render(p)
        const income = p.type === 'INCOME'
        const category = categoryOf(p)
        const color = category ? categoryColor(category) : income ? chartColors.income : chartColors.expense
        const TypeIcon = income ? ArrowDownLeft : ArrowUpRight
        return (
          <li key={p.id} className="-mx-3">
            <button
              type="button"
              onClick={() => onEdit(p)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-white/[0.025] ${r.done ? 'opacity-55' : ''}`}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ backgroundColor: tint(color, 0.14), color }}>
                {r.done ? (
                  <Check className="size-[18px]" strokeWidth={2.5} />
                ) : category ? (
                  <CategoryIcon name={category.name} className="size-[18px]" />
                ) : (
                  <TypeIcon className="size-[18px]" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-100">{p.name}</span>
                <span className="block truncate text-xs text-slate-500">
                  {income ? 'Ingreso' : 'Gasto'} · {r.detail}
                  {category && ` · ${category.name}`}
                  {p.sharePercent != null && ` · tu parte, ${formatPercent(p.sharePercent)} de ${formatMoney(p.amount)}`}
                  {p.notes && ` · ${p.notes}`}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className={`block text-sm font-semibold tabular-nums ${income ? 'text-income-text' : 'text-slate-100'}`}>{r.amount}</span>
                {r.sub && <span className="block text-xs text-slate-500 tabular-nums">{r.sub}</span>}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
