import { ArrowDown, ArrowLeft, ArrowUp, Bitcoin, List, Plus, RefreshCw, Target, Trash2, TriangleAlert } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { cryptoApi } from '../api/endpoints'
import type { CryptoAsset, CryptoHolding } from '../api/types'
import { AllocationBar, CryptoEvolutionChart } from '../components/charts'
import { OperationModal } from '../components/crypto/OperationModal'
import { TargetPriceModal } from '../components/crypto/TargetPriceModal'
import { CryptoLogo } from '../components/CryptoLogo'
import { Flash } from '../components/Flash'
import { SwipeableRow } from '../components/SwipeableRow'
import { BigNumber, Button, EmptyState, ErrorMessage, IconButton, Kpi, KpiStrip, LoadingRows, PageHeader, Section, Segmented, Skeleton } from '../components/ui'
import { useCoinColors } from '../hooks/useCoinColors'
import { useApi } from '../hooks/useApi'
import { useCryptoPage } from '../hooks/useCryptoPage'
import { closedOperation, convertPrice, fiatOptions, operationsLabel, plClass, readFiat, targetFromAsset, targetProgress, totalPl, type Fiat, type OperationState } from '../lib/crypto'
import { formatMoney, formatMultiplier, formatPrice, formatQuantity, formatSignedMoney, formatSignedPercent } from '../lib/format'

/** Hueco de carga con la forma de la pagina: valor de la cartera, indicadores y posiciones. */
function CryptoSkeleton() {
  return (
    <div aria-busy>
      <div className="mb-8">
        <Skeleton className="h-3 w-36" />
        <BigNumber value={undefined} />
        <Skeleton className="mt-3 h-4 w-80 max-w-full" />
      </div>
      <KpiStrip className="mb-10">
        <Kpi label="Realizado" value={undefined} footer />
        <Kpi label="Beneficio total" value={undefined} footer />
        <Kpi label="No realizado" value={undefined} footer />
        <Kpi label="Últimas 24 h" value={undefined} footer />
      </KpiStrip>
      <LoadingRows rows={5} avatar="size-7" />
    </div>
  )
}

/** Cada cuanto se ponen al dia los precios con esta pagina abierta y visible. */
const LIVE_PRICES_MS = 2 * 60_000

