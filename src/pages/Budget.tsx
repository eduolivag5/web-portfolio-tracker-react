import { CalendarRange, Check, Flame, Pencil, PiggyBank, Plus, Target, Trash2, X as XIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { budgetPlanApi } from '../api/endpoints'
import { queries } from '../api/queries'
import type { BudgetCategoryStatus, BudgetMonthStatus, BudgetOverview, BudgetRule, BudgetRuleKind, Category } from '../api/types'
import CategoryIcon from '../components/CategoryIcon'
import { Select } from '../components/Select'
import { Button, EmptyState, ErrorMessage, Field, FormActions, IconButton, Modal, PageHeader, Skeleton } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { currentMonth, formatMoney, formatMonth, formatMonthShort, shiftMonth } from '../lib/format'
import { inputClass } from '../lib/styles'
import { categoryColor } from '../lib/theme'

/** Objetivo que se esta creando o cambiando. */
type Editing = { kind: BudgetRuleKind; rule?: BudgetRule }

/**
 * Presupuesto mensual: objetivo de ahorro y limites por categoria que se repiten cada mes. Como va este mes (cuanto
 * se puede gastar todavia) y que meses se cumplieron.
 */
export default function Budget() {
  const overview = useApi(...queries.budgetOverview())
  const rules = useApi(['budget-plan', 'rules'], () => budgetPlanApi.rules())
  const categories = useApi(...queries.categories())
  const [editing, setEditing] = useState<Editing | null>(null)
  const [actionError, setActionError] = useState<unknown>()

  const data = overview.data
  const now = data?.months[data.months.length - 1]
  const savingsRule = rules.data?.find((r) => r.kind === 'SAVINGS')
  const limitRules = rules.data?.filter((r) => r.kind === 'CATEGORY') ?? []

  async function removeRule(rule: BudgetRule) {
    const what = rule.kind === 'SAVINGS' ? 'el objetivo de ahorro' : `el límite de ${rule.categoryName}`
    if (!confirm(`¿Quitar ${what}? Deja de contar desde este mes; los meses pasados lo conservan.`)) return
    try {
      await budgetPlanApi.remove(rule.id)
      rules.reload()
    } catch (err) {
      setActionError(err)
    }
  }

  return (
    <>
      <PageHeader
        title="Presupuesto"
        actions={
          <Link
            to="/planificacion"
            className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-slate-200 ring-1 ring-white/10 transition-colors hover:bg-white/[0.05] hover:text-white"
          >
            <CalendarRange className="size-4" />
            Planificación
          </Link>
        }
      />

      {actionError != null && (
        <div className="mb-6">
          <ErrorMessage error={actionError} />
        </div>
      )}

      {overview.error ? (
        <ErrorMessage error={overview.error} />
      ) : !data || !now || !rules.data ? (
        <BudgetSkeleton />
      ) : (
        <div className="space-y-10">
          <ThisMonth
            data={data}
            now={now}
            savingsRule={savingsRule}
            onSetGoal={() => setEditing({ kind: 'SAVINGS', rule: savingsRule })}
            onRemoveGoal={savingsRule ? () => removeRule(savingsRule) : undefined}
          />

          <section>
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-white">Límites por categoría</h2>
                <p className="text-xs text-slate-500">Lo máximo que quieres gastar cada mes en algo concreto</p>
              </div>
              <Button variant="secondary" icon={Plus} onClick={() => setEditing({ kind: 'CATEGORY' })}>
                Añadir
              </Button>
            </div>
            {limitRules.length === 0 ? (
              <p className="rounded-3xl px-5 py-6 text-center text-sm text-slate-500 border border-dashed border-white/[0.08]">
                Sin límites. Por ejemplo: 200 € al mes en Restaurantes.
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {limitRules.map((rule) => (
                  <CategoryLimitCard
                    key={rule.id}
                    rule={rule}
                    status={now.categories.find((c) => c.categoryId === rule.categoryId)}
                    category={categories.data?.find((c) => c.id === rule.categoryId)}
                    daysLeft={data.current.daysLeft}
                    onEdit={() => setEditing({ kind: 'CATEGORY', rule })}
                    onRemove={() => removeRule(rule)}
                  />
                ))}
              </ul>
            )}
          </section>

          <History data={data} />
        </div>
      )}

      {editing && (
        <Modal
          title={
            editing.kind === 'SAVINGS'
              ? editing.rule
                ? 'Cambiar objetivo de ahorro'
                : 'Objetivo de ahorro'
              : editing.rule
                ? `Límite de ${editing.rule.categoryName}`
                : 'Nuevo límite de categoría'
          }
          onClose={() => setEditing(null)}
        >
          <RuleForm
            editing={editing}
            categories={(categories.data ?? []).filter(
              (c) => c.type === 'EXPENSE' && !limitRules.some((r) => r.categoryId === c.id && r.id !== editing.rule?.id),
            )}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null)
              rules.reload()
            }}
          />
        </Modal>
      )}
    </>
  )
}

