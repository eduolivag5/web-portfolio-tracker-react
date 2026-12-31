import { ArrowDownToLine, ArrowLeft, ArrowUpFromLine, FilterX, LineChart, Pencil, Plus, SearchX, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { investmentsApi } from '../api/endpoints'
import type { InvestmentAsset, InvestmentTransaction } from '../api/types'
import { DatePicker } from '../components/DatePicker'
import { AssetLogo } from '../components/investments/AssetLogo'
import { InvestmentOperationModal } from '../components/investments/InvestmentOperationModal'
import { Select } from '../components/Select'
import { SwipeableRow } from '../components/SwipeableRow'
import { Button, EmptyState, ErrorMessage, Field, IconButton, Kpi, KpiStrip, LoadingRows, PageHeader } from '../components/ui'
import { useInvestmentsPage } from '../hooks/useInvestmentsPage'
import { readFiat } from '../lib/crypto'
import { formatDate, formatMoney, formatPrice, formatQuantity } from '../lib/format'
import { closedInvestmentOperation, type InvestmentOperationState } from '../lib/investments'

const typeLabels: Record<InvestmentTransaction['type'], string> = { BUY: 'Compra', SELL: 'Venta', DIVIDEND: 'Dividendo', SPLIT: 'Split' }

/** Importe de una operacion: lo pagado en compras (con comisiones) y lo cobrado en ventas y dividendos (sin ellas). */
function amountOf(t: InvestmentTransaction): number | null {
  const fees = (t.fee ?? 0) + (t.tax ?? 0)
  if (t.type === 'DIVIDEND') return t.grossAmount == null ? null : t.grossAmount - fees
  if (t.quantity == null || t.pricePerUnit == null) return null
  return t.type === 'BUY' ? t.quantity * t.pricePerUnit + fees : t.quantity * t.pricePerUnit - fees
}

function formatByCurrency(totals: Map<string, number>): string {
  if (totals.size === 0) return formatMoney(0)
  return [...totals.entries()].map(([currency, amount]) => formatMoney(amount, currency)).join(' · ')
}

function monthTitle(iso: string): string {
  const [y, m] = iso.split('-').map(Number)
  const label = new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }).replace(' de ', ' ')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/** Historial de compras y ventas de acciones, ETF y fondos, con filtros por valor y fechas. */
