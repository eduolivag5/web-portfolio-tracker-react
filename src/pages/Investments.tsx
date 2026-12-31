import { useQueryClient } from '@tanstack/react-query'
import { Bitcoin, ChevronRight, LineChart, List, Plus, RefreshCw, Target, Trash2, TriangleAlert } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { cryptoApi, investmentsApi } from '../api/endpoints'
import type { InvestmentAsset, InvestmentHolding, RecurringInvestment } from '../api/types'
import { AllocationBar, CryptoEvolutionChart } from '../components/charts'
import { OperationModal } from '../components/crypto/OperationModal'
import { TargetPriceModal } from '../components/crypto/TargetPriceModal'
import { CryptoLogo } from '../components/CryptoLogo'
import { Flash } from '../components/Flash'
import { AssetLogo } from '../components/investments/AssetLogo'
import { InvestmentOperationModal } from '../components/investments/InvestmentOperationModal'
import { RecurringInvestmentList } from '../components/investments/RecurringInvestmentList'
import { RecurringInvestmentModal } from '../components/investments/RecurringInvestmentModal'
import { SwipeableRow } from '../components/SwipeableRow'
import { BigNumber, Button, EmptyState, ErrorMessage, IconButton, Kpi, KpiStrip, LoadingRows, PageHeader, Section, Segmented, Skeleton } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { useCryptoPage } from '../hooks/useCryptoPage'
import { useInvestmentsPage } from '../hooks/useInvestmentsPage'
import { closedOperation, convertPrice, fiatOptions, plClass, readFiat, totalPl, type Fiat, type OperationState } from '../lib/crypto'
import { formatMoney, formatMultiplier, formatPrice, formatQuantity, formatSignedMoney, formatSignedPercent } from '../lib/format'
import {
  closedInvestmentOperation,
  investmentAverageIn,
  investmentPl,
  investmentPriceIn,
  investmentTarget,
  investmentTypeColor,
  investmentTypeLabels,
  investmentTypePlural,
  type InvestmentOperationState,
} from '../lib/investments'

/** Cada cuanto se ponen al dia los precios con esta pagina abierta y visible. */
const LIVE_PRICES_MS = 2 * 60_000

/** Columnas de la tabla (y de su fila de totales). En tactil no hay columna de botones: las acciones salen deslizando la fila. */
const columns =
  'grid-cols-[1.75rem_minmax(0,1fr)_auto_4.5rem] lg:grid-cols-[1.75rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)_4.5rem] pointer-coarse:grid-cols-[1.75rem_minmax(0,1fr)_auto] lg:pointer-coarse:grid-cols-[1.75rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)]'

/** Hueco de carga con la forma de la pagina. */
function InvestmentsSkeleton() {
  return (
    <div aria-busy>
      <div className="mb-8">
        <Skeleton className="h-3 w-36" />
        <BigNumber value={undefined} />
      </div>
      <KpiStrip className="mb-10">
        <Kpi label="Beneficio total" value={undefined} footer />
        <Kpi label="Últimas 24 h" value={undefined} footer />
        <Kpi label="Mejor inversión" value={undefined} footer />
        <Kpi label="Peor inversión" value={undefined} footer />
      </KpiStrip>
      <Skeleton className="mb-10 h-[22rem] w-full rounded-2xl" />
      <LoadingRows rows={4} avatar="size-7" />
    </div>
  )
}

/** Lo que gana o pierde una posicion en el dia: v - v / (1 + p). */
function dayChangeOf(value: number | null, percent: number | null | undefined): number | null {
  return value == null || percent == null ? null : value - value / (1 + percent / 100)
}

/**
 * Inversiones: cripto (resumida en una fila que lleva a su pagina), acciones, ETF y fondos. Valor, beneficio,
 * evolucion de todo, reparto por tipo, objetivos de venta y compras o ventas recurrentes.
 */
