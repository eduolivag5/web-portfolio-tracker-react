import { ArrowDown, ArrowUp, Bitcoin, List, Plus, RefreshCw, Trash2, TriangleAlert } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { cryptoApi } from '../api/endpoints'
import type { CryptoAsset, CryptoHolding } from '../api/types'
import { AllocationBar } from '../components/charts'
import { OperationModal } from '../components/crypto/OperationModal'
import { CryptoLogo } from '../components/CryptoLogo'
import { SwipeableRow } from '../components/SwipeableRow'
import { BigNumber, Button, EmptyState, ErrorMessage, IconButton, Kpi, KpiStrip, LoadingRows, PageHeader, Section, Segmented, Skeleton } from '../components/ui'
import { useCoinColors } from '../hooks/useCoinColors'
import { useCryptoPage } from '../hooks/useCryptoPage'
import { closedOperation, fiatOptions, operationsLabel, plClass, readFiat, targetFromAsset, totalPl, type Fiat, type OperationState } from '../lib/crypto'
import { formatMoney, formatPrice, formatQuantity, formatSignedMoney, formatSignedPercent } from '../lib/format'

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
      <LoadingRows rows={5} avatar="size-10" />
    </div>
  )
}

export default function Crypto() {
  // Divisa de los importes del resumen; los precios van siempre en USD (CoinMarketCap solo da USD)
  const [currency, setCurrency] = useState<Fiat>(() => readFiat('crypto.currency'))
  const page = useCryptoPage(currency)

  function changeCurrency(value: Fiat) {
    localStorage.setItem('crypto.currency', value)
    setCurrency(value)
  }

  const [refreshing, setRefreshing] = useState(false)
  /** Panel de nueva operacion: primero se elige la moneda y luego se rellena. */
  const [operation, setOperation] = useState<OperationState>(closedOperation)
  const navigate = useNavigate()
  const [actionError, setActionError] = useState<unknown>()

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
  const costBasis = open.reduce((sum, h) => sum + h.costBasis, 0)
  const unrealized = open.reduce((sum, h) => sum + (h.unrealizedProfitLoss ?? 0), 0)
  const realized = holdings.reduce((sum, h) => sum + h.realizedProfitLoss, 0)
  const total = unrealized + realized
  const totalPct = invested > 0 ? (total / invested) * 100 : null
  const unrealizedPct = costBasis > 0 ? (unrealized / costBasis) * 100 : null
  // Valor ganado o perdido en 24 h: v - v / (1 + p)
  const dayChange = open.reduce((sum, h) => {
    const p = change24h.get(h.assetId)
    return p == null || h.currentValue == null ? sum : sum + h.currentValue - h.currentValue / (1 + p / 100)
  }, 0)
  const hasDayChange = open.some((h) => change24h.get(h.assetId) != null)
  const dayPct = hasDayChange && value - dayChange > 0 ? (dayChange / (value - dayChange)) * 100 : null

  const hasActivity = (data?.transactions.length ?? 0) > 0

  const tableProps = {
    assetsById,
    change24h,
    operationsByAsset,
    onOperate: (asset: CryptoAsset) => setOperation({ picking: false, operating: { target: targetFromAsset(asset) } }),
    // Las operaciones de una moneda se ven en su pagina, ya filtradas
    onShowOperations: (assetId: number) => navigate(`/cripto/operaciones?moneda=${assetId}`),
    onDelete: deleteAsset,
  }

  return (
    <>
      <PageHeader
        eyebrow="Inversiones"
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
            <p className="mt-2 text-4xl font-semibold tracking-tighter text-white tabular-nums sm:text-5xl">{formatMoney(value, currency)}</p>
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
              footer={
                <span className={`text-xs font-semibold ${plClass(totalPct)}`}>
                  {totalPct != null ? formatSignedPercent(totalPct) : '—'}
                </span>
              }
            />
            <Kpi
              label="No realizado"
              value={formatSignedMoney(unrealized, currency)}
              footer={
                <span className={`text-xs font-semibold ${plClass(unrealizedPct)}`}>
                  {unrealizedPct != null ? formatSignedPercent(unrealizedPct) : '—'}
                </span>
              }
            />
            <Kpi
              label="Realizado"
              value={formatSignedMoney(realized, currency)}
            />
            <Kpi
              label="Últimas 24 h"
              value={hasDayChange ? formatSignedMoney(dayChange, currency) : '—'}
              footer={<span className={`text-xs font-semibold ${plClass(dayPct)}`}>{dayPct != null ? formatSignedPercent(dayPct) : '—'}</span>}
            />
          </KpiStrip>

          <div className="space-y-10">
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
              <TotalsRow label="Total" value={value} pl={total} currency={currency} />
            </Section>

          </div>
        </div>
      )}

      <OperationModal state={operation} data={data} onChange={setOperation} onSaved={page.reload} />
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

function TotalsRow({ label, value, pl, currency }: { label: string; value: number; pl: number; currency: string }) {
  return (
    <div className="-mx-3 mt-4 flex items-center justify-between gap-4 rounded-2xl bg-white/[0.03] px-3 py-3 ring-1 ring-white/[0.06]">
      <span className="text-sm font-semibold text-white">{label}</span>
      <div className="flex items-baseline gap-5 text-right tabular-nums">
        <span className="text-sm font-semibold text-white">{formatMoney(value, currency)}</span>
        <span className={`text-sm font-semibold ${plClass(pl)}`}>{formatSignedMoney(pl, currency)}</span>
      </div>
    </div>
  )
}