export default function Crypto() {
  // Divisa de los importes y de los precios (CoinMarketCap da USD: se pasan a EUR si hace falta)
  const [currency, setCurrency] = useState<Fiat>(() => readFiat('crypto.currency'))
  const page = useCryptoPage(currency)
  const queryClient = useQueryClient()

  // Precios en vivo: cada 2 min se vuelven a pedir (sin vaciar la pagina); con la pestaña oculta, no
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void queryClient.invalidateQueries({ queryKey: ['crypto', 'page', currency] })
    }, LIVE_PRICES_MS)
    return () => clearInterval(timer)
  }, [queryClient, currency])
  // Evolucion de la cartera (valor de cada dia del ultimo año frente a lo aportado)
  const evolution = useApi(['crypto', 'evolution', currency], () => cryptoApi.evolution(currency))

  function changeCurrency(value: Fiat) {
    localStorage.setItem('crypto.currency', value)
    setCurrency(value)
  }

  const [refreshing, setRefreshing] = useState(false)
  /** Panel de nueva operacion: primero se elige la moneda y luego se rellena. */
  const [operation, setOperation] = useState<OperationState>(closedOperation)
  const navigate = useNavigate()
  const [actionError, setActionError] = useState<unknown>()
  /** Moneda cuyo precio objetivo de venta se esta editando. */
  const [targetFor, setTargetFor] = useState<CryptoAsset | null>(null)

  async function forceRefresh() {
    setRefreshing(true)
    setActionError(undefined)
    try {
      await cryptoApi.refreshPrices(true)
    } catch (err) {
      setActionError(err)
    }
    setRefreshing(false)
    page.reload()
  }

  async function deleteAsset(asset: CryptoAsset, operations: number) {
    const detail = operations > 0 ? ` y sus ${operationsLabel(operations)}` : ''
    if (!confirm(`¿Eliminar ${asset.name} (${asset.symbol})${detail}?`)) return
    try {
      await cryptoApi.removeAsset(asset.id)
      page.reload()
    } catch (err) {
      setActionError(err)
    }
  }

  const data = page.data
  const assetsById = new Map((data?.assets ?? []).map((a) => [a.id, a]))
  // Color de cada moneda: el principal de su logo
  const coinColor = useCoinColors((data?.assets ?? []).map((a) => ({ id: a.id, cmcId: a.externalId })))
  const change24h = new Map((data?.refresh?.quotes ?? []).map((q) => [q.assetId, q.percentChange24h]))
  const operationsByAsset = new Map<number, number>()
  for (const t of data?.transactions ?? []) operationsByAsset.set(t.assetId, (operationsByAsset.get(t.assetId) ?? 0) + 1)

  // Solo las monedas con operaciones; las abiertas por valor y las cerradas por beneficio
  const holdings = (data?.holdings ?? []).filter((h) => (operationsByAsset.get(h.assetId) ?? 0) > 0 || h.quantity > 0)
  const open = holdings.filter((h) => h.quantity > 0).sort((a, b) => (b.currentValue ?? 0) - (a.currentValue ?? 0))

  const value = open.reduce((sum, h) => sum + (h.currentValue ?? 0), 0)
  const invested = holdings.reduce((sum, h) => sum + h.totalInvested, 0)
  const unrealized = open.reduce((sum, h) => sum + (h.unrealizedProfitLoss ?? 0), 0)
  const realized = holdings.reduce((sum, h) => sum + h.realizedProfitLoss, 0)
  const total = unrealized + realized
  const totalPct = invested > 0 ? (total / invested) * 100 : null
  // Mejor y peor moneda: por rentabilidad (beneficio total sobre lo invertido en ella), entre las que siguen en cartera
  const ranked = open
    .filter((h) => h.totalInvested > 0)
    .map((h) => ({ h, pl: totalPl(h), pct: (totalPl(h) / h.totalInvested) * 100 }))
    .sort((a, b) => b.pct - a.pct)
  const best = ranked[0]
  const worst = ranked.length > 1 ? ranked[ranked.length - 1] : undefined
  // Valor ganado o perdido en 24 h: v - v / (1 + p)
  const dayChange = open.reduce((sum, h) => {
    const p = change24h.get(h.assetId)
    return p == null || h.currentValue == null ? sum : sum + h.currentValue - h.currentValue / (1 + p / 100)
  }, 0)
  const hasDayChange = open.some((h) => change24h.get(h.assetId) != null)
  const dayPct = hasDayChange && value - dayChange > 0 ? (dayChange / (value - dayChange)) * 100 : null

  // Lo que valdria la cartera vendiendo el 100% de cada moneda a su precio objetivo (las que no tienen, a su valor actual)
  const usdRate = data?.usdRate?.rate ?? null
  let atTargets = 0
  let withTarget = 0
  for (const h of open) {
    const price = priceIn(h, currency, usdRate)
    const target = price.currency === currency ? targetProgress(assetsById.get(h.assetId), price, usdRate) : null
    if (target) {
      atTargets += h.quantity * target.target
      withTarget++
    } else {
      atTargets += h.currentValue ?? 0
    }
  }
  const targetsTotal = withTarget > 0 ? { value: atTargets, multiplier: value > 0 ? atTargets / value : null } : null

  const hasActivity = (data?.transactions.length ?? 0) > 0

  const tableProps = {
    currency,
    usdRate: data?.usdRate?.rate ?? null,
    assetsById,
    change24h,
    operationsByAsset,
    onOperate: (asset: CryptoAsset) => setOperation({ picking: false, operating: { target: targetFromAsset(asset) } }),
    // Las operaciones de una moneda se ven en su pagina, ya filtradas
    onShowOperations: (assetId: number) => navigate(`/cripto/operaciones?moneda=${assetId}`),
    onDelete: deleteAsset,
    onTarget: setTargetFor,
  }

  return (
    <>
      <Link to="/inversiones" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary-300 hover:text-primary-200">
        <ArrowLeft className="size-3.5" />
        Inversiones
      </Link>
      <PageHeader
        title="Cripto"
        fab={hasActivity ? { label: 'Nueva operación', onClick: () => setOperation({ picking: true, operating: null }) } : undefined}
        actions={
          <>
            {hasActivity && <Segmented<Fiat> value={currency} onChange={changeCurrency} options={fiatOptions} />}
            {hasActivity && (
              <Link
                to="/cripto/operaciones"
                className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-slate-200 ring-1 ring-white/10 transition-colors hover:bg-white/[0.05] hover:text-white"
              >
                <List className="size-4" />
                Operaciones
              </Link>
            )}
            {(data?.assets.length ?? 0) > 0 && (
              <Button variant="secondary" icon={RefreshCw} onClick={forceRefresh} disabled={refreshing} className={refreshing ? '[&_svg]:animate-spin' : ''}>
                {refreshing ? 'Actualizando…' : 'Actualizar precios'}
              </Button>
            )}
            <Button icon={Plus} onClick={() => setOperation({ picking: true, operating: null })}>
              Nueva operación
            </Button>
          </>
        }
      />

      {page.loading && !data ? (
        <CryptoSkeleton />
      ) : page.error ? (
        <ErrorMessage error={page.error} />
      ) : !data || !hasActivity ? (
        <EmptyState title="Aún no tienes operaciones" icon={Bitcoin}>
          <p>Registra tus compras y ventas: con ellas se calcula lo que tienes de cada moneda y cuánto ganas o pierdes.</p>
          <Button className="mt-5" icon={Plus} onClick={() => setOperation({ picking: true, operating: null })}>
            Nueva operación
          </Button>
        </EmptyState>
      ) : (
        <div className={`transition-opacity duration-200 ${data && page.loading ? 'opacity-50' : ''}`}>
          <div className="mb-8 animate-rise">
            <p className="text-xs font-semibold tracking-[0.16em] text-slate-500 uppercase">Valor de la cartera</p>
            <p className="mt-2 text-4xl font-semibold tracking-tighter text-white tabular-nums sm:text-5xl">
              <Flash value={value}>{formatMoney(value, currency)}</Flash>
            </p>
          </div>

          {data.priceError != null && (
            <Notice>
              No se pudieron actualizar los precios: {data.priceError instanceof Error ? data.priceError.message : String(data.priceError)}. Se muestran los
              últimos guardados.
            </Notice>
          )}
          {data.refresh && data.refresh.notLinked.length > 0 && (
            <Notice>
              {data.refresh.notLinked.join(', ')} no {data.refresh.notLinked.length === 1 ? 'está enlazada' : 'están enlazadas'} con CoinMarketCap: su precio no se
              actualiza solo.
            </Notice>
          )}
          {actionError != null && (
            <div className="mb-6">
              <ErrorMessage error={actionError} />
            </div>
          )}

          <KpiStrip className="mb-10">
            <Kpi
              label="Beneficio total"
              value={formatSignedMoney(total, currency)}
              flash={total}
              footer={
                <span className={`text-xs font-semibold ${plClass(totalPct)}`}>
                  {totalPct != null ? formatSignedPercent(totalPct) : '—'}
                </span>
              }
            />
            <Kpi
              label="Últimas 24 h"
              value={hasDayChange ? formatSignedMoney(dayChange, currency) : '—'}
              flash={hasDayChange ? dayChange : null}
              footer={<span className={`text-xs font-semibold ${plClass(dayPct)}`}>{dayPct != null ? formatSignedPercent(dayPct) : '—'}</span>}
            />
            <Kpi
              label="Mejor moneda"
              value={best ? best.h.symbol : '—'}
              icon={best && <CryptoLogo symbol={best.h.symbol} cmcId={assetsById.get(best.h.assetId)?.externalId} colorId={best.h.assetId} className="size-6" />}
              footer={
                best && (
                  <span className={`text-xs font-semibold tabular-nums ${plClass(best.pct)}`}>
                    {formatSignedPercent(best.pct)} · {formatSignedMoney(best.pl, best.h.currency)}
                  </span>
                )
              }
            />
            <Kpi
              label="Peor moneda"
              value={worst ? worst.h.symbol : '—'}
              icon={worst && <CryptoLogo symbol={worst.h.symbol} cmcId={assetsById.get(worst.h.assetId)?.externalId} colorId={worst.h.assetId} className="size-6" />}
              footer={
                worst && (
                  <span className={`text-xs font-semibold tabular-nums ${plClass(worst.pct)}`}>
                    {formatSignedPercent(worst.pct)} · {formatSignedMoney(worst.pl, worst.h.currency)}
                  </span>
                )
              }
            />
          </KpiStrip>

          <div className="space-y-10">
            {evolution.data && evolution.data.points.length > 1 ? (
              <Section title="Evolución">
                <CryptoEvolutionChart points={evolution.data.points} currency={evolution.data.currency} />
                {evolution.data.withoutHistory.length > 0 && (
                  <p className="mt-3 text-xs text-slate-500">
                    Sin histórico de precios para {evolution.data.withoutHistory.join(', ')}: se valora{evolution.data.withoutHistory.length === 1 ? '' : 'n'} al precio actual.
                  </p>
                )}
              </Section>
            ) : (
              evolution.loading && !evolution.error && (
                <Section title="Evolución">
                  <Skeleton className="h-[22rem] w-full rounded-2xl" />
                </Section>
              )
            )}
            {value > 0 && (
              <Section title="Reparto">
                <AllocationBar
                  noun="moneda"
                  items={open
                    .filter((h) => (h.currentValue ?? 0) > 0)
                    .map((h) => ({ key: String(h.assetId), name: `${h.name} (${h.symbol})`, value: h.currentValue ?? 0, color: coinColor(h.assetId) }))}
                />
              </Section>
            )}

            <Section title="Por moneda" subtitle={`${open.length} en cartera`}>
              <HoldingsTable holdings={open} {...tableProps} />
              <TotalsRow label="Total" value={value} pl={total} currency={currency} targets={targetsTotal} />
            </Section>

          </div>
        </div>
      )}

      <OperationModal state={operation} data={data} onChange={setOperation} onSaved={page.reload} />
      {targetFor && (
        <TargetPriceModal
          asset={targetFor}
          logo={<CryptoLogo symbol={targetFor.symbol} cmcId={targetFor.externalId} colorId={targetFor.id} className="size-9" />}
          onSave={(price, target) => cryptoApi.setTargetPrice(targetFor.id, price, target)}
          quantity={data?.holdings.find((h) => h.assetId === targetFor.id)?.quantity ?? 0}
          currency={currency}
          usdRate={data?.usdRate?.rate ?? null}
          onClose={() => setTargetFor(null)}
          onSaved={() => void queryClient.invalidateQueries({ queryKey: ['crypto', 'page'] })}
        />
      )}
    </>
  )
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="mb-6 flex gap-3 rounded-xl bg-amber-400/[0.07] px-4 py-3 text-sm text-amber-100/90 ring-1 ring-amber-400/20">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-300" />
      <p>{children}</p>
    </div>
  )
}