export default function Investments() {
  // La misma divisa que la pagina de cripto
  const [currency, setCurrency] = useState<Fiat>(() => readFiat('crypto.currency'))
  const crypto = useCryptoPage(currency)
  const page = useInvestmentsPage(currency)
  const evolution = useApi(['investments', 'evolution', currency], () => investmentsApi.evolution(currency))
  const recurring = useApi(['investments', 'recurring'], () => investmentsApi.recurring())
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  // Precios en vivo: cada 2 min se vuelven a pedir (sin vaciar la pagina); con la pestaña oculta, no
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      void queryClient.invalidateQueries({ queryKey: ['investments', 'page', currency] })
      void queryClient.invalidateQueries({ queryKey: ['crypto', 'page', currency] })
    }, LIVE_PRICES_MS)
    return () => clearInterval(timer)
  }, [queryClient, currency])

  function changeCurrency(value: Fiat) {
    localStorage.setItem('crypto.currency', value)
    setCurrency(value)
  }

  const [refreshing, setRefreshing] = useState(false)
  const [actionError, setActionError] = useState<unknown>()
  const [operation, setOperation] = useState<InvestmentOperationState>(closedInvestmentOperation)
  const [cryptoOperation, setCryptoOperation] = useState<OperationState>(closedOperation)
  const [targetFor, setTargetFor] = useState<InvestmentAsset | null>(null)
  const [editingRecurring, setEditingRecurring] = useState<RecurringInvestment | 'new' | null>(null)

  async function forceRefresh() {
    setRefreshing(true)
    setActionError(undefined)
    try {
      await Promise.all([investmentsApi.refreshPrices(true), cryptoApi.refreshPrices(true)])
    } catch (err) {
      setActionError(err)
    }
    setRefreshing(false)
    page.reload()
  }

  async function deleteAsset(asset: InvestmentAsset) {
    if (!confirm(`¿Eliminar ${asset.name} (${asset.symbol}) y todas sus operaciones?`)) return
    try {
      await investmentsApi.removeAsset(asset.id)
      page.reload()
    } catch (err) {
      setActionError(err)
    }
  }

  const data = page.data
  const cryptoData = crypto.data
  const usdRate = cryptoData?.usdRate?.rate ?? null
  const assetsById = new Map((data?.assets ?? []).map((a) => [a.id, a]))

  // ---------- Cripto (resumida) ----------
  const cryptoOps = new Map<number, number>()
  for (const t of cryptoData?.transactions ?? []) cryptoOps.set(t.assetId, (cryptoOps.get(t.assetId) ?? 0) + 1)
  const cryptoHoldings = (cryptoData?.holdings ?? []).filter((h) => (cryptoOps.get(h.assetId) ?? 0) > 0 || h.quantity > 0)
  const cryptoOpen = cryptoHoldings.filter((h) => h.quantity > 0)
  const cryptoChange = new Map((cryptoData?.refresh?.quotes ?? []).map((q) => [q.assetId, q.percentChange24h]))
  const cryptoValue = cryptoOpen.reduce((sum, h) => sum + (h.currentValue ?? 0), 0)
  const cryptoInvested = cryptoHoldings.reduce((sum, h) => sum + h.totalInvested, 0)
  const cryptoTotal = cryptoHoldings.reduce((sum, h) => sum + totalPl(h), 0)
  const cryptoDay = cryptoOpen.reduce((sum, h) => sum + (dayChangeOf(h.currentValue, cryptoChange.get(h.assetId)) ?? 0), 0)
  const cryptoHasDay = cryptoOpen.some((h) => cryptoChange.get(h.assetId) != null)
  const cryptoAssets = new Map((cryptoData?.assets ?? []).map((a) => [a.id, a]))
  // Lo que valdrian las cripto vendidas a sus objetivos (las que no tienen, a su valor actual)
  let cryptoAtTargets = 0
  let cryptoWithTarget = 0
  for (const h of cryptoOpen) {
    const asset = cryptoAssets.get(h.assetId)
    const target = asset?.targetPrice != null && h.currentPrice ? convertPrice(asset.targetPrice, asset.targetPriceCurrency ?? h.priceCurrency, h.priceCurrency, usdRate) : null
    if (target != null && h.currentPrice) {
      cryptoAtTargets += (h.currentValue ?? 0) * (target / h.currentPrice)
      cryptoWithTarget++
    } else {
      cryptoAtTargets += h.currentValue ?? 0
    }
  }

  // ---------- Acciones, ETF y fondos ----------
  const ops = new Map<number, number>()
  for (const t of data?.transactions ?? []) ops.set(t.assetId, (ops.get(t.assetId) ?? 0) + 1)
  const holdings = (data?.holdings ?? []).filter((h) => (ops.get(h.assetId) ?? 0) > 0 || h.quantity > 0)
  const open = holdings.filter((h) => h.quantity > 0).sort((a, b) => (b.currentValue ?? 0) - (a.currentValue ?? 0))
  const invValue = open.reduce((sum, h) => sum + (h.currentValue ?? 0), 0)
  const invInvested = holdings.reduce((sum, h) => sum + h.totalInvested, 0)
  const invTotal = holdings.reduce((sum, h) => sum + investmentPl(h), 0)
  const invDay = open.reduce((sum, h) => sum + (dayChangeOf(h.currentValue, h.dayChangePercent) ?? 0), 0)
  const invHasDay = open.some((h) => h.dayChangePercent != null)
  let invAtTargets = 0
  let invWithTarget = 0
  for (const h of open) {
    const t = investmentTarget(assetsById.get(h.assetId), h, investmentPriceIn(h, currency, usdRate), usdRate)
    if (t) {
      invAtTargets += (h.currentValue ?? 0) * t.multiplier
      invWithTarget++
    } else {
      invAtTargets += h.currentValue ?? 0
    }
  }

  // ---------- Todo junto ----------
  const value = cryptoValue + invValue
  const total = cryptoTotal + invTotal
  const invested = cryptoInvested + invInvested
  const totalPct = invested > 0 ? (total / invested) * 100 : null
  const dayChange = cryptoDay + invDay
  const hasDayChange = cryptoHasDay || invHasDay
  const dayPct = hasDayChange && value - dayChange > 0 ? (dayChange / (value - dayChange)) * 100 : null
  const targets = cryptoWithTarget + invWithTarget > 0 ? { value: cryptoAtTargets + invAtTargets, multiplier: value > 0 ? (cryptoAtTargets + invAtTargets) / value : null } : null

  // Mejor y peor inversion por rentabilidad (beneficio sobre lo invertido en ella), entre las que siguen en cartera
  type Ranked = { key: string; symbol: string; logo: ReactNode; pct: number; pl: number }
  const ranked: Ranked[] = [
    ...cryptoOpen
      .filter((h) => h.totalInvested > 0)
      .map((h) => ({
        key: `c${h.assetId}`,
        symbol: h.symbol,
        logo: <CryptoLogo symbol={h.symbol} cmcId={cryptoAssets.get(h.assetId)?.externalId} colorId={h.assetId} className="size-6" />,
        pct: (totalPl(h) / h.totalInvested) * 100,
        pl: totalPl(h),
      })),
    ...open
      .filter((h) => h.totalInvested > 0)
      .map((h) => ({
        key: `i${h.assetId}`,
        symbol: h.symbol.split('.')[0],
        logo: <AssetLogo symbol={h.symbol} type={h.type} className="size-6" />,
        pct: (investmentPl(h) / h.totalInvested) * 100,
        pl: investmentPl(h),
      })),
  ].sort((a, b) => b.pct - a.pct)
  const best = ranked[0]
  const worst = ranked.length > 1 ? ranked[ranked.length - 1] : undefined

  // Reparto por tipo
  const byType = new Map<keyof typeof investmentTypePlural, number>()
  if (cryptoValue > 0) byType.set('CRYPTO', cryptoValue)
  for (const h of open) byType.set(h.type, (byType.get(h.type) ?? 0) + (h.currentValue ?? 0))

  const hasActivity = (cryptoData?.transactions.length ?? 0) > 0 || (data?.transactions.length ?? 0) > 0
  const loading = (page.loading && !data) || (crypto.loading && !cryptoData)
  const newOperation = () => setOperation({ picking: true, operating: null })

  return (
    <>
      <PageHeader
        title="Inversiones"
        fab={hasActivity ? { label: 'Nueva operación', onClick: newOperation } : undefined}
        actions={
          <>
            {hasActivity && <Segmented<Fiat> value={currency} onChange={changeCurrency} options={fiatOptions} />}
            {(data?.transactions.length ?? 0) > 0 && (
              <Link
                to="/inversiones/operaciones"
                className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-slate-200 ring-1 ring-white/10 transition-colors hover:bg-white/[0.05] hover:text-white"
              >
                <List className="size-4" />
                Operaciones
              </Link>
            )}
            {hasActivity && (
              <Button variant="secondary" icon={RefreshCw} onClick={forceRefresh} disabled={refreshing} className={refreshing ? '[&_svg]:animate-spin' : ''}>
                {refreshing ? 'Actualizando…' : 'Actualizar precios'}
              </Button>
            )}
            <Button icon={Plus} onClick={newOperation}>
              Nueva operación
            </Button>
          </>
        }
      />

      {loading ? (
        <InvestmentsSkeleton />
      ) : page.error && crypto.error ? (
        <ErrorMessage error={page.error} />
      ) : !hasActivity ? (
        <EmptyState title="Aún no tienes inversiones" icon={LineChart}>
          <p>Registra tus compras de acciones, ETF, fondos o criptomonedas: con ellas se calcula cuánto tienes y cuánto ganas o pierdes.</p>
          <Button className="mt-5" icon={Plus} onClick={newOperation}>
            Nueva operación
          </Button>
        </EmptyState>
      ) : (
        <div>
          <div className="mb-8 animate-rise">
            <p className="text-xs font-semibold tracking-[0.16em] text-slate-500 uppercase">Valor de las inversiones</p>
            <p className="mt-2 text-4xl font-semibold tracking-tighter text-white tabular-nums sm:text-5xl">
              <Flash value={value}>{formatMoney(value, currency)}</Flash>
            </p>
          </div>

          {page.error != null && (
            <div className="mb-6">
              <ErrorMessage error={page.error} />
            </div>
          )}
          {data?.priceError != null && <Notice>No se pudieron actualizar los precios de acciones y fondos. Se muestran los últimos guardados.</Notice>}
          {cryptoData?.priceError != null && <Notice>No se pudieron actualizar los precios de las cripto. Se muestran los últimos guardados.</Notice>}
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
              footer={<span className={`text-xs font-semibold ${plClass(totalPct)}`}>{totalPct != null ? formatSignedPercent(totalPct) : '—'}</span>}
            />
            <Kpi
              label="Últimas 24 h"
              value={hasDayChange ? formatSignedMoney(dayChange, currency) : '—'}
              flash={hasDayChange ? dayChange : null}
              footer={<span className={`text-xs font-semibold ${plClass(dayPct)}`}>{dayPct != null ? formatSignedPercent(dayPct) : '—'}</span>}
            />
            <Kpi
              label="Mejor inversión"
              value={best ? best.symbol : '—'}
              icon={best?.logo}
              footer={
                best && (
                  <span className={`text-xs font-semibold tabular-nums ${plClass(best.pct)}`}>
                    {formatSignedPercent(best.pct)} · {formatSignedMoney(best.pl, currency)}
                  </span>
                )
              }
            />
            <Kpi
              label="Peor inversión"
              value={worst ? worst.symbol : '—'}
              icon={worst?.logo}
              footer={
                worst && (
                  <span className={`text-xs font-semibold tabular-nums ${plClass(worst.pct)}`}>
                    {formatSignedPercent(worst.pct)} · {formatSignedMoney(worst.pl, currency)}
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
              evolution.loading &&
              !evolution.error && (
                <Section title="Evolución">
                  <Skeleton className="h-[22rem] w-full rounded-2xl" />
                </Section>
              )
            )}

            {value > 0 && (
              <Section title="Reparto">
                <AllocationBar
                  noun="tipo"
                  items={[...byType]
                    .filter(([, v]) => v > 0)
                    .map(([type, v]) => ({ key: type, name: investmentTypePlural[type], value: v, color: investmentTypeColor[type] }))}
                />
              </Section>
            )}

            <Section title="Por inversión" subtitle={`${open.length + (cryptoOpen.length > 0 ? 1 : 0)} en cartera`}>
              <HoldingsHeader />
              <ul className="border-t border-white/[0.05]">
                {cryptoHoldings.length > 0 && (
                  <CryptoRow
                    coins={cryptoOpen.length}
                    value={cryptoValue}
                    pl={cryptoTotal}
                    plPct={cryptoInvested > 0 ? (cryptoTotal / cryptoInvested) * 100 : null}
                    dayPct={cryptoHasDay && cryptoValue - cryptoDay > 0 ? (cryptoDay / (cryptoValue - cryptoDay)) * 100 : null}
                    targets={cryptoWithTarget > 0 && cryptoValue > 0 ? { value: cryptoAtTargets, multiplier: cryptoAtTargets / cryptoValue } : null}
                    currency={currency}
                    onOpen={() => navigate('/cripto')}
                  />
                )}
                {open.map((h) => (
                  <HoldingRow
                    key={h.assetId}
                    holding={h}
                    asset={assetsById.get(h.assetId)}
                    currency={currency}
                    usdRate={usdRate}
                    onOperate={(asset) => setOperation({ picking: false, operating: { asset } })}
                    onTarget={setTargetFor}
                    onDelete={deleteAsset}
                    onShowOperations={() => navigate(`/inversiones/operaciones?activo=${h.assetId}`)}
                  />
                ))}
              </ul>
              {/* Con una sola fila (p. ej. solo cripto), el total repetiria lo mismo */}
              {(cryptoHoldings.length > 0 ? 1 : 0) + open.length > 1 && <TotalsRow value={value} pl={total} currency={currency} targets={targets} />}
            </Section>

            <Section
              title="Operaciones recurrentes"
              actions={
                <Button variant="secondary" icon={Plus} onClick={() => setEditingRecurring('new')}>
                  Nueva
                </Button>
              }
            >
              {recurring.error ? <ErrorMessage error={recurring.error} /> : <RecurringInvestmentList items={recurring.data ?? []} onEdit={setEditingRecurring} />}
            </Section>
          </div>
        </div>
      )}

      <InvestmentOperationModal
        state={operation}
        data={data}
        onChange={setOperation}
        onSaved={page.reload}
        onPickCrypto={() => setCryptoOperation({ picking: true, operating: null })}
      />
      <OperationModal state={cryptoOperation} data={cryptoData} onChange={setCryptoOperation} onSaved={crypto.reload} />
      {targetFor && (
        <TargetPriceModal
          asset={{ ...targetFor, priceCurrency: targetFor.currency }}
          logo={<AssetLogo symbol={targetFor.symbol} type={targetFor.type} className="size-9" />}
          quantity={data?.holdings.find((h) => h.assetId === targetFor.id)?.quantity ?? 0}
          currency={currency}
          usdRate={usdRate}
          onSave={(price, target) => investmentsApi.setTargetPrice(targetFor.id, price, target)}
          onClose={() => setTargetFor(null)}
          onSaved={() => void queryClient.invalidateQueries({ queryKey: ['investments', 'page'] })}
        />
      )}
      {editingRecurring && (
        <RecurringInvestmentModal
          recurring={editingRecurring === 'new' ? undefined : editingRecurring}
          cryptoAssets={(cryptoData?.assets ?? []).filter((a) => (cryptoOps.get(a.id) ?? 0) > 0)}
          investmentAssets={data?.assets ?? []}
          currency={currency}
          onClose={() => setEditingRecurring(null)}
          onSaved={page.reload}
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

function HoldingsHeader() {
  const label = 'text-[11px] font-semibold tracking-[0.12em] text-slate-500 uppercase'
  return (
    <>
      <div className={`flex items-center justify-between gap-4 pb-2 lg:hidden ${label}`}>
        <span>Inversión</span>
        <span>Valor · Beneficio</span>
      </div>
      <div className={`-mx-3 hidden gap-x-4 px-3 pb-2 lg:grid ${columns} ${label}`}>
        <span />
        <span>Inversión</span>
        <span className="text-right">Precio · 24 h</span>
        <span className="text-right">Precio medio</span>
        <span className="text-right">Objetivo</span>
        <span className="text-right">Valor</span>
        <span className="text-right">Beneficio</span>
        <span className="pointer-coarse:hidden" />
      </div>
    </>
  )
}

/** Todas las cripto en una fila: al pulsarla se va a su pagina. */
function CryptoRow({
  coins,
  value,
  pl,
  plPct,
  dayPct,
  targets,
  currency,
  onOpen,
}: {
  coins: number
  value: number
  pl: number
  plPct: number | null
  dayPct: number | null
  targets: { value: number; multiplier: number } | null
  currency: string
  onOpen: () => void
}) {
  return (
    <li className="-mx-3">
      <button type="button" onClick={onOpen} className={`group grid w-full items-center gap-x-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/[0.025] ${columns}`}>
        <span className="grid size-7 place-items-center rounded-full bg-amber-400/15 text-amber-300">
          <Bitcoin className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-100">Criptomonedas</p>
          <p className="truncate text-xs font-medium text-slate-500">
            {coins} {coins === 1 ? 'moneda' : 'monedas'}
            {dayPct != null && <span className={`lg:hidden ${plClass(dayPct)}`}> · {formatSignedPercent(dayPct)} 24 h</span>}
          </p>
        </div>
        <p className={`hidden text-right text-xs font-medium tabular-nums lg:block ${plClass(dayPct)}`}>
          <Flash value={dayPct}>{dayPct != null ? formatSignedPercent(dayPct) : '—'}</Flash>
        </p>
        <span className="hidden text-right text-sm text-slate-600 lg:block">—</span>
        <div className="hidden text-right tabular-nums lg:block">
          {targets ? (
            <>
              <p className="text-sm text-slate-200">{formatMoney(targets.value, currency)}</p>
              {targets.multiplier > 1 && <p className="text-xs font-semibold text-primary-300">{formatMultiplier(targets.multiplier)}</p>}
            </>
          ) : (
            <span className="text-sm text-slate-600">—</span>
          )}
        </div>
        <p className="hidden text-right text-sm font-semibold text-white tabular-nums lg:block">
          <Flash value={value}>{formatMoney(value, currency)}</Flash>
        </p>
        <div className="text-right tabular-nums">
          <p className="text-sm font-semibold text-white lg:hidden">
            <Flash value={value}>{formatMoney(value, currency)}</Flash>
          </p>
          <p className={`text-sm font-semibold ${plClass(pl)}`}>
            <Flash value={pl}>{formatSignedMoney(pl, currency)}</Flash>
          </p>
          {plPct != null && <p className={`text-xs font-medium ${plClass(plPct)}`}>{formatSignedPercent(plPct)}</p>}
        </div>
        <span className="flex justify-end text-slate-500 transition-colors group-hover:text-slate-200 pointer-coarse:hidden">
          <ChevronRight className="size-4" />
        </span>
      </button>
    </li>
  )
}

function HoldingRow({
  holding: h,
  asset,
  currency,
  usdRate,
  onOperate,
  onTarget,
  onDelete,
  onShowOperations,
}: {
  holding: InvestmentHolding
  asset: InvestmentAsset | undefined
  currency: Fiat
  usdRate: number | null
  onOperate: (asset: InvestmentAsset) => void
  onTarget: (asset: InvestmentAsset) => void
  onDelete: (asset: InvestmentAsset) => void
  onShowOperations: () => void
}) {
  const price = investmentPriceIn(h, currency, usdRate)
  const average = investmentAverageIn(h, currency, usdRate)
  const target = investmentTarget(asset, h, price, usdRate)
  const p = h.dayChangePercent
  const pl = investmentPl(h)
  const plPct = h.totalInvested > 0 ? (pl / h.totalInvested) * 100 : null
  return (
    <li className="-mx-3">
      <SwipeableRow
        onTap={onShowOperations}
        actions={
          asset
            ? [
                { key: 'operate', label: 'Operar', icon: Plus, className: 'bg-gain text-white', onClick: () => onOperate(asset) },
                { key: 'target', label: 'Objetivo', icon: Target, className: 'bg-sky-600 text-white', onClick: () => onTarget(asset) },
                { key: 'delete', label: 'Borrar', icon: Trash2, className: 'bg-loss text-white', onClick: () => onDelete(asset) },
              ]
            : []
        }
      >
        <div className={`group grid items-center gap-x-3 rounded-xl px-3 py-2 transition-colors hover:bg-white/[0.025] ${columns}`}>
          <AssetLogo symbol={h.symbol} type={h.type} className="size-7" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-100">{h.name}</p>
            <p className="truncate text-xs font-medium text-slate-500">
              {investmentTypeLabels[h.type]} · {h.symbol}
              {target && (
                <span className="lg:hidden">
                  {' '}
                  · {target.multiplier <= 1 ? <span className="text-gain">objetivo alcanzado</span> : <span className="text-primary-300 tabular-nums">{formatMultiplier(target.multiplier)} al objetivo</span>}
                </span>
              )}
            </p>
          </div>
          <div className="hidden text-right lg:block">
            <p className="text-sm text-slate-200 tabular-nums">
              <Flash value={price.value} precision={8}>
                {formatPrice(price.value, price.currency)}
              </Flash>
            </p>
            <p className={`text-xs font-medium tabular-nums ${plClass(p)}`}>
              <Flash value={p}>{p != null ? formatSignedPercent(p) : '—'}</Flash>
            </p>
          </div>
          <p className="hidden text-right text-sm text-slate-400 tabular-nums lg:block">{formatPrice(average.value, average.currency)}</p>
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
                    <span className="block text-sm text-slate-200 tabular-nums">{formatPrice(target.target, target.targetCurrency)}</span>
                    {target.multiplier <= 1 ? (
                      <span className="block text-xs font-semibold text-gain">Alcanzado</span>
                    ) : (
                      <span className="block text-xs font-semibold text-primary-300 tabular-nums">{formatMultiplier(target.multiplier)}</span>
                    )}
                  </>
                ) : (
                  <span className="text-xs font-medium text-slate-600 hover:text-slate-300">+ Poner</span>
                )}
              </button>
            )}
          </div>
          <div className="hidden text-right lg:block">
            <p className="text-sm font-semibold text-white tabular-nums">
              <Flash value={h.currentValue}>{h.currentValue != null ? formatMoney(h.currentValue, h.currency) : 'Sin precio'}</Flash>
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onShowOperations()
              }}
              className="text-xs text-slate-500 tabular-nums transition-colors hover:text-primary-300"
              title="Ver sus operaciones"
            >
              {formatQuantity(h.quantity)} {h.quantity === 1 ? 'título' : 'títulos'}
            </button>
          </div>
          <div className="text-right">
            <p className="text-sm font-semibold text-white tabular-nums lg:hidden">
              <Flash value={h.currentValue}>{h.currentValue != null ? formatMoney(h.currentValue, h.currency) : ''}</Flash>
            </p>
            <p className="text-xs text-slate-500 tabular-nums lg:hidden">
              {formatQuantity(h.quantity)} {h.quantity === 1 ? 'título' : 'títulos'}
            </p>
            <p className={`text-sm font-semibold tabular-nums ${plClass(pl)}`}>
              <Flash value={pl}>{h.totalProfitLoss == null ? '—' : formatSignedMoney(pl, h.currency)}</Flash>
            </p>
            {plPct != null && (
              <p className={`text-xs font-medium tabular-nums ${plClass(plPct)}`}>
                <Flash value={plPct}>{formatSignedPercent(plPct)}</Flash>
              </p>
            )}
          </div>
          <div className="flex justify-end gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:hidden">
            {asset && <IconButton icon={Plus} label="Nueva operación" onClick={() => onOperate(asset)} />}
            {asset && <IconButton icon={Trash2} label="Borrar" tone="danger" onClick={() => onDelete(asset)} />}
          </div>
        </div>
      </SwipeableRow>
    </li>
  )
}

/** Totales: el valor bajo Valor, el beneficio bajo Beneficio y, bajo Objetivo, lo que valdria todo vendido a los objetivos. */
function TotalsRow({ value, pl, currency, targets }: { value: number; pl: number; currency: string; targets: { value: number; multiplier: number | null } | null }) {
  return (
    <div className={`-mx-3 mt-4 grid items-center gap-x-3 rounded-xl bg-white/[0.03] px-3 py-3 ring-1 ring-white/[0.06] ${columns}`}>
      <span />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-white">Total</p>
        {targets && (
          <p className="truncate text-xs text-slate-400 tabular-nums lg:hidden">
            En objetivos <span className="font-semibold text-slate-200">{formatMoney(targets.value, currency)}</span>
            {targets.multiplier != null && targets.multiplier > 1 && <span className="text-primary-300"> · {formatMultiplier(targets.multiplier)}</span>}
          </p>
        )}
      </div>
      <span className="hidden lg:block" />
      <span className="hidden lg:block" />
      <div className="hidden text-right tabular-nums lg:block" title={targets ? 'Vendiendo el 100% de cada inversión a su precio objetivo' : undefined}>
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