type SortKey = 'name' | 'price' | 'averageCost' | 'value' | 'profit'
type Sort = { key: SortKey; dir: 'asc' | 'desc' }

/** Valor por el que se ordena cada columna (null: sin dato, siempre al final). */
const sortValue: Record<SortKey, (h: CryptoHolding) => string | number | null> = {
  name: (h) => h.name,
  price: (h) => h.currentPrice,
  averageCost: (h) => h.averageBuyPrice,
  value: (h) => (h.quantity > 0 ? h.currentValue : null),
  profit: (h) => totalPl(h),
}

function sortHoldings(holdings: CryptoHolding[], { key, dir }: Sort): CryptoHolding[] {
  const sign = dir === 'asc' ? 1 : -1
  return [...holdings].sort((a, b) => {
    const va = sortValue[key](a)
    const vb = sortValue[key](b)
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
  defaultSort = { key: 'value', dir: 'desc' },
  assetsById,
  change24h,
  operationsByAsset,
  onOperate,
  onShowOperations,
  onDelete,
}: {
  holdings: CryptoHolding[]
  defaultSort?: Sort
  assetsById: Map<number, CryptoAsset>
  change24h: Map<number, number | null>
  operationsByAsset: Map<number, number>
  onOperate: (asset: CryptoAsset) => void
  onShowOperations: (assetId: number) => void
  onDelete: (asset: CryptoAsset, operations: number) => void
}) {
  const [sort, setSort] = useState<Sort>(defaultSort)
  if (unsorted.length === 0) return <p className="py-4 text-sm text-slate-500">Ninguna.</p>
  const holdings = sortHoldings(unsorted, sort)
  const sortProps = { sort, onSort: setSort }
  // En tactil no hay columna de botones: las acciones salen deslizando la fila
  const columns =
    'grid-cols-[2.5rem_minmax(0,1fr)_auto_4.5rem] lg:grid-cols-[2.5rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)_4.5rem] pointer-coarse:grid-cols-[2.5rem_minmax(0,1fr)_auto] lg:pointer-coarse:grid-cols-[2.5rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)]'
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
        <SortHeader label="Coste medio" sortKey="averageCost" {...sortProps} />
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
          return (
            <li key={h.assetId} className="-mx-3">
              {/* Movil: deslizar a la izquierda para operar o borrar la moneda (y tocar para ver sus operaciones) */}
              <SwipeableRow
                onTap={() => onShowOperations(h.assetId)}
                actions={
                  asset
                    ? [
                        { key: 'operate', label: 'Operar', icon: Plus, className: 'bg-gain text-white', onClick: () => onOperate(asset) },
                        { key: 'delete', label: 'Borrar', icon: Trash2, className: 'bg-loss text-white', onClick: () => onDelete(asset, operations) },
                      ]
                    : []
                }
              >
            <div className={`group grid items-center gap-x-4 rounded-2xl px-3 py-3.5 transition-colors hover:bg-white/[0.025] ${columns}`}>
              <CryptoLogo symbol={h.symbol} cmcId={asset?.externalId} colorId={h.assetId} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-100">
                  {h.name} <span className="font-medium text-slate-500">{h.symbol}</span>
                </p>
                <button
                  type="button"
                  onClick={() => onShowOperations(h.assetId)}
                  className="truncate text-xs text-slate-500 tabular-nums transition-colors hover:text-primary-300"
                  title="Ver sus operaciones"
                >
                  {isOpen ? `${formatQuantity(h.quantity)} ${h.symbol}` : 'Sin saldo'}
                </button>
              </div>
              <div className="hidden text-right lg:block">
                <p className="text-sm text-slate-200 tabular-nums">{formatPrice(h.currentPrice, h.priceCurrency)}</p>
                <p className={`text-xs font-medium tabular-nums ${plClass(p)}`}>{p != null ? formatSignedPercent(p) : '—'}</p>
              </div>
              <p className="hidden text-right text-sm text-slate-400 tabular-nums lg:block">{formatPrice(h.averageBuyPrice, h.priceCurrency)}</p>
              <p className="hidden text-right text-sm font-semibold text-white tabular-nums lg:block">
                {!isOpen ? '—' : h.currentValue != null ? formatMoney(h.currentValue, h.currency) : 'Sin precio'}
              </p>
              <div className="text-right">
                {/* En movil, el valor va encima del beneficio */}
                <p className="text-sm font-semibold text-white tabular-nums lg:hidden">
                  {isOpen && h.currentValue != null ? formatMoney(h.currentValue, h.currency) : ''}
                </p>
                <p className={`text-sm font-semibold tabular-nums ${plClass(pl)}`}>{h.totalProfitLoss == null && isOpen ? '—' : formatSignedMoney(pl, h.currency)}</p>
                {plPct != null && <p className={`text-xs font-medium tabular-nums ${plClass(plPct)}`}>{formatSignedPercent(plPct)}</p>}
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