/** Columnas de la tabla de monedas (y de su fila de totales, para que cada total quede bajo su columna). En tactil no hay columna de botones: las acciones salen deslizando la fila. */
const columns =
  'grid-cols-[1.75rem_minmax(0,1fr)_auto_4.5rem] lg:grid-cols-[1.75rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)_4.5rem] pointer-coarse:grid-cols-[1.75rem_minmax(0,1fr)_auto] lg:pointer-coarse:grid-cols-[1.75rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)]'

/** Lo que valdria la cartera vendiendo cada moneda a su objetivo (las que no tienen, a su valor actual) y cuanto es eso sobre el valor actual. */
type TargetsTotal = { value: number; multiplier: number | null }

/**
 * Totales bajo la tabla: el valor bajo la columna Valor, el beneficio bajo la columna Beneficio y, bajo Objetivo, lo
 * que valdria todo vendido a los precios objetivo.
 */
function TotalsRow({ label, value, pl, currency, targets }: { label: string; value: number; pl: number; currency: string; targets: TargetsTotal | null }) {
  return (
    <div className={`-mx-3 mt-4 grid items-center gap-x-3 rounded-xl bg-white/[0.03] px-3 py-3 ring-1 ring-white/[0.06] ${columns}`}>
      <span />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-white">{label}</p>
        {/* En movil no hay columna de objetivo: va debajo de la etiqueta */}
        {targets && (
          <p className="truncate text-xs text-slate-400 tabular-nums lg:hidden">
            En objetivos <span className="font-semibold text-slate-200">{formatMoney(targets.value, currency)}</span>
            {targets.multiplier != null && targets.multiplier > 1 && <span className="text-primary-300"> · {formatMultiplier(targets.multiplier)}</span>}
          </p>
        )}
      </div>
      <span className="hidden lg:block" />
      <span className="hidden lg:block" />
      <div className="hidden text-right tabular-nums lg:block" title={targets ? 'Vendiendo el 100% de cada moneda a su precio objetivo' : undefined}>
        {targets && (
          <>
            <p className="text-sm font-semibold text-slate-200">
              <Flash value={targets.value}>{formatMoney(targets.value, currency)}</Flash>
            </p>
            {targets.multiplier != null && targets.multiplier > 1 && <p className="text-xs font-semibold text-primary-300">{formatMultiplier(targets.multiplier)}</p>}
          </>
        )}
      </div>
      <p className="hidden text-right text-sm font-semibold text-white tabular-nums lg:block">
        <Flash value={value}>{formatMoney(value, currency)}</Flash>
      </p>
      <div className="text-right tabular-nums">
        {/* En movil, el valor va encima del beneficio, como en las filas */}
        <p className="text-sm font-semibold text-white lg:hidden">
          <Flash value={value}>{formatMoney(value, currency)}</Flash>
        </p>
        <p className={`text-sm font-semibold ${plClass(pl)}`}>
          <Flash value={pl}>{formatSignedMoney(pl, currency)}</Flash>
        </p>
      </div>
      <span className="pointer-coarse:hidden" />
    </div>
  )
}