// ---------- Este mes ----------

function ThisMonth({
  data,
  now,
  savingsRule,
  onSetGoal,
  onRemoveGoal,
}: {
  data: BudgetOverview
  now: BudgetMonthStatus
  savingsRule: BudgetRule | undefined
  onSetGoal: () => void
  onRemoveGoal?: () => void
}) {
  const { current } = data
  const goal = now.savingsGoal
  const over = current.canSpend < 0
  const progress = goal ? Math.max(0, Math.min(100, (now.savings / goal) * 100)) : 0
  const projected = goal ? Math.max(0, Math.min(100, (current.projectedSavings / goal) * 100)) : 0

  return (
    <section className="animate-rise rounded-3xl bg-white/[0.03] p-6 ring-1 ring-white/[0.06] sm:p-7">
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
        {/* Lo que se puede gastar */}
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-400">{over ? 'Te pasas de tu objetivo en' : 'Puedes gastar'}</p>
          <p className={`mt-1 text-5xl font-semibold tracking-tighter tabular-nums sm:text-6xl ${over ? 'text-loss' : 'text-white'}`}>
            {formatMoney(Math.abs(current.canSpend))}
          </p>
          <p className="mt-2 text-sm text-slate-500">
            {over ? (
              'Ya no llegas a ahorrar lo que te propusiste este mes.'
            ) : (
              <>
                ≈ <span className="font-semibold text-slate-200 tabular-nums">{formatMoney(current.canSpendPerDay)}</span> al día ·{' '}
                {current.daysLeft === 1 ? 'último día del mes' : `quedan ${current.daysLeft} días`}
              </>
            )}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {goal ? 'Cumpliendo tu objetivo de ahorro' : 'Hasta quedarte en 0 este mes'}
            {(current.pendingIncome > 0 || current.pendingExpense > 0) && ', con los recurrentes que faltan'}
          </p>
        </div>

        {/* Ahorro del mes frente al objetivo */}
        <div className="w-full lg:max-w-sm">
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm font-medium text-slate-300">
              <PiggyBank className="size-4 text-primary-300" /> Ahorro del mes
            </span>
            {savingsRule && (
              <span className="flex gap-0.5">
                <IconButton icon={Pencil} label="Cambiar objetivo" onClick={onSetGoal} />
                {onRemoveGoal && <IconButton icon={Trash2} label="Quitar objetivo" tone="danger" onClick={onRemoveGoal} />}
              </span>
            )}
          </div>
          <p className="text-2xl font-semibold tracking-tight text-white tabular-nums">
            {signed(now.savings)}
            {goal != null && <span className="text-base font-medium text-slate-500"> de {formatMoney(goal)}</span>}
          </p>
          {goal != null ? (
            <>
              <div className="relative mt-3 h-2.5 overflow-hidden rounded-full bg-white/[0.07]">
                {/* Lo previsto a fin de mes, mas claro; encima, lo ahorrado ya */}
                <div className="absolute inset-y-0 left-0 rounded-full bg-primary-400/25" style={{ width: `${projected}%` }} />
                <div className="absolute inset-y-0 left-0 rounded-full bg-primary-400 transition-[width] duration-700 ease-smooth" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Si no gastas más: <span className="font-semibold text-slate-300 tabular-nums">{signed(current.projectedSavings)}</span> a fin de mes
                {current.projectedSavings >= goal ? ' ✓' : ''}
              </p>
            </>
          ) : (
            <button
              type="button"
              onClick={onSetGoal}
              className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary-400 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-primary-300"
            >
              <Target className="size-4" /> Poner objetivo de ahorro
            </button>
          )}
        </div>
      </div>

      {/* Desglose del mes */}
      <dl className="mt-7 grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-5 sm:grid-cols-4">
        <Stat label="Ingresos" value={formatMoney(now.income)} className="text-income-text" />
        <Stat label="Gastos" value={formatMoney(now.expense)} className="text-expense-text" />
        <Stat label="Por cobrar" value={current.pendingIncome > 0 ? `+${formatMoney(current.pendingIncome)}` : '—'} hint="Ingresos recurrentes" />
        <Stat label="Por pagar" value={current.pendingExpense > 0 ? `−${formatMoney(current.pendingExpense)}` : '—'} hint="Gastos recurrentes" />
      </dl>
    </section>
  )
}

