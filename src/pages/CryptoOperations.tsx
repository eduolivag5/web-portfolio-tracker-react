import { ArrowLeft, Bitcoin, FilterX, Plus, SearchX } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { cryptoApi } from '../api/endpoints'
import type { CryptoTransaction } from '../api/types'
import { OperationModal } from '../components/crypto/OperationModal'
import { TransactionRow } from '../components/crypto/TransactionRow'
import { CryptoLogo } from '../components/CryptoLogo'
import { DatePicker } from '../components/DatePicker'
import { ExchangeLogo } from '../components/ExchangeLogo'
import { Select } from '../components/Select'
import { Button, EmptyState, ErrorMessage, Field, Kpi, KpiStrip, LoadingRows, PageHeader, Segmented } from '../components/ui'
import { useCryptoPage } from '../hooks/useCryptoPage'
import { closedOperation, readFiat, targetFromAsset, type OperationState } from '../lib/crypto'
import { exchanges, findExchange } from '../lib/exchanges'
import { cryptoTransactionTypeLabels, formatMoney, formatQuantity } from '../lib/format'

/** Valor del filtro de exchange para las operaciones sin exchange indicado. */
const NO_EXCHANGE = '__none__'

type FiatFilter = 'ALL' | 'EUR' | 'USD'

/** Nombre del exchange de una operacion tal cual se muestra ("bitunix" → "BitUnix"); '' si no tiene. */
function exchangeOf(t: CryptoTransaction): string {
  return t.platform ? (findExchange(t.platform)?.name ?? t.platform.trim()) : ''
}

/** "1.200,00 € · 300,00 $": suma por divisa, para cuando hay operaciones en EUR y en USD. */
function formatByCurrency(totals: Map<string, number>): string {
  if (totals.size === 0) return formatMoney(0)
  return [...totals.entries()].map(([currency, amount]) => formatMoney(amount, currency)).join(' · ')
}

