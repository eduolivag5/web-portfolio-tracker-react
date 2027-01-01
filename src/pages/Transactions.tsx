import { ChevronLeft, ChevronRight, PiggyBank, Plus, Repeat, ListChecks, Search, SlidersHorizontal, Tag, Tags, X, type LucideIcon } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { recurringApi, recurringTransfersApi, transactionsApi, transfersApi } from '../api/endpoints'
import { queries } from '../api/queries'
import type { BudgetOverview, Category, Transaction, TransactionType, Transfer } from '../api/types'
import { accountOptions } from '../components/accountOptions'
import { DailyBars, type DailyPoint } from '../components/charts'
import { DatePicker } from '../components/DatePicker'
import GroupPicker from '../components/GroupPicker'
import { SelectionAction, SelectionBar } from '../components/SelectionBar'
import { Select } from '../components/Select'
import CategoryIcon from '../components/CategoryIcon'
import TransactionList from '../components/TransactionList'
import { UndoBar } from '../components/UndoBar'
import { Button, Delta, EmptyState, ErrorMessage, Field, Kpi, KpiStrip, Loading, LoadingRows, Modal, PageHeader, Tabs } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { comparisonPeriod, currentMonth, formatDate, formatMoney, formatMonth, formatMonthShort, inComparisonPeriod, monthRange, shiftMonth, today } from '../lib/format'
import { acceptOwnChanges } from '../lib/liveSync'
import { plannedFrom } from '../lib/planned'
import { isRefund, refundsByExpense } from '../lib/refunds'
import { inputClass } from '../lib/styles'
import { categoryColor, chartColors, tint } from '../lib/theme'
import TransactionForm from './TransactionForm'
import { useSavedHighlight } from '../lib/useSavedHighlight'

type TypeFilter = TransactionType | 'TRANSFER' | 'ALL'

/** Borrado pendiente: se quita de la lista al momento, pero no se borra en la API hasta que pasa el tiempo de deshacer. */
type PendingDelete = { kind: 'transaction'; item: Transaction } | { kind: 'transfer'; item: Transfer }

/** Tiempo para deshacer un borrado. */
const UNDO_MS = 6000

function removeNow(p: PendingDelete): Promise<unknown> {
  return p.kind === 'transaction' ? transactionsApi.remove(p.item.id) : transfersApi.remove(p.item.id)
}

/** Marca de "todo el tiempo" en lugar de un mes. */
const ALL = 'all'

function totals(list: Transaction[]) {
  const income = list.filter((t) => t.type === 'INCOME').reduce((sum, t) => sum + t.netAmount, 0)
  const expense = list.filter((t) => t.type === 'EXPENSE').reduce((sum, t) => sum + t.netAmount, 0)
  return { income, expense, savings: income - expense }
}