/**
 * Precio actual en la divisa de la pagina. Con cantidad, sale de su valor ya convertido (el mismo cambio que el
 * resto de importes); sin ella, con el ultimo tipo de cambio. Si no se puede convertir, se deja en su moneda.
 */
function priceIn(h: CryptoHolding, currency: Fiat, usdRate: number | null): { value: number | null; currency: string } {
  if (h.currentPrice == null || h.priceCurrency === currency) return { value: h.currentPrice, currency: h.priceCurrency }
  if (h.quantity > 0 && h.currentValue != null && h.currency === currency) return { value: h.currentValue / h.quantity, currency }
  const converted = convertPrice(h.currentPrice, h.priceCurrency, currency, usdRate)
  return converted == null ? { value: h.currentPrice, currency: h.priceCurrency } : { value: converted, currency }
}

/**
 * Precio medio en la divisa de la pagina: lo que costo lo que queda entre la cantidad (cada compra al cambio de su
 * dia, que es lo que de verdad se pago). Si no se puede, el de la API en su moneda.
 */
function averageIn(h: CryptoHolding, currency: Fiat, usdRate: number | null): { value: number | null; currency: string } {
  if (h.averageBuyPrice == null || h.priceCurrency === currency) return { value: h.averageBuyPrice, currency: h.priceCurrency }
  if (h.quantity > 0 && h.currency === currency) return { value: h.costBasis / h.quantity, currency }
  const converted = convertPrice(h.averageBuyPrice, h.priceCurrency, currency, usdRate)
  return converted == null ? { value: h.averageBuyPrice, currency: h.priceCurrency } : { value: converted, currency }
}