export default function InvestmentOperations() {
  const page = useInvestmentsPage(readFiat('crypto.currency'))
  const data = page.data
  const [operation, setOperation] = useState<InvestmentOperationState>(closedInvestmentOperation)
  const [actionError, setActionError] = useState<unknown>()

  const [params, setParams] = useSearchParams()
  const assetFilter = params.get('activo') ?? 'ALL'
  const from = params.get('desde') ?? ''
  const to = params.get('hasta') ?? ''
  const hasFilters = assetFilter !== 'ALL' || from !== '' || to !== ''

  function setFilter(key: string, value: string, empty = 'ALL') {
    const next = new URLSearchParams(params)
    if (value === empty || value === '') next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  async function deleteTransaction(t: InvestmentTransaction) {
    if (!confirm(`¿Eliminar esta operación (${typeLabels[t.type].toLowerCase()} de ${t.assetSymbol})?`)) return
    setActionError(undefined)
    try {
      await investmentsApi.removeTransaction(t.id)
      page.reload()
    } catch (err) {
      setActionError(err)
    }
  }

  const all = data?.transactions ?? []
  const assetsById = new Map((data?.assets ?? []).map((a) => [a.id, a]))
  const assetIds = [...new Set(all.map((t) => t.assetId))]
  const visible = all
    .filter((t) => (assetFilter === 'ALL' || String(t.assetId) === assetFilter) && (!from || t.transactionDate >= from) && (!to || t.transactionDate <= to))
    .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id)

  const bought = new Map<string, number>()
  const sold = new Map<string, number>()
  for (const t of visible) {
    const amount = amountOf(t)
    const target = t.type === 'BUY' ? bought : t.type === 'SELL' ? sold : null
    if (amount != null) target?.set(t.currency, (target.get(t.currency) ?? 0) + amount)
  }
  const buys = visible.filter((t) => t.type === 'BUY').length
  const sells = visible.filter((t) => t.type === 'SELL').length

  const groups: { month: string; items: InvestmentTransaction[] }[] = []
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
      <Link to="/inversiones" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary-300 hover:text-primary-200">
        <ArrowLeft className="size-3.5" />
        Inversiones
      </Link>
      <PageHeader
        title="Operaciones de acciones y fondos"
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
        <EmptyState title="Aún no tienes operaciones" icon={LineChart}>
          <p>Registra tus compras y ventas de acciones, ETF y fondos para ver aquí su historial.</p>
          <Button className="mt-5" icon={Plus} onClick={newOperation}>
            Nueva operación
          </Button>
        </EmptyState>
      ) : (
        <>
          <div className="mb-8 grid animate-rise gap-3 sm:grid-cols-3 sm:items-end">
            <Field label="Valor">
              <Select
                aria-label="Valor"
                value={assetFilter}
                onChange={(v) => setFilter('activo', v)}
                options={[
                  { value: 'ALL', label: 'Todos' },
                  ...assetIds
                    .map((id) => assetsById.get(id))
                    .filter((a) => a !== undefined)
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((a) => ({ value: String(a.id), label: a.name, hint: a.symbol, icon: <AssetLogo symbol={a.symbol} type={a.type} className="size-5" /> })),
                ]}
              />
            </Field>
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
              Prueba con otro valor o rango de fechas.
            </EmptyState>
          ) : (
            <div className="space-y-8">
              {groups.map((g) => (
                <section key={g.month}>
                  <h2 className="mb-1 text-xs font-semibold tracking-[0.12em] text-slate-500 uppercase">{monthTitle(g.month)}</h2>
                  <ul>
                    {g.items.map((t) => {
                      const asset = assetsById.get(t.assetId)
                      return (
                        <OperationRow
                          key={t.id}
                          transaction={t}
                          asset={asset}
                          onEdit={() => asset && setOperation({ picking: false, operating: { asset, transaction: t } })}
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

      <InvestmentOperationModal state={operation} data={data} onChange={setOperation} onSaved={page.reload} />
    </>
  )
}

function OperationRow({ transaction: t, asset, onEdit, onDelete }: { transaction: InvestmentTransaction; asset?: InvestmentAsset; onEdit: () => void; onDelete: () => void }) {
  const Icon = t.type === 'SELL' ? ArrowUpFromLine : ArrowDownToLine
  const amount = amountOf(t)
  const sign = t.type === 'BUY' ? '−' : t.type === 'SELL' || t.type === 'DIVIDEND' ? '+' : ''
  return (
    <li className="-mx-3">
      <SwipeableRow
        onTap={onEdit}
        actions={[
          { key: 'edit', label: 'Editar', icon: Pencil, className: 'bg-slate-600 text-white', onClick: onEdit },
          { key: 'delete', label: 'Borrar', icon: Trash2, className: 'bg-loss text-white', onClick: onDelete },
        ]}
      >
        <div className="group flex items-center gap-4 rounded-2xl px-3 py-3 transition-colors hover:bg-white/[0.025]">
          <span className="relative">
            <AssetLogo symbol={t.assetSymbol} type={asset?.type ?? 'OTHER'} className="size-9" />
            <span className="absolute -right-1 -bottom-1 grid size-[18px] place-items-center rounded-full bg-[#131315] text-slate-300 ring-1 ring-white/10">
              <Icon className="size-2.5" strokeWidth={2.5} />
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-100">
              {typeLabels[t.type]} · {asset?.name ?? t.assetSymbol}
            </p>
            <p className="truncate text-xs text-slate-500">
              {formatDate(t.transactionDate)}
              {t.quantity != null && ` · ${formatQuantity(t.quantity)} ${t.quantity === 1 ? 'título' : 'títulos'}`}
              {t.pricePerUnit != null && ` · ${formatPrice(t.pricePerUnit, t.currency)}/u`}
              {t.fee != null && ` · comisión ${formatMoney(t.fee, t.currency)}`}
              {t.notes && ` · ${t.notes}`}
            </p>
          </div>
          <span className={`text-right text-sm font-semibold tabular-nums ${t.type === 'BUY' ? 'text-white' : 'text-gain'}`}>{amount != null ? `${sign}${formatMoney(amount, t.currency)}` : '—'}</span>
          <div className="flex gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:hidden">
            <IconButton icon={Pencil} label="Editar" onClick={onEdit} />
            <IconButton icon={Trash2} label="Borrar" tone="danger" onClick={onDelete} />
          </div>
        </div>
      </SwipeableRow>
    </li>
  )
}