export default function Transactions() {
  const [month, setMonth] = useState(currentMonth())
  const [savedId, markSaved] = useSavedHighlight()
  // Todo el tiempo en vez de un mes: totales, grafico por meses y gasto por categorias de todo el historico
  const [allTime, setAllTime] = useState(false)
  const [type, setType] = useState<TypeFilter>('ALL')
  const [search, setSearch] = useState('')
  // Filtros de la lista ('' = sin filtro): cuenta, fechas desde/hasta e importe mayor/menor que
  const [filtersOpen, setFiltersOpen] = useState(false)
  // Modo seleccion (para agrupar): los movimientos marcados, por id
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Map<number, Transaction>>(() => new Map())
  const [grouping, setGrouping] = useState(false)
  const groups = useApi(...queries.groups())
  const budget = useApi(...queries.budgetOverview())
  // Desde la pagina de una cuenta se llega con ?cuenta=id: la lista sale ya filtrada por ella
  const [accountFilter, setAccountFilter] = useState(() => new URLSearchParams(window.location.search).get('cuenta') ?? '')
  // '' = todas; 'none' = sin categoria; si no, el id
  const [categoryFilter, setCategoryFilter] = useState('')
  const [fromFilter, setFromFilter] = useState('')
  const [toFilter, setToFilter] = useState('')
  const [minFilter, setMinFilter] = useState('')
  const [maxFilter, setMaxFilter] = useState('')
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null)
  const [editingTransfer, setEditingTransfer] = useState<Transfer | null>(null)
  const navigate = useNavigate()
  const [actionError, setActionError] = useState<unknown>()
  const queryClient = useQueryClient()
  // Borrar no pregunta: se quita de la lista y durante UNDO_MS se puede deshacer; luego se borra de verdad
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null)
  const pendingRef = useRef<PendingDelete | null>(null)
  const timerRef = useRef<number | undefined>(undefined)

  async function commitDelete(p: PendingDelete) {
    try {
      await removeNow(p)
    } catch (err) {
      setActionError(err)
    }
    void queryClient.invalidateQueries()
    acceptOwnChanges()
  }

  function flushDelete() {
    window.clearTimeout(timerRef.current)
    const p = pendingRef.current
    pendingRef.current = null
    setPendingDelete(null)
    if (p) void commitDelete(p)
  }

  function scheduleDelete(p: PendingDelete) {
    // Si habia otro pendiente, ese ya se borra
    flushDelete()
    pendingRef.current = p
    setPendingDelete(p)
    timerRef.current = window.setTimeout(flushDelete, UNDO_MS)
  }

  function undoDelete() {
    window.clearTimeout(timerRef.current)
    pendingRef.current = null
    setPendingDelete(null)
  }

  // Al salir de la pagina con un borrado pendiente, se borra ya (no se pierde la orden)
  useEffect(
    () => () => {
      window.clearTimeout(timerRef.current)
      const p = pendingRef.current
      if (p) {
        void removeNow(p).finally(() => {
          void queryClient.invalidateQueries()
          acceptOwnChanges()
        })
      }
    },
    [queryClient],
  )

  const { to } = monthRange(month)
  // Se piden el mes elegido y el anterior (para comparar). Filtro de tipo y busqueda se aplican aqui.
  // Cada resultado lleva su mes: al cambiar de mes se sigue viendo el anterior (atenuado) hasta que llega el nuevo
  const transactions = useApi<{ month: string; list: Transaction[] }>(...(allTime ? ([['transactions', 'all'], async () => ({ month: ALL, list: await transactionsApi.list() })] as const) : queries.monthTransactions(month)))
  // Las cuentas y categorias solo hacen falta para el formulario: si fallan, la lista sigue funcionando
  const accounts = useApi(...queries.accounts(true))
  const categories = useApi(...queries.categories())
  // Traspasos entre cuentas propias del mes: se ven en la lista, pero no cuentan como ingresos ni gastos
  const transfers = useApi<{ month: string; list: Transfer[] }>(...(allTime ? ([['transfers', 'all'], async () => ({ month: ALL, list: await transfersApi.list() })] as const) : queries.monthTransfers(month)))
  // Recurrentes que aun no se han apuntado, hasta el final del mes elegido (solo en el mes actual y los siguientes)
  const daysToMonthEnd = Math.round((new Date(`${to}T12:00:00`).getTime() - new Date(`${today()}T12:00:00`).getTime()) / 86_400_000)
  const plannedDays = daysToMonthEnd >= 0 ? Math.min(366, Math.max(1, daysToMonthEnd)) : 0
  const upcoming = useApi(['recurring', 'planned', plannedDays], async () =>
    plannedDays === 0 ? [] : plannedFrom(await recurringApi.upcoming(plannedDays), await recurringTransfersApi.upcoming(plannedDays)),
  )
  // Para la tarjeta de recurrentes: lo que suman al mes
  const recurringSummary = useApi(...queries.recurringSummary())
  // Con fechas en el filtro, la lista es la de esas fechas (pueden ser de varios meses), no la del mes elegido
  const rangeActive = fromFilter !== '' || toFilter !== ''
  const rangeKey = { from: fromFilter || undefined, to: toFilter || undefined }
  const rangeTransactions = useApi(['transactions', 'range', rangeKey], () => (rangeActive ? transactionsApi.list(rangeKey) : Promise.resolve([])))
  const rangeTransfers = useApi(['transfers', 'range', rangeKey], () => (rangeActive ? transfersApi.list(rangeKey) : Promise.resolve([])))

  // Mes de los datos que se muestran: el elegido, o el anterior mientras llegan los del nuevo
  const shownAll = (transactions.data?.month ?? (allTime ? ALL : month)) === ALL
  // En "todo el tiempo", para lo que necesita un mes (grafico diario, recurrentes) se usa el actual
  const shownMonth = shownAll ? currentMonth() : (transactions.data?.month ?? month)
  // Se compara con el mismo periodo del mes anterior: si el mes va por el dia 10, con el 1-10 del anterior
  const period = comparisonPeriod(shownMonth)
  const ready = transactions.data !== undefined
  const stale = ready && transactions.loading
  const list = transactions.data?.list ?? []
  const all = shownAll ? list : list.filter((t) => t.transactionDate.startsWith(shownMonth))
  const previous = shownAll ? [] : list.filter((t) => inComparisonPeriod(t.transactionDate, period))
  const now = totals(all)
  const before = totals(previous)
  const prevLabel = period.label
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

  // Resumen del grafico: total, media por dia (en el mes actual, solo de los dias que ya han pasado) y el dia de mas gasto
  const isCurrentMonth = shownMonth === currentMonth()
  const daysElapsed = isCurrentMonth ? Number(today().slice(8, 10)) : shownMonth < currentMonth() ? daysInMonth : 0
  const spentTotal = daily.reduce((s, d) => s + d.value, 0)
  const dailyAverage = daysElapsed > 0 ? spentTotal / daysElapsed : 0
  const topDay = daily.reduce<DailyPoint | null>((best, d) => (d.value > 0 && (!best || d.value > best.value) ? d : best), null)

  // Todo el tiempo: gasto de cada mes, desde el primero con movimientos hasta el actual
  const firstMonth = list.reduce<string | null>((first, t) => (!first || t.transactionDate < first ? t.transactionDate : first), null)?.slice(0, 7) ?? currentMonth()
  const monthKeys: string[] = []
  for (let k = firstMonth; k <= currentMonth() && monthKeys.length < 240; k = shiftMonth(k, 1)) monthKeys.push(k)
  const monthly: DailyPoint[] = monthKeys.map((k, i) => ({
    day: i + 1,
    label: formatMonth(k),
    value: list.filter((t) => t.type === 'EXPENSE' && t.transactionDate.startsWith(k)).reduce((s, t) => s + t.netAmount, 0),
  }))
  const monthlyTotal = monthly.reduce((s, d) => s + d.value, 0)
  const monthlyAverage = monthly.length > 0 ? monthlyTotal / monthly.length : 0
  const topMonth = monthly.reduce<DailyPoint | null>((best, d) => (d.value > 0 && (!best || d.value > best.value) ? d : best), null)
  const monthTick = (d: number) => {
    const step = Math.ceil(monthKeys.length / 12)
    return (d - 1) % step === 0 ? formatMonthShort(monthKeys[d - 1]) : ''
  }

  const query = search.trim().toLowerCase()
  const own = all.filter((t) => !isRefund(t))
  const monthTransfers = shownAll ? (transfers.data?.list ?? []) : (transfers.data?.list ?? []).filter((t) => t.transferDate.startsWith(shownMonth))
  // Lo que aun no se ha apuntado (la API apunta cada uno en su dia: al crearlo si es hoy, y cada noche). Si alguno de
  // hoy o de antes sigue pendiente, tambien sale: si no, no se veria en ningun sitio
  const monthPlanned = (upcoming.data ?? []).filter((p) => p.date.startsWith(shownMonth))

  // Lo que se lista: el mes elegido o, con fechas en el filtro, esas fechas
  const inRange = (date: string) => (!fromFilter || date >= fromFilter) && (!toFilter || date <= toFilter)
  const sourceList = rangeActive ? (rangeTransactions.data ?? []) : all
  const sourceTransfers = rangeActive ? (rangeTransfers.data ?? []) : monthTransfers
  // En "todo el tiempo" no se mezclan los previstos: es lo que ya ha pasado
  const sourcePlanned = rangeActive ? (upcoming.data ?? []).filter((p) => inRange(p.date)) : shownAll ? [] : monthPlanned
  const listReady = rangeActive ? rangeTransactions.data !== undefined : ready
  const listError = rangeActive ? rangeTransactions.error : transactions.error
  // Las devoluciones van dentro de su gasto: no cuentan como movimientos, pero la busqueda tambien mira en las cargadas
  const refunds = refundsByExpense(rangeActive ? sourceList : list)
  const listOwn = sourceList.filter((t) => !isRefund(t))

  const matches = (t: Transaction) => [t.description, t.categoryName, t.accountName, t.counterparty].some((v) => v?.toLowerCase().includes(query))
  const filterAccountId = accountFilter ? Number(accountFilter) : null
  const activeFiltersCount = () => [filterAccountId != null, categoryFilter !== '', rangeActive, parseAmount(minFilter) != null || parseAmount(maxFilter) != null].filter(Boolean).length
  const categoryActive = categoryFilter !== ''
  const inCategory = (t: Transaction) => !categoryActive || (categoryFilter === 'none' ? t.categoryId == null : t.categoryId === Number(categoryFilter))
  const min = parseAmount(minFilter)
  const max = parseAmount(maxFilter)
  /** Importe dentro de los limites (mayor o igual que el minimo, menor o igual que el maximo). */
  const inAmount = (value: number) => (min == null || value >= min) && (max == null || value <= max)
  // Todo menos el tipo: asi los contadores de las pestañas cuentan lo que se ve con la busqueda y los filtros
  const passes = (t: Transaction) =>
    !(pendingDelete?.kind === 'transaction' && pendingDelete.item.id === t.id) &&
    (filterAccountId == null || t.accountId === filterAccountId) &&
    inCategory(t) &&
    inAmount(t.netAmount) &&
    (!query || matches(t) || (refunds.get(t.id) ?? []).some(matches))
  const filteredOwn = listOwn.filter(passes)
  const visible = filteredOwn.filter((t) => type === 'ALL' || t.type === type)
  // Los previstos no dicen de que cuenta ni categoria son: con esos filtros no se muestran
  const visiblePlanned = sourcePlanned.filter(
    (p) =>
      filterAccountId == null &&
      !categoryActive &&
      inAmount(p.amount) &&
      (type === 'ALL' || type === p.kind) &&
      (!query || [p.description, p.detail].some((v) => v.toLowerCase().includes(query))),
  )
  const filteredTransfers = sourceTransfers.filter(
    (t) =>
      !(pendingDelete?.kind === 'transfer' && pendingDelete.item.id === t.id) &&
      // Los traspasos no tienen categoria
      !categoryActive &&
      (filterAccountId == null || t.fromAccountId === filterAccountId || t.toAccountId === filterAccountId) &&
      inAmount(t.amount) &&
      (!query || [t.description, t.fromAccountName, t.toAccountName].some((v) => v?.toLowerCase().includes(query))),
  )
  const visibleTransfers = type === 'ALL' || type === 'TRANSFER' ? filteredTransfers : []
  // Con busqueda o filtros, cuanto suma lo que se ve (los totales de arriba son del mes entero)
  const narrowed = query !== '' || activeFiltersCount() > 0
  const visibleIncome = visible.filter((t) => t.type === 'INCOME').reduce((sum, t) => sum + t.netAmount, 0)
  const visibleExpense = visible.filter((t) => t.type === 'EXPENSE').reduce((sum, t) => sum + t.netAmount, 0)
  // Con fechas en el filtro, las cifras de arriba son las de esas fechas
  const rangeTotals = totals(sourceList)
  const rangeText = `${fromFilter ? formatDate(fromFilter).replace(/ \d{4}$/, '') : 'Inicio'} – ${toFilter ? formatDate(toFilter).replace(/ \d{4}$/, '') : 'hoy'}`
  const rangeReady = rangeTransactions.data !== undefined
  const rangeKpi = (value: string) => (rangeReady ? value : rangeTransactions.error ? '—' : undefined)
  const activeFilters = activeFiltersCount()

  /** Al cambiar de pestaña, una categoria del otro tipo (de gasto en Ingresos...) deja de filtrar. */
  function changeType(next: TypeFilter) {
    setType(next)
    const category = categories.data?.find((c) => String(c.id) === categoryFilter)
    if (category && (next === 'EXPENSE' || next === 'INCOME') && category.type !== next) setCategoryFilter('')
  }

  function toggleSelect(t: Transaction) {
    setSelected((prev) => {
      const next = new Map(prev)
      if (next.has(t.id)) next.delete(t.id)
      else next.set(t.id, t)
      return next
    })
  }

  function stopSelecting() {
    setSelecting(false)
    setSelected(new Map())
  }

  function clearFilters() {
    setAccountFilter('')
    setCategoryFilter('')
    setFromFilter('')
    setToFilter('')
    setMinFilter('')
    setMaxFilter('')
  }

  // Tarjeta de recurrentes: el siguiente pendiente del mes que se ve (si es el actual o futuro)
  const nextPlanned = monthPlanned[0]
  // Tarjeta de categorias: las de mas gasto del mes
  const topCategories = expenseByCategory(own, categories.data ?? [])

  function handleDeleteTransfer(t: Transfer) {
    setActionError(undefined)
    scheduleDelete({ kind: 'transfer', item: t })
  }

  async function handleDelete(t: Transaction) {
    setActionError(undefined)
    // Los movimientos se pueden deshacer. Las devoluciones van en una lista aparte dentro de su gasto: se confirman
    if (!isRefund(t)) {
      scheduleDelete({ kind: 'transaction', item: t })
      return
    }
    if (!confirm(`¿Eliminar la devolución "${t.description}"?`)) return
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
        title="Movimientos"
        actions={
          <Button icon={Plus} onClick={() => setEditing('new')}>
            Nuevo
          </Button>
        }
      />

      <MonthSwitcher
        month={month}
        allTime={allTime}
        range={rangeActive ? rangeText : null}
        onClearRange={() => {
          setFromFilter('')
          setToFilter('')
        }}
        onChange={(next) => {
          setAllTime(false)
          setMonth(next)
        }}
        onAllTime={() => setAllTime(true)}
      />

      {rangeActive ? (
        <KpiStrip className="mb-10">
          <Kpi label="Ingresos" marker={chartColors.income} value={rangeKpi(formatMoney(rangeTotals.income))} footer={<span className="text-xs text-slate-500">{rangeText}</span>} />
          <Kpi label="Gastos" marker={chartColors.expense} value={rangeKpi(formatMoney(rangeTotals.expense))} footer={<span className="text-xs text-slate-500">{rangeText}</span>} />
          <Kpi label="Ahorro" value={rangeKpi(formatMoney(rangeTotals.savings))} footer={<span className="text-xs text-slate-500">{rangeText}</span>} />
          <Kpi label="Movimientos" value={rangeKpi(String(sourceList.length))} footer={<span className="text-xs text-slate-500">{rangeText}</span>} />
        </KpiStrip>
      ) : shownAll ? (
        <KpiStrip className="mb-10">
          <Kpi label="Ingresos" marker={chartColors.income} value={kpi(formatMoney(now.income))} footer={<span className="text-xs text-slate-500">{formatMoney(now.income / Math.max(1, monthKeys.length))} al mes</span>} />
          <Kpi label="Gastos" marker={chartColors.expense} value={kpi(formatMoney(now.expense))} footer={<span className="text-xs text-slate-500">{formatMoney(now.expense / Math.max(1, monthKeys.length))} al mes</span>} />
          <Kpi
            label="Ahorro"
            value={kpi(formatMoney(now.savings))}
            footer={<span className="text-xs text-slate-500">{now.income > 0 ? `${Math.round((now.savings / now.income) * 100)} % de lo ingresado` : '—'}</span>}
          />
          <Kpi label="Movimientos" value={kpi(String(all.length))} footer={<span className="text-xs text-slate-500">Desde {formatMonth(firstMonth).toLowerCase()}</span>} />
        </KpiStrip>
      ) : (
        <KpiStrip className="mb-10">
          <Kpi label="Ingresos" marker={chartColors.income} value={kpi(formatMoney(now.income))} footer={<Delta current={now.income} previous={before.income} upIsGood label={prevLabel} />} />
          <Kpi label="Gastos" marker={chartColors.expense} value={kpi(formatMoney(now.expense))} footer={<Delta current={now.expense} previous={before.expense} upIsGood={false} label={prevLabel} />} />
          <Kpi label="Ahorro" value={kpi(formatMoney(now.savings))} footer={<Delta current={now.savings} previous={before.savings} upIsGood label={prevLabel} />} />
          <Kpi label="Movimientos" value={kpi(String(all.length))} footer={<span className="text-xs text-slate-500">{previous.length} en {prevLabel}</span>} />
        </KpiStrip>
      )}

      {/* Accesos: 2 x 2 en movil y en una fila en PC, siempre todos a la vista */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <ShortcutCard
              icon={Repeat}
              tone="#60a5fa"
              title="Recurrentes"
              value={recurringValue(recurringSummary.data)}
              detail={nextPlanned ? `Próximo: ${nextPlanned.description} · ${formatDate(nextPlanned.date).replace(/ \d{4}$/, '')}` : 'Nada pendiente este mes'}
              onClick={() => navigate('/recurrentes')}
            />
            <ShortcutCard
              icon={Tags}
              tone="#f59e0b"
              title="Categorías"
              value={topCategories[0] ? topCategories[0].name : 'Sin gastos'}
              detail={topCategories[0] ? `La que más: ${formatMoney(topCategories[0].total)}` : shownAll ? 'Sin gastos' : `En ${formatMonth(shownMonth)}`}
              onClick={() => navigate('/categorias')}
            >
              <CategoryBar items={topCategories} />
            </ShortcutCard>
            <ShortcutCard
              icon={PiggyBank}
              tone="#3fd67c"
              title="Presupuesto"
              value={budgetValue(budget.data)}
              detail={budgetDetail(budget.data)}
              onClick={() => navigate('/presupuesto')}
            >
              <BudgetBar data={budget.data} />
            </ShortcutCard>
            <ShortcutCard
              icon={Tag}
              tone="#a78bfa"
              title="Grupos"
              value={groups.data?.[0]?.name ?? 'Sin grupos'}
              detail={
                groups.data?.[0]
                  ? `${formatMoney(groups.data[0].expenseTotal)} gastado${groups.data.length > 1 ? ` · ${groups.data.length} grupos` : ''}`
                  : 'Selecciona movimientos y agrúpalos'
              }
              onClick={() => navigate('/grupos')}
            />
      </div>

      {/* Gasto de cada dia del mes (o de cada mes, en "todo el tiempo"), con su resumen arriba. Con fechas en el filtro no sale: seria de otro periodo */}
      {!rangeActive && (
      <section className={`animate-rise mb-10 rounded-3xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06] transition-opacity duration-200 sm:p-6 ${stale ? 'opacity-50' : ''}`}>
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-white">{shownAll ? 'Gasto mensual' : 'Gasto diario'}</h2>
            <p className="text-xs text-slate-500">{shownAll ? `Desde ${formatMonth(firstMonth).toLowerCase()}` : formatMonth(shownMonth)}</p>
          </div>
          {shownAll ? (
            <dl className="grid grid-cols-3 gap-3 sm:flex sm:gap-8">
              <ChartStat label="Gastado" value={ready ? formatMoney(monthlyTotal) : undefined} />
              <ChartStat label="Media al mes" value={ready ? (monthlyAverage > 0 ? formatMoney(monthlyAverage) : '—') : undefined} />
              <ChartStat label="Mes con más gasto" value={ready ? (topMonth ? formatMoney(topMonth.value) : '—') : undefined} hint={topMonth?.label} />
            </dl>
          ) : (
            <dl className="grid grid-cols-3 gap-3 sm:flex sm:gap-8">
              <ChartStat label="Gastado" value={ready ? formatMoney(spentTotal) : undefined} />
              <ChartStat label="Media al día" value={ready ? (dailyAverage > 0 ? formatMoney(dailyAverage) : '—') : undefined} />
              <ChartStat
                label="Día con más gasto"
                value={ready ? (topDay ? formatMoney(topDay.value) : '—') : undefined}
                hint={topDay ? topDay.label.replace(/ de \w+$/, '') : undefined}
              />
            </dl>
          )}
        </div>
        {!ready && !transactions.error ? (
          <Loading className="h-48" />
        ) : shownAll ? (
          <DailyBars data={monthly} average={monthlyAverage} className="h-32 sm:h-48" tickLabel={monthTick} averageLabel="mes" />
        ) : (
          <DailyBars data={daily} average={dailyAverage} className="h-32 sm:h-48" />
        )}
      </section>
      )}

      {shownAll && ready && !rangeActive && (
        <AllTimeCategories
          transactions={own}
          categories={categories.data ?? []}
          selected={categoryFilter}
          onSelect={(id) => {
            setCategoryFilter(id)
            setType('EXPENSE')
          }}
        />
      )}

      <section className={`animate-rise transition-opacity duration-200 ${stale ? 'opacity-50' : ''}`}>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <Tabs
            value={type}
            onChange={changeType}
            options={[
              { value: 'ALL', label: 'Todos', count: filteredOwn.length },
              { value: 'EXPENSE', label: 'Gastos', count: filteredOwn.filter((t) => t.type === 'EXPENSE').length },
              { value: 'INCOME', label: 'Ingresos', count: filteredOwn.filter((t) => t.type === 'INCOME').length },
              ...(sourceTransfers.length > 0 ? [{ value: 'TRANSFER' as const, label: 'Traspasos', count: filteredTransfers.length }] : []),
            ]}
          />
          <div className="flex w-full gap-2 sm:w-auto">
            <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-500" />
              <input className={`${inputClass} rounded-full pl-10`} placeholder="Buscar movimientos" aria-label="Buscar movimientos por descripción, categoría o cuenta" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              className={`relative inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium ring-1 transition-colors sm:h-[42px] ${
                filtersOpen || activeFilters > 0 ? 'bg-primary-400/10 text-primary-200 ring-primary-400/40' : 'text-slate-300 ring-white/10 hover:text-white hover:ring-white/20'
              }`}
            >
              <SlidersHorizontal className="size-4" />
              <span className="max-sm:sr-only">Filtros</span>
              {activeFilters > 0 && (
                <span className="grid size-5 place-items-center rounded-full bg-primary-400 text-[11px] font-bold text-slate-950">{activeFilters}</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
              aria-pressed={selecting}
              className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium ring-1 transition-colors sm:h-[42px] ${
                selecting ? 'bg-primary-400/10 text-primary-200 ring-primary-400/40' : 'text-slate-300 ring-white/10 hover:text-white hover:ring-white/20'
              }`}
            >
              <ListChecks className="size-4" />
              <span>Seleccionar</span>
            </button>
          </div>
        </div>

        {/* Filtros: cuenta, fechas e importe. Se pliegan; el boton dice cuantos hay puestos */}
        <div className={`grid transition-[grid-template-rows] duration-300 ease-smooth ${filtersOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
          <div className="min-h-0 overflow-hidden" inert={!filtersOpen}>
            <div className="-mt-2 mb-6 grid grid-cols-2 gap-3 rounded-3xl bg-white/[0.03] p-4 ring-1 ring-white/[0.06] sm:grid-cols-3 sm:p-5 xl:grid-cols-6">
              <Field label="Cuenta">
                <Select
                  aria-label="Cuenta"
                  value={accountFilter}
                  onChange={setAccountFilter}
                  options={[{ value: '', label: 'Todas' }, ...accountOptions(accounts.data ?? [])]}
                />
              </Field>
              <Field label="Categoría">
                <Select
                  aria-label="Categoría"
                  value={categoryFilter}
                  onChange={setCategoryFilter}
                  options={categoryFilterOptions(categories.data ?? [], type)}
                />
              </Field>
              <Field label="Desde">
                <DatePicker aria-label="Desde" placeholder="Inicio" value={fromFilter} max={toFilter || undefined} onChange={setFromFilter} />
              </Field>
              <Field label="Hasta">
                <DatePicker aria-label="Hasta" placeholder="Hoy" value={toFilter} min={fromFilter || undefined} onChange={setToFilter} />
              </Field>
              <Field label="Mayor que">
                <AmountInput value={minFilter} onChange={setMinFilter} placeholder="0" />
              </Field>
              <Field label="Menor que">
                <AmountInput value={maxFilter} onChange={setMaxFilter} placeholder="Sin límite" />
              </Field>
              {activeFilters > 0 && (
                <div className="col-span-full flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-slate-400 transition-colors hover:bg-white/[0.05] hover:text-white"
                  >
                    <X className="size-3.5" /> Quitar filtros
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {actionError != null && (
          <div className="mb-4">
            <ErrorMessage error={actionError} />
          </div>
        )}

        {narrowed && listReady && type !== 'TRANSFER' && visible.length > 0 && (
          <p className="mb-4 text-sm text-slate-400 tabular-nums">
            <span className="font-semibold text-white">
              {visible.length} {visible.length === 1 ? 'movimiento' : 'movimientos'}
            </span>
            {visibleExpense > 0 && <> · −{formatMoney(visibleExpense)} en gastos</>}
            {visibleIncome > 0 && <span className="text-income-text"> · +{formatMoney(visibleIncome)} en ingresos</span>}
          </p>
        )}

        {!listReady && !listError ? (
          <LoadingRows rows={6} />
        ) : listError && (rangeActive || !stale) ? (
          <ErrorMessage error={listError} />
        ) : visible.length === 0 && visibleTransfers.length === 0 && visiblePlanned.length === 0 ? (
          <EmptyState
            title={
              sourceList.length === 0 && sourceTransfers.length === 0 && sourcePlanned.length === 0
                ? rangeActive
                  ? 'No hay movimientos en esas fechas'
                  : 'No hay movimientos este mes'
                : 'Nada coincide con el filtro'
            }
          >
            {sourceList.length === 0 && sourceTransfers.length === 0 && sourcePlanned.length === 0 && !rangeActive
              ? 'Añade el primero con «Nuevo».'
              : 'Prueba con otra búsqueda, tipo o filtro.'}
          </EmptyState>
        ) : (
          <TransactionList
            grouped
            transactions={type === 'TRANSFER' ? [] : visible}
            // Al seleccionar solo se pueden marcar movimientos: los traspasos y previstos no se muestran
            transfers={selecting ? [] : visibleTransfers}
            planned={selecting ? [] : visiblePlanned}
            selectedIds={selecting ? new Set(selected.keys()) : undefined}
            onToggleSelect={selecting ? toggleSelect : undefined}
            onOpenPlanned={() => navigate('/recurrentes')}
            categories={categories.data}
            onEdit={setEditing}
            onDelete={handleDelete}
            onEditTransfer={setEditingTransfer}
            highlightId={savedId}
            onDeleteTransfer={handleDeleteTransfer}
          />
        )}
      </section>

      {pendingDelete && !selecting && (
        <UndoBar message={pendingDelete.kind === 'transfer' ? 'Traspaso borrado' : `«${pendingDelete.item.description}» borrado`} onUndo={undoDelete} />
      )}

      {selecting && (
        <SelectionBar selected={[...selected.values()]} onCancel={stopSelecting}>
          <SelectionAction onClick={() => setGrouping(true)} disabled={selected.size === 0}>
            <Tag className="size-4" /> Agrupar
          </SelectionAction>
        </SelectionBar>
      )}

      {grouping && (
        <Modal title="Agrupar movimientos" onClose={() => setGrouping(false)}>
          <GroupPicker
            transactions={[...selected.values()]}
            onCancel={() => setGrouping(false)}
            onDone={() => {
              setGrouping(false)
              stopSelecting()
              transactions.reload()
            }}
          />
        </Modal>
      )}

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
            onSaved={(id) => {
              setEditing(null)
              markSaved(id)
              transactions.reload()
            }}
          />
        </Modal>
      )}
    </>
  )
}

/** Selector de mes: en su propia fila, centrado en movil; vuelve al mes actual con un toque. */
function MonthSwitcher({
  month,
  allTime,
  range,
  onClearRange,
  onChange,
  onAllTime,
}: {
  month: string
  allTime: boolean
  /** Fechas del filtro ("3 nov – 15 dic"): mandan sobre el mes, asi que en su lugar se ven ellas. */
  range: string | null
  onClearRange: () => void
  onChange: (month: string) => void
  onAllTime: () => void
}) {
  const thisMonth = currentMonth()
  if (range) {
    return (
      <div className="-mt-2 mb-8 flex items-center justify-center gap-2 sm:justify-start">
        <div className="flex items-center gap-1 rounded-full bg-primary-400/10 py-1 pr-1 pl-4 ring-1 ring-primary-400/40">
          <span className="text-sm font-semibold text-primary-100 tabular-nums">{range}</span>
          <button
            type="button"
            onClick={onClearRange}
            aria-label="Quitar las fechas y volver al mes"
            className="grid size-9 place-items-center rounded-full text-primary-200 transition-colors hover:bg-white/5 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="-mt-2 mb-8 flex items-center justify-center gap-2 sm:justify-start">
      <div className="flex items-center gap-1 rounded-full bg-white/[0.04] p-1 ring-1 ring-white/[0.07]">
        <button
          type="button"
          className="grid size-9 place-items-center rounded-full text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
          onClick={() => onChange(allTime ? shiftMonth(thisMonth, -1) : shiftMonth(month, -1))}
          aria-label="Mes anterior"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span key={allTime ? 'all' : month} className="w-40 animate-fade-in text-center text-sm font-semibold text-white capitalize">
          {allTime ? 'Todo el tiempo' : formatMonth(month)}
        </span>
        <button
          type="button"
          className="grid size-9 place-items-center rounded-full text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
          onClick={() => onChange(allTime ? thisMonth : shiftMonth(month, 1))}
          aria-label="Mes siguiente"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <button
        type="button"
        onClick={allTime ? () => onChange(thisMonth) : onAllTime}
        aria-pressed={allTime}
        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
          allTime ? 'bg-primary-400 text-slate-950 hover:bg-primary-300' : 'text-slate-300 ring-1 ring-white/[0.12] hover:bg-white/[0.06]'
        }`}
      >
        Todo
      </button>
      {!allTime && month !== thisMonth && (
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

/** Gasto de todo el tiempo por categoria, de mas a menos. Al tocar una, la lista de abajo se filtra por ella. */
function AllTimeCategories({
  transactions,
  categories,
  selected,
  onSelect,
}: {
  transactions: Transaction[]
  categories: Category[]
  selected: string
  onSelect: (id: string) => void
}) {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const rows = new Map<string, { key: string; name: string; total: number; count: number; color: string }>()
  for (const t of transactions) {
    if (t.type !== 'EXPENSE' || t.netAmount <= 0) continue
    const key = t.categoryId != null ? String(t.categoryId) : 'none'
    const row = rows.get(key) ?? {
      key,
      name: t.categoryName ?? 'Sin categoría',
      total: 0,
      count: 0,
      color: t.categoryId != null ? categoryColor(byId.get(t.categoryId) ?? { id: t.categoryId, color: null }) : chartColors.other,
    }
    row.total += t.netAmount
    row.count += 1
    rows.set(key, row)
  }
  const sorted = [...rows.values()].sort((a, b) => b.total - a.total)
  const total = sorted.reduce((sum, r) => sum + r.total, 0)
  if (sorted.length === 0) return null

  return (
    <section className="animate-rise mb-10 rounded-3xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06] sm:p-6">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold tracking-tight text-white">Gasto por categoría</h2>
        <p className="text-xs text-slate-500">Toca una para ver sus movimientos</p>
      </div>
      <ul className="grid gap-x-10 gap-y-1 lg:grid-cols-2">
        {sorted.map((r) => {
          const active = selected === r.key
          return (
            <li key={r.key}>
              <button
                type="button"
                onClick={() => onSelect(active ? '' : r.key)}
                aria-pressed={active}
                className={`flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition-colors ${active ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'}`}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ backgroundColor: tint(r.color, 0.14), color: r.color }}>
                  <CategoryIcon name={r.key === 'none' ? null : r.name} className="size-4" strokeWidth={2} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm font-medium text-slate-100">{r.name}</span>
                    <span className="shrink-0 text-sm font-semibold text-white tabular-nums">{formatMoney(r.total)}</span>
                  </span>
                  <span className="mt-1.5 flex items-center gap-2.5">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                      <span className="block h-full rounded-full" style={{ width: `${(r.total / total) * 100}%`, backgroundColor: r.color }} />
                    </span>
                    <span className="w-16 shrink-0 text-right text-[11px] text-slate-500 tabular-nums">
                      {Math.round((r.total / total) * 100)}% · {r.count}
                    </span>
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Lo que se puede gastar todavia este mes, para el acceso al presupuesto. */
function budgetValue(data: BudgetOverview | undefined): string {
  if (!data) return '—'
  return data.current.canSpend < 0 ? `Pasado ${formatMoney(-data.current.canSpend)}` : `${formatMoney(data.current.canSpend)} libres`
}

function budgetDetail(data: BudgetOverview | undefined): string {
  if (!data) return 'Cuánto puedes gastar este mes'
  const goal = data.months[data.months.length - 1]?.savingsGoal
  if (goal == null) return 'Pon un objetivo de ahorro'
  return data.streak > 0 ? `Ahorrar ${formatMoney(goal)} · racha de ${data.streak}` : `Objetivo: ahorrar ${formatMoney(goal)}`
}

/** Dato del resumen del grafico; sin valor, un hueco mientras carga. */
function ChartStat({ label, value, hint }: { label: string; value: string | undefined; hint?: string }) {
  return (
    <div className="min-w-0 sm:text-right">
      <dt className="truncate text-[11px] text-slate-500">{label}</dt>
      {value === undefined ? (
        <dd className="mt-1 h-5 w-16 animate-pulse rounded-md bg-white/[0.06] sm:ml-auto" />
      ) : (
        <dd className="truncate text-[15px] font-semibold text-white tabular-nums">{value}</dd>
      )}
      {hint && <dd className="truncate text-[11px] text-slate-500 first-letter:uppercase">{hint}</dd>}
    </div>
  )
}

/** Barra del ahorro del mes frente al objetivo, para el acceso al presupuesto. */
function BudgetBar({ data }: { data: BudgetOverview | undefined }) {
  const now = data?.months[data.months.length - 1]
  const goal = now?.savingsGoal
  if (!now || goal == null || goal <= 0) return <div className="h-1.5 rounded-full bg-white/[0.06]" />
  const share = Math.max(0, Math.min(100, (now.savings / goal) * 100))
  const onTrack = data.current.projectedSavings >= goal
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]" title={`Ahorrado ${formatMoney(now.savings)} de ${formatMoney(goal)}`}>
      <div className={`h-full rounded-full ${onTrack ? 'bg-primary-400' : 'bg-loss'}`} style={{ width: `${share}%` }} />
    </div>
  )
}

/** Acceso a otra pagina con un resumen de lo que hay en ella. */
function ShortcutCard({
  icon: Icon,
  tone,
  title,
  value,
  detail,
  onClick,
  children,
}: {
  icon: LucideIcon
  /** Color del icono. */
  tone: string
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
      className="group flex min-w-0 flex-col rounded-3xl bg-white/[0.03] p-4 text-left ring-1 ring-white/[0.06] transition-[background-color,box-shadow,transform] hover:bg-white/[0.05] hover:ring-white/[0.12] active:scale-[0.98] sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="grid size-9 place-items-center rounded-2xl" style={{ backgroundColor: `${tone}1f`, color: tone }}>
          <Icon className="size-[18px]" strokeWidth={2.25} />
        </span>
        <ChevronRight className="size-4 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-400" />
      </div>
      <p className="mt-3 text-xs font-medium text-slate-400">{title}</p>
      <p className="mt-0.5 truncate text-base font-semibold tracking-tight text-white tabular-nums sm:text-lg">{value}</p>
      {/* En movil la tarjeta es estrecha: el detalle ocupa hasta 2 lineas en vez de cortarse */}
      <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500 lg:line-clamp-1">{detail}</p>
      {children && <div className="mt-auto pt-3">{children}</div>}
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

/** Importe escrito en un filtro ("12,50"), o null si esta vacio o no es un numero. */
function parseAmount(text: string): number | null {
  const value = Number(text.replace(',', '.').trim())
  return text.trim() === '' || !Number.isFinite(value) ? null : value
}

/** Campo de importe de los filtros, con el € al final. */
function AmountInput({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <input
        className={`${inputClass} pr-8 tabular-nums`}
        inputMode="decimal"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-slate-500">€</span>
    </div>
  )
}

/**
 * Opciones del filtro de categoria: todas, sin categoria y las de gastos e ingresos (solo las del tipo elegido en las
 * pestañas, si es gasto o ingreso), cada una con su icono y color.
 */
function categoryFilterOptions(categories: Category[], type: TypeFilter) {
  const shown = categories
    .filter((c) => type !== 'EXPENSE' && type !== 'INCOME' ? true : c.type === type)
    .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name, 'es') : a.type === 'EXPENSE' ? -1 : 1))
  return [
    { value: '', label: 'Todas' },
    { value: 'none', label: 'Sin categoría', icon: <span className="size-2 rounded-full bg-slate-500" /> },
    ...shown.map((c) => {
      const color = categoryColor(c)
      return {
        value: String(c.id),
        label: c.name,
        hint: type === 'ALL' || type === 'TRANSFER' ? (c.type === 'EXPENSE' ? 'Gasto' : 'Ingreso') : undefined,
        icon: (
          <span className="inline-flex" style={{ color }}>
            <CategoryIcon name={c.name} className="size-4" strokeWidth={2} />
          </span>
        ),
      }
    }),
  ]
}