function Stat({ label, value, hint, className = 'text-white' }: { label: string; value: string; hint?: string; className?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={`mt-0.5 truncate text-base font-semibold tabular-nums ${className}`}>{value}</dd>
      {hint && <dd className="truncate text-[11px] text-slate-600">{hint}</dd>}
    </div>
  )
}

// ---------- Limites por categoria ----------

function CategoryLimitCard({
  rule,
  status,
  category,
  daysLeft,
  onEdit,
  onRemove,
}: {
  rule: BudgetRule
  status: BudgetCategoryStatus | undefined
  category: Category | undefined
  daysLeft: number
  onEdit: () => void
  onRemove: () => void
}) {
  const spent = status?.spent ?? 0
  const remaining = rule.amount - spent
  const exceeded = remaining < 0
  const share = Math.min(100, (spent / rule.amount) * 100)
  const color = category ? categoryColor(category) : '#64748b'
  // Cerca del limite (mas del 85 %): aviso en ambar
  const tone = exceeded ? 'bg-loss' : share >= 85 ? 'bg-amber-400' : ''

  return (
    <li className="group rounded-3xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06]">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ backgroundColor: `${color}22`, color }}>
          <CategoryIcon name={rule.categoryName} className="size-[18px]" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-white">{rule.categoryName}</p>
          <p className="text-xs text-slate-500 tabular-nums">
            {formatMoney(spent)} de {formatMoney(rule.amount)}
          </p>
        </div>
        <span className="flex gap-0.5">
          <IconButton icon={Pencil} label="Cambiar límite" onClick={onEdit} />
          <IconButton icon={Trash2} label="Quitar límite" tone="danger" onClick={onRemove} />
        </span>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/[0.07]">
        <div
          className={`h-full rounded-full transition-[width] duration-700 ease-smooth ${tone}`}
          style={{ width: `${share}%`, backgroundColor: tone ? undefined : color }}
        />
      </div>
      <p className={`mt-2 text-xs font-medium tabular-nums ${exceeded ? 'text-loss' : 'text-slate-400'}`}>
        {exceeded
          ? `Te has pasado ${formatMoney(-remaining)}`
          : `Quedan ${formatMoney(remaining)}${daysLeft > 1 ? ` · ${formatMoney(remaining / daysLeft)}/día` : ''}`}
      </p>
    </li>
  )
}

// ---------- Historial ----------

function History({ data }: { data: BudgetOverview }) {
  // El grafico y la lista, solo el ultimo año; el cuadro, todos los meses con movimientos
  const lastYear = data.months.slice(-13)
  const closed = lastYear.slice(0, -1)
  const rate = data.monthsEvaluated > 0 ? Math.round((data.monthsMet / data.monthsEvaluated) * 100) : null

  return (
    <section>
      <h2 className="mb-4 text-lg font-semibold tracking-tight text-white">Meses anteriores</h2>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard icon={Flame} label="Racha" value={`${data.streak} ${data.streak === 1 ? 'mes' : 'meses'}`} hint="Cumpliendo todo, seguidos" />
        <StatCard
          icon={Check}
          label="Cumplidos"
          value={data.monthsEvaluated > 0 ? `${data.monthsMet} de ${data.monthsEvaluated}` : '—'}
          hint={rate !== null ? `${rate} % de los meses con objetivo` : 'Aún no hay meses con objetivo'}
        />
        <StatCard icon={PiggyBank} label="Ahorro medio" value={data.averageSavings != null ? signed(data.averageSavings) : '—'} hint="Por mes cerrado" />
        <StatCard icon={Target} label="Gasto medio" value={data.averageExpense != null ? formatMoney(data.averageExpense) : '—'} hint="Por mes cerrado" />
      </div>

      <MonthGrid months={data.months} projected={data.current.projectedSavings} />

      {lastYear.length > 1 && <SavingsBars months={lastYear} />}

      {closed.length === 0 ? (
        <EmptyState title="Aún no hay meses cerrados">Cuando acabe este mes verás aquí si cumpliste tus objetivos.</EmptyState>
      ) : (
        <ul className="mt-6 divide-y divide-white/[0.05] rounded-3xl bg-white/[0.03] px-5 ring-1 ring-white/[0.06]">
          {[...closed].reverse().map((m) => (
            <MonthRow key={m.month} month={m} />
          ))}
        </ul>
      )}
    </section>
  )
}