type SortKey = 'name' | 'price' | 'averageCost' | 'target' | 'value' | 'profit'
type Sort = { key: SortKey; dir: 'asc' | 'desc' }

/** Valor por el que se ordena cada columna (null: sin dato, siempre al final). El objetivo, por lo que falta (multiplicador). */
const sortValue: Record<SortKey, (h: CryptoHolding, multiplier: number | null) => string | number | null> = {
  name: (h) => h.name,
  price: (h) => h.currentPrice,
  averageCost: (h) => h.averageBuyPrice,
  target: (_, multiplier) => multiplier,
  value: (h) => (h.quantity > 0 ? h.currentValue : null),
  profit: (h) => totalPl(h),
}

function sortHoldings(holdings: CryptoHolding[], { key, dir }: Sort, multipliers: Map<number, number>): CryptoHolding[] {
  const sign = dir === 'asc' ? 1 : -1
  return [...holdings].sort((a, b) => {
    const va = sortValue[key](a, multipliers.get(a.assetId) ?? null)
    const vb = sortValue[key](b, multipliers.get(b.assetId) ?? null)
    if (va == null || vb == null) return va == null ? (vb == null ? 0 : 1) : -1
    const diff = typeof va === 'string' ? va.localeCompare(vb as string, 'es') : va - (vb as number)
    return diff * sign
  })
}