function monthTitle(iso: string): string {
  const [y, m] = iso.split('-').map(Number)
  const label = new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export default function CryptoOperations() {
  const page = useCryptoPage(readFiat('crypto.currency'))
  const data = page.data
  const [operation, setOperation] = useState<OperationState>(closedOperation)
  const [actionError, setActionError] = useState<unknown>()

  // Filtros en la URL: se pueden enlazar (desde el resumen, "ver operaciones" de una moneda) y sobreviven a recargar
  const [params, setParams] = useSearchParams()
  const coin = params.get('moneda') ?? 'ALL'
  const exchange = params.get('exchange') ?? 'ALL'
  const fiat = (['EUR', 'USD'].includes(params.get('divisa') ?? '') ? params.get('divisa') : 'ALL') as FiatFilter
  const from = params.get('desde') ?? ''
  const to = params.get('hasta') ?? ''
  const hasFilters = coin !== 'ALL' || exchange !== 'ALL' || fiat !== 'ALL' || from !== '' || to !== ''

  function setFilter(key: string, value: string, empty = 'ALL') {
    const next = new URLSearchParams(params)
    if (value === empty || value === '') next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  async function deleteTransaction(t: CryptoTransaction) {
    if (!confirm(`¿Eliminar esta operación (${cryptoTransactionTypeLabels[t.type].toLowerCase()} de ${formatQuantity(t.quantity)} ${t.assetSymbol})?`)) return
    setActionError(undefined)
    try {
      await cryptoApi.removeTransaction(t.id)
      page.reload()
    } catch (err) {
      setActionError(err)
    }
  }

  const all = data?.transactions ?? []
  const assetsById = new Map((data?.assets ?? []).map((a) => [a.id, a]))

  // Opciones de los filtros a partir de las operaciones que hay
  const coinIds = [...new Set(all.map((t) => t.assetId))]
  const usedExchanges = new Set(all.map(exchangeOf))
  const otherExchanges = [...usedExchanges].filter((e) => e && !findExchange(e)).sort((a, b) => a.localeCompare(b))

  const visible = all
    .filter(
      (t) =>
        (coin === 'ALL' || String(t.assetId) === coin) &&
        (exchange === 'ALL' || (exchange === NO_EXCHANGE ? exchangeOf(t) === '' : exchangeOf(t) === exchange)) &&
        (fiat === 'ALL' || t.fiatCurrency === fiat) &&
        (!from || t.transactionDate.slice(0, 10) >= from) &&
        (!to || t.transactionDate.slice(0, 10) <= to),
    )
    .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id)

  // Totales de lo filtrado: comprado y vendido (por divisa)
  const bought = new Map<string, number>()
  const sold = new Map<string, number>()
  for (const t of visible) {
    if (t.totalFiat == null) continue
    const target = t.type === 'BUY' ? bought : t.type === 'SELL' ? sold : null
    target?.set(t.fiatCurrency, (target.get(t.fiatCurrency) ?? 0) + t.totalFiat)
  }
  const buys = visible.filter((t) => t.type === 'BUY').length
  const sells = visible.filter((t) => t.type === 'SELL').length

  // Agrupadas por mes
  const groups: { month: string; items: CryptoTransaction[] }[] = []
  for (const t of visible) {
    const month = t.transactionDate.slice(0, 7)
    const last = groups.at(-1)
    if (last?.month === month) last.items.push(t)
    else groups.push({ month, items: [t] })
  }

  const ready = data !== undefined
  const newOperation = () => setOperation({ picking: true, operating: null })

  return (
    <>
      <Link to="/cripto" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary-300 hover:text-primary-200">
        <ArrowLeft className="size-3.5" />
        Resumen de cripto
      </Link>
      <PageHeader
        eyebrow="Inversiones"
        title="Operaciones"
        fab={{ label: 'Nueva operación', onClick: newOperation }}
        actions={
          <Button icon={Plus} onClick={newOperation}>
            Nueva operación
          </Button>
        }
      />

      {page.error && !ready ? (
        <ErrorMessage error={page.error} />
      ) : ready && all.length === 0 ? (
        <EmptyState title="Aún no tienes operaciones" icon={Bitcoin}>
          <p>Registra tus compras y ventas para ver aquí su historial.</p>
          <Button className="mt-5" icon={Plus} onClick={newOperation}>
            Nueva operación
          </Button>
        </EmptyState>
      ) : (
        <>
          {/* Filtros */}
          <div className="mb-8 grid animate-rise gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_auto_minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
            <Field label="Moneda">
              <Select
                aria-label="Moneda"
                value={coin}
                onChange={(v) => setFilter('moneda', v)}
                options={[
                  { value: 'ALL', label: 'Todas las monedas' },
                  ...coinIds
                    .map((id) => assetsById.get(id))
                    .filter((a) => a !== undefined)
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((a) => ({
                      value: String(a.id),
                      label: a.name,
                      hint: a.symbol,
                      icon: <CryptoLogo symbol={a.symbol} cmcId={a.externalId} colorId={a.id} className="size-5" />,
                    })),
                ]}
              />
            </Field>
            <Field label="Exchange">
              <Select
                aria-label="Exchange"
                value={exchange}
                onChange={(v) => setFilter('exchange', v)}
                options={[
                  { value: 'ALL', label: 'Todos los exchanges' },
                  ...exchanges.map((e) => ({ value: e.name, label: e.name, icon: <ExchangeLogo exchange={e} /> })),
                  ...otherExchanges.map((e) => ({ value: e, label: e, icon: <ExchangeLogo exchange={undefined} /> })),
                  ...(usedExchanges.has('') ? [{ value: NO_EXCHANGE, label: 'Sin indicar', icon: <ExchangeLogo exchange={undefined} /> }] : []),
                ]}
              />
            </Field>
            <div>
              <span className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">Divisa</span>
              <Segmented<FiatFilter>
                fullWidth
                size="md"
                value={fiat}
                onChange={(v) => setFilter('divisa', v)}
                options={[
                  { value: 'ALL', label: 'Todas' },
                  { value: 'EUR', label: 'EUR €' },
                  { value: 'USD', label: 'USD $' },
                ]}
              />
            </div>
            <Field label="Desde">
              <DatePicker aria-label="Desde" value={from} max={to ? to : undefined} onChange={(v) => setFilter('desde', v)} />
            </Field>
            <Field label="Hasta">
              <DatePicker aria-label="Hasta" value={to} min={from ? from : undefined} onChange={(v) => setFilter('hasta', v)} />
            </Field>
          </div>

          {actionError != null && (
            <div className="mb-6">
              <ErrorMessage error={actionError} />
            </div>
          )}

          <KpiStrip className="mb-10">
            <Kpi
              label="Operaciones"
              value={ready ? String(visible.length) : undefined}
              footer={
                <span className="text-xs text-slate-500">
                  {buys} {buys === 1 ? 'compra' : 'compras'} · {sells} {sells === 1 ? 'venta' : 'ventas'}
                </span>
              }
            />
            <Kpi label="Comprado" value={ready ? formatByCurrency(bought) : undefined} />
            <Kpi label="Vendido" value={ready ? formatByCurrency(sold) : undefined} />
          </KpiStrip>

          <div className="mb-4 flex min-h-8 items-center justify-between gap-3">
            <p className="text-xs font-semibold tracking-[0.12em] text-slate-500 uppercase">
              {ready ? `${visible.length} de ${all.length} ${all.length === 1 ? 'operación' : 'operaciones'}` : 'Cargando…'}
            </p>
            {hasFilters && (
              <Button variant="ghost" icon={FilterX} onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                Quitar filtros
              </Button>
            )}
          </div>

          {!ready ? (
            <LoadingRows rows={6} />
          ) : visible.length === 0 ? (
            <EmptyState title="Ninguna operación coincide con los filtros" icon={SearchX}>
              Prueba con otra moneda, exchange o rango de fechas.
            </EmptyState>
          ) : (
            <div className={`space-y-8 transition-opacity duration-200 ${page.loading ? 'opacity-50' : ''}`}>
              {groups.map((g) => (
                <section key={g.month}>
                  <h2 className="mb-1 text-xs font-semibold tracking-[0.12em] text-slate-500 uppercase">{monthTitle(g.month)}</h2>
                  <ul>
                    {g.items.map((t) => {
                      const asset = assetsById.get(t.assetId)
                      return (
                        <TransactionRow
                          key={t.id}
                          transaction={t}
                          asset={asset}
                          onEdit={() => asset && setOperation({ picking: false, operating: { target: targetFromAsset(asset), transaction: t } })}
                          onDelete={() => deleteTransaction(t)}
                        />
                      )
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      <OperationModal state={operation} data={data} onChange={setOperation} onSaved={page.reload} />
    </>
  )
}