/** Todos los meses con movimientos, por años: verde si se cumplio el objetivo de ahorro, rojo si no. */
function MonthGrid({ months, projected }: { months: BudgetMonthStatus[]; projected: number }) {
  const current = months[months.length - 1]?.month
  const withData = months.filter((m) => m.income !== 0 || m.expense !== 0 || m.month === current)
  if (withData.length === 0) return null
  const years = [...new Set(withData.map((m) => m.month.slice(0, 4)))].reverse()

  return (
    <div className="mb-6 space-y-5 rounded-3xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06]">
      {years.map((year) => (
        <div key={year}>
          <p className="mb-2.5 text-xs font-semibold tracking-wide text-slate-500">{year}</p>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {withData
              .filter((m) => m.month.startsWith(year))
              .map((m) => (
                <MonthTile key={m.month} month={m} isCurrent={m.month === current} projected={projected} />
              ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

function MonthTile({ month: m, isCurrent, projected }: { month: BudgetMonthStatus; isCurrent: boolean; projected: number }) {
  // El mes en curso aun no ha acabado: se juzga por lo que se ahorrara a fin de mes con los recurrentes que faltan
  const met = isCurrent && m.savingsGoal != null ? projected >= m.savingsGoal : m.savingsMet
  const tone =
    met === true
      ? 'bg-primary-400/12 ring-primary-400/35'
      : met === false
        ? 'bg-loss/12 ring-loss/35'
        : 'bg-white/[0.03] ring-white/[0.07]'
  const amountTone = met === true ? 'text-primary-200' : met === false ? 'text-loss' : 'text-white'
  const goal = m.savingsGoal == null ? 'Sin objetivo' : `${met ? '✓' : '✗'} ${formatMoney(m.savingsGoal)}`
  const note = isCurrent ? (m.savingsGoal == null ? 'En curso' : `En curso · ${goal}`) : goal

  return (
    <li
      className={`rounded-2xl px-3 py-2.5 ring-1 ${tone}`}
      title={`${formatMonth(m.month)}${isCurrent ? ` (a fin de mes: ${signed(projected)})` : ''} · ingresos ${formatMoney(m.income)} · gastos ${formatMoney(m.expense)}`}
    >
      <p className="text-xs font-medium text-slate-400 capitalize">{formatMonthShort(m.month)}</p>
      <p className={`mt-0.5 truncate text-[15px] font-semibold tracking-tight tabular-nums ${amountTone}`}>{signed(m.savings)}</p>
      <p className="truncate text-[10px] text-slate-500">{note}</p>
    </li>
  )
}

function StatCard({ icon: Icon, label, value, hint }: { icon: typeof Flame; label: string; value: string; hint: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/[0.06]">
      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <Icon className="size-3.5" /> {label}
      </p>
      <p className="mt-1 truncate text-lg font-semibold text-white tabular-nums">{value}</p>
      <p className="truncate text-[11px] text-slate-600">{hint}</p>
    </div>
  )
}

/**
 * Ahorro de cada mes en barras: verde si cumplio el objetivo, roja si no, gris si no tenia; la raya es el objetivo.
 * El mes actual, mas claro (aun no ha acabado).
 */
function SavingsBars({ months }: { months: BudgetMonthStatus[] }) {
  const values = months.flatMap((m) => [m.savings, m.savingsGoal ?? 0])
  const top = Math.max(0, ...values)
  const bottom = Math.min(0, ...values)
  const range = top - bottom || 1
  const zero = (top / range) * 100 // % desde arriba
  const at = (v: number) => ((top - v) / range) * 100

  return (
    <div className="rounded-3xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06]">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
        <Legend className="bg-primary-400" label="Cumplido" />
        <Legend className="bg-loss" label="No cumplido" />
        <Legend className="bg-slate-600" label="Sin objetivo" />
        <span className="flex items-center gap-1.5">
          <span className="h-0 w-3 border-t-2 border-dashed border-slate-300" /> Objetivo
        </span>
      </div>
      <div className="relative flex h-44 items-stretch gap-1.5 sm:gap-2.5">
        {/* Linea del cero */}
        <div className="pointer-events-none absolute inset-x-0 border-t border-white/10" style={{ top: `${zero}%` }} />
        {months.map((m, i) => {
          const isCurrent = i === months.length - 1
          const color = m.savingsGoal == null ? 'bg-slate-600' : isCurrent ? 'bg-primary-400' : m.savingsMet ? 'bg-primary-400' : 'bg-loss'
          const y1 = at(Math.max(m.savings, 0))
          const y2 = at(Math.min(m.savings, 0))
          return (
            <div
              key={m.month}
              className="relative flex-1"
              title={`${formatMonth(m.month)}: ${signed(m.savings)}${m.savingsGoal != null ? ` de ${formatMoney(m.savingsGoal)}` : ''}`}
            >
              <div
                className={`absolute inset-x-0 rounded-md ${color} ${isCurrent ? 'opacity-45' : ''}`}
                style={{ top: `${y1}%`, height: `${Math.max(0.8, y2 - y1)}%` }}
              />
              {m.savingsGoal != null && (
                <div className="absolute -inset-x-0.5 border-t-2 border-dashed border-slate-300" style={{ top: `${at(m.savingsGoal)}%` }} />
              )}
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex gap-1.5 sm:gap-2.5">
        {months.map((m) => (
          <span key={m.month} className="flex-1 truncate text-center text-[10px] text-slate-500 capitalize">
            {formatMonthShort(m.month)}
          </span>
        ))}
      </div>
    </div>
  )
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-2 rounded-sm ${className}`} /> {label}
    </span>
  )
}

function MonthRow({ month: m }: { month: BudgetMonthStatus }) {
  const exceeded = m.categories.filter((c) => c.exceeded)
  return (
    <li className="flex items-center gap-4 py-3.5">
      <span
        className={`grid size-8 shrink-0 place-items-center rounded-full ${
          m.allMet == null ? 'bg-white/[0.05] text-slate-600' : m.allMet ? 'bg-primary-400/15 text-primary-300' : 'bg-loss/15 text-loss'
        }`}
        aria-label={m.allMet == null ? 'Sin objetivos' : m.allMet ? 'Cumplido' : 'No cumplido'}
      >
        {m.allMet == null ? <span className="text-xs">—</span> : m.allMet ? <Check className="size-4" strokeWidth={2.5} /> : <XIcon className="size-4" strokeWidth={2.5} />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-100">{formatMonth(m.month)}</p>
        <p className="truncate text-xs text-slate-500">
          {m.savingsGoal != null ? `Objetivo ${formatMoney(m.savingsGoal)}` : 'Sin objetivo de ahorro'}
          {exceeded.length > 0 && <span className="text-loss"> · Pasado en {exceeded.map((c) => c.categoryName).join(', ')}</span>}
        </p>
      </div>
      <div className="text-right">
        <p className={`text-sm font-semibold tabular-nums ${m.savingsMet === false ? 'text-loss' : 'text-white'}`}>{signed(m.savings)}</p>
        <p className="text-[11px] text-slate-600 tabular-nums">gastado {formatMoney(m.expense)}</p>
      </div>
    </li>
  )
}

// ---------- Formulario ----------

function RuleForm({ editing, categories, onSaved, onCancel }: { editing: Editing; categories: Category[]; onSaved: () => void; onCancel: () => void }) {
  const { kind, rule } = editing
  const [amount, setAmount] = useState(rule ? String(rule.amount) : '')
  const [categoryId, setCategoryId] = useState(rule?.categoryId ? String(rule.categoryId) : '')
  const thisMonth = currentMonth()
  const [startMonth, setStartMonth] = useState(thisMonth)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const value = Number(amount.replace(',', '.'))
    if (!(value > 0)) {
      setError(new Error('Escribe una cantidad mayor que 0'))
      return
    }
    if (kind === 'CATEGORY' && !rule && !categoryId) {
      setError(new Error('Elige la categoría'))
      return
    }
    setSaving(true)
    setError(undefined)
    try {
      if (rule) await budgetPlanApi.updateAmount(rule.id, value)
      else await budgetPlanApi.create({ kind, categoryId: kind === 'CATEGORY' ? Number(categoryId) : null, amount: value, startMonth })
      onSaved()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  // Desde cuando cuenta (solo al crear): este mes o uno pasado, para juzgar tambien esos meses
  const startOptions = Array.from({ length: 12 }, (_, i) => {
    const m = shiftMonth(thisMonth, -i)
    return { value: m, label: i === 0 ? 'Este mes' : formatMonth(m) }
  })

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <p className="text-sm text-slate-400">
        {kind === 'SAVINGS'
          ? 'Lo que quieres ahorrar cada mes (ingresos menos gastos). Con él verás cuánto puedes gastar todavía.'
          : 'Lo máximo que quieres gastar cada mes en esta categoría.'}
      </p>

      {kind === 'CATEGORY' && !rule && (
        <Field label="Categoría">
          <Select
            aria-label="Categoría"
            value={categoryId}
            onChange={setCategoryId}
            placeholder="Elige categoría"
            options={categories.map((c) => ({
              value: String(c.id),
              label: c.name,
              icon: (
                <span className="inline-flex" style={{ color: categoryColor(c) }}>
                  <CategoryIcon name={c.name} className="size-4" strokeWidth={2} />
                </span>
              ),
            }))}
          />
        </Field>
      )}

      <Field label={kind === 'SAVINGS' ? 'Ahorrar al mes' : 'Gastar como mucho al mes'}>
        <div className="relative">
          <input
            className={`${inputClass} pr-8 tabular-nums`}
            inputMode="decimal"
            required
            autoFocus
            placeholder={kind === 'SAVINGS' ? '500' : '200'}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-slate-500">€</span>
        </div>
      </Field>

      {rule ? (
        <p className="text-xs text-slate-500">La nueva cantidad cuenta desde este mes; los meses anteriores se quedan con la que tenían.</p>
      ) : (
        <Field label="Desde">
          <Select aria-label="Desde" value={startMonth} onChange={setStartMonth} options={startOptions} />
        </Field>
      )}
      {!rule && startMonth !== thisMonth && (
        <p className="-mt-3 text-xs text-slate-500">Los meses desde {formatMonth(startMonth).toLowerCase()} también se juzgarán con este objetivo.</p>
      )}

      <ErrorMessage error={error} />
      <FormActions wide onCancel={onCancel} saving={saving} />
    </form>
  )
}

/** Importe con signo: "+412,50 €" o "−80,00 €". */
function signed(value: number): string {
  return `${value < 0 ? '−' : value > 0 ? '+' : ''}${formatMoney(Math.abs(value))}`
}

/** Hueco mientras carga, con la forma de la pagina: este mes, limites por categoria e historial. */
function BudgetSkeleton() {
  return (
    <div className="space-y-10" aria-busy>
      <section className="rounded-3xl bg-white/[0.03] p-6 ring-1 ring-white/[0.06] sm:p-7">
        <div className="flex flex-col gap-8 lg:flex-row lg:justify-between">
          <div>
            <Skeleton className="h-4 w-28" />
            <Skeleton className="mt-3 h-12 w-56 rounded-xl sm:h-14" />
            <Skeleton className="mt-3 h-4 w-52" />
          </div>
          <div className="w-full lg:max-w-sm">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="mt-3 h-7 w-40 rounded-lg" />
            <Skeleton className="mt-4 h-2.5 w-full rounded-full" />
          </div>
        </div>
        <div className="mt-7 grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-5 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i}>
              <Skeleton className="h-3 w-14" />
              <Skeleton className="mt-2 h-5 w-20" />
            </div>
          ))}
        </div>
      </section>
      <section>
        <Skeleton className="mb-4 h-5 w-44" />
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 2 }, (_, i) => (
            <Skeleton key={i} className="h-32 rounded-3xl" />
          ))}
        </div>
      </section>
      <section>
        <Skeleton className="mb-4 h-5 w-40" />
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-56 rounded-3xl" />
      </section>
    </div>
  )
}