/** Cabecera de columna que ordena al pulsarla: la primera vez de mayor a menor (A-Z en textos) y luego alterna. */
function SortHeader({ label, sortKey, sort, onSort, align = 'right' }: { label: string; sortKey: SortKey; sort: Sort; onSort: (s: Sort) => void; align?: 'left' | 'right' }) {
  const active = sort.key === sortKey
  const Arrow = sort.dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <button
      type="button"
      onClick={() => onSort(active ? { key: sortKey, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key: sortKey, dir: sortKey === 'name' ? 'asc' : 'desc' })}
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
      className={`inline-flex items-center gap-1 uppercase transition-colors hover:text-slate-200 ${align === 'right' ? 'justify-self-end' : 'justify-self-start'} ${active ? 'text-slate-200' : ''}`}
    >
      {label}
      {active && <Arrow className="size-3" />}
    </button>
  )
}

function HoldingsTable({
  holdings: unsorted,
  currency,
  usdRate,
  defaultSort = { key: 'value', dir: 'desc' },
  assetsById,
  change24h,
  operationsByAsset,
  onOperate,
  onShowOperations,
  onDelete,
  onTarget,
}: {
  holdings: CryptoHolding[]
  /** Divisa elegida en la pagina: los precios tambien se muestran en ella. */
  currency: Fiat
  /** 1 USD = usdRate EUR (ultimo tipo de cambio). */
  usdRate: number | null
  defaultSort?: Sort
  assetsById: Map<number, CryptoAsset>
  change24h: Map<number, number | null>
  operationsByAsset: Map<number, number>
  onOperate: (asset: CryptoAsset) => void
  onShowOperations: (assetId: number) => void
  onDelete: (asset: CryptoAsset, operations: number) => void
  /** Abre el precio objetivo de venta de la moneda. */
  onTarget: (asset: CryptoAsset) => void
}) {
  const [sort, setSort] = useState<Sort>(defaultSort)
  if (unsorted.length === 0) return <p className="py-4 text-sm text-slate-500">Ninguna.</p>
  // Objetivo de cada moneda en la divisa de la pagina y cuanto falta para llegar
  const targets = new Map(unsorted.map((h) => [h.assetId, targetProgress(assetsById.get(h.assetId), priceIn(h, currency, usdRate), usdRate)]))
  const multipliers = new Map([...targets].flatMap(([id, t]) => (t ? [[id, t.multiplier] as const] : [])))
  const holdings = sortHoldings(unsorted, sort, multipliers)
  const sortProps = { sort, onSort: setSort }
  // En tactil no hay columna de botones: las acciones salen deslizando la fila
  return (
    <div>
      {/* Movil: solo hay dos columnas visibles (moneda y valor con el beneficio debajo) */}
      <div className="flex items-center justify-between gap-4 pb-2 text-[11px] font-semibold tracking-[0.12em] text-slate-500 lg:hidden">
        <SortHeader label="Moneda" sortKey="name" align="left" {...sortProps} />
        <span className="flex items-center gap-3">
          <SortHeader label="Valor" sortKey="value" {...sortProps} />
          <SortHeader label="Beneficio" sortKey="profit" {...sortProps} />
        </span>
      </div>
      <div className={`-mx-3 hidden gap-x-4 px-3 pb-2 text-[11px] font-semibold tracking-[0.12em] text-slate-500 lg:grid ${columns}`}>
        <span />
        <SortHeader label="Moneda" sortKey="name" align="left" {...sortProps} />
        <SortHeader label="Precio · 24 h" sortKey="price" {...sortProps} />
        <SortHeader label="Precio medio" sortKey="averageCost" {...sortProps} />
        <SortHeader label="Objetivo" sortKey="target" {...sortProps} />
        <SortHeader label="Valor" sortKey="value" {...sortProps} />
        <SortHeader label="Beneficio" sortKey="profit" {...sortProps} />
        <span className="pointer-coarse:hidden" />
      </div>
      <ul className="border-t border-white/[0.05]">
        {holdings.map((h) => {
          const asset = assetsById.get(h.assetId)
          const p = change24h.get(h.assetId)
          const operations = operationsByAsset.get(h.assetId) ?? 0
          const pl = totalPl(h)
          const plPct = h.totalInvested > 0 ? (pl / h.totalInvested) * 100 : null
          const isOpen = h.quantity > 0
          const price = priceIn(h, currency, usdRate)
          const average = averageIn(h, currency, usdRate)
          const target = targets.get(h.assetId) ?? null
          return (
            <li key={h.assetId} className="-mx-3">
              {/* Movil: deslizar a la izquierda para operar o borrar la moneda (y tocar para ver sus operaciones) */}
              <SwipeableRow
                onTap={() => onShowOperations(h.assetId)}
                actions={
                  asset
                    ? [
                        { key: 'operate', label: 'Operar', icon: Plus, className: 'bg-gain text-white', onClick: () => onOperate(asset) },
                        { key: 'target', label: 'Objetivo', icon: Target, className: 'bg-sky-600 text-white', onClick: () => onTarget(asset) },
                        { key: 'delete', label: 'Borrar', icon: Trash2, className: 'bg-loss text-white', onClick: () => onDelete(asset, operations) },
                      ]
                    : []
                }
              >
            <div className={`group grid items-center gap-x-3 rounded-xl px-3 py-2 transition-colors hover:bg-white/[0.025] ${columns}`}>
              <CryptoLogo symbol={h.symbol} cmcId={asset?.externalId} colorId={h.assetId} className="size-7" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-100">{h.name}</p>
                <p className="truncate text-xs font-medium text-slate-500">
                  {h.symbol}
                  {/* En movil no hay columna de objetivo: lo que falta va junto al simbolo */}
                  {target && <span className="lg:hidden"> · {target.multiplier <= 1 ? <span className="text-gain">objetivo alcanzado</span> : <span className="text-primary-300 tabular-nums">{formatMultiplier(target.multiplier)} al objetivo</span>}</span>}
                </p>
              </div>
              <div className="hidden text-right lg:block">
                <p className="text-sm text-slate-200 tabular-nums">
                  <Flash value={price.value} precision={8}>{formatPrice(price.value, price.currency)}</Flash>
                </p>
                <p className={`text-xs font-medium tabular-nums ${plClass(p)}`}>
                  <Flash value={p}>{p != null ? formatSignedPercent(p) : '—'}</Flash>
                </p>
              </div>
              <p className="hidden text-right text-sm text-slate-400 tabular-nums lg:block">{formatPrice(average.value, average.currency)}</p>
              {/* Precio objetivo de venta y cuanto tiene que multiplicarse el precio actual para llegar */}
              <div className="hidden text-right lg:block">
                {asset && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onTarget(asset)
                    }}
                    title={target ? 'Cambiar el objetivo de venta' : 'Poner un objetivo de venta'}
                    className="-mx-1 rounded-md px-1 text-right transition-colors hover:bg-white/[0.04]"
                  >
                    {target ? (
                      <>
                        <span className="block text-sm text-slate-200 tabular-nums">{formatPrice(target.target, price.currency)}</span>
                        {target.multiplier <= 1 ? (
                          <span className="block text-xs font-semibold text-gain">Alcanzado</span>
                        ) : (
                          <span className="block text-xs font-semibold text-primary-300 tabular-nums">
                            {formatMultiplier(target.multiplier)}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-xs font-medium text-slate-600 hover:text-slate-300">+ Poner</span>
                    )}
                  </button>
                )}
              </div>
              {/* Valor y, debajo, cuanto se tiene de la moneda */}
              <div className="hidden text-right lg:block">
                <p className="text-sm font-semibold text-white tabular-nums">
                  <Flash value={isOpen ? h.currentValue : null}>{!isOpen ? '—' : h.currentValue != null ? formatMoney(h.currentValue, h.currency) : 'Sin precio'}</Flash>
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onShowOperations(h.assetId)
                  }}
                  className="text-xs text-slate-500 tabular-nums transition-colors hover:text-primary-300"
                  title="Ver sus operaciones"
                >
                  {isOpen ? `${formatQuantity(h.quantity)} ${h.symbol}` : 'Sin saldo'}
                </button>
              </div>
              <div className="text-right">
                {/* En movil, el valor va encima del beneficio */}
                <p className="text-sm font-semibold text-white tabular-nums lg:hidden">
                  <Flash value={isOpen ? h.currentValue : null}>{isOpen && h.currentValue != null ? formatMoney(h.currentValue, h.currency) : ''}</Flash>
                </p>
                <p className="text-xs text-slate-500 tabular-nums lg:hidden">{isOpen ? `${formatQuantity(h.quantity)} ${h.symbol}` : 'Sin saldo'}</p>
                <p className={`text-sm font-semibold tabular-nums ${plClass(pl)}`}>
                  <Flash value={pl}>{h.totalProfitLoss == null && isOpen ? '—' : formatSignedMoney(pl, h.currency)}</Flash>
                </p>
                {plPct != null && (
                  <p className={`text-xs font-medium tabular-nums ${plClass(plPct)}`}>
                    <Flash value={plPct}>{formatSignedPercent(plPct)}</Flash>
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:hidden">
                {asset && <IconButton icon={Plus} label="Nueva operación" onClick={() => onOperate(asset)} />}
                {asset && <IconButton icon={Trash2} label="Borrar moneda" tone="danger" onClick={() => onDelete(asset, operations)} />}
              </div>
            </div>
              </SwipeableRow>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
