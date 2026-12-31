import { Bitcoin, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { investmentsApi } from '../../api/endpoints'
import type { InvestmentAsset, InvestmentHolding, MarketSearchResult } from '../../api/types'
import { useApi } from '../../hooks/useApi'
import { investmentTypeLabels } from '../../lib/investments'
import { formatPrice, formatQuantity } from '../../lib/format'
import { inputClass } from '../../lib/styles'
import { ErrorMessage, Loading } from '../ui'
import { AssetLogo } from './AssetLogo'

/**
 * Eleccion del activo de una operacion: tus acciones y fondos, o cualquiera de Yahoo Finance (por nombre, ticker o
 * ISIN). Al elegir uno nuevo se da de alta con su precio. Con \`onPickCrypto\`, tambien se puede ir a las cripto.
 */
export function InvestmentPicker({
  assets,
  holdingsById,
  onPick,
  onPickCrypto,
}: {
  assets: InvestmentAsset[]
  holdingsById: Map<number, InvestmentHolding>
  onPick: (asset: InvestmentAsset) => void
  onPickCrypto?: () => void
}) {
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [adding, setAdding] = useState<string | null>(null)
  const [error, setError] = useState<unknown>()

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 350)
    return () => clearTimeout(timer)
  }, [query])

  const results = useApi(['investments', 'search', debounced], () => (debounced ? investmentsApi.search(debounced) : Promise.resolve([])))
  const q = query.trim().toLowerCase()
  const mine = assets
    .filter((a) => !q || a.symbol.toLowerCase().includes(q) || a.name.toLowerCase().includes(q) || (a.isin ?? '').toLowerCase() === q)
    .sort((a, b) => (holdingsById.get(b.id)?.currentValue ?? 0) - (holdingsById.get(a.id)?.currentValue ?? 0))
  const market = (results.data ?? []).filter((r) => r.assetId == null)

  async function pickMarket(result: MarketSearchResult) {
    setAdding(result.symbol)
    setError(undefined)
    try {
      onPick(await investmentsApi.createFromMarket(result.symbol))
    } catch (err) {
      setError(err)
    }
    setAdding(null)
  }

  return (
    <div className="space-y-4">
      {onPickCrypto && (
        <button
          type="button"
          onClick={onPickCrypto}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ring-1 ring-white/[0.08] transition-colors hover:bg-white/[0.04]"
        >
          <span className="grid size-8 place-items-center rounded-full bg-amber-400/15 text-amber-300">
            <Bitcoin className="size-4" />
          </span>
          <span className="flex-1 text-sm font-medium text-slate-100">Criptomoneda</span>
          <span className="text-xs text-slate-500">Bitcoin, Ethereum…</span>
        </button>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-500" />
        <input className={`${inputClass} pl-10`} placeholder="Acción, ETF o fondo: Apple, VWCE, IE00B03HCZ61…" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
      </div>
      <ErrorMessage error={error} />

      <div className="-mx-2 max-h-96 overflow-y-auto">
        {mine.length > 0 && (
          <>
            <p className="px-2 pb-1 text-[11px] font-semibold tracking-[0.12em] text-slate-500 uppercase">Tus inversiones</p>
            <ul className="mb-3">
              {mine.map((a) => {
                const h = holdingsById.get(a.id)
                return (
                  <li key={a.id}>
                    <button type="button" onClick={() => onPick(a)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-white/[0.04]">
                      <AssetLogo symbol={a.symbol} type={a.type} className="size-8" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-100">{a.name}</p>
                        <p className="truncate text-xs text-slate-500 tabular-nums">
                          {investmentTypeLabels[a.type]} · {a.symbol}
                          {h && h.quantity > 0 ? ` · tienes ${formatQuantity(h.quantity)}` : ''}
                        </p>
                      </div>
                      <p className="text-sm text-slate-200 tabular-nums">{formatPrice(a.currentPrice, a.currency)}</p>
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}

        {results.error ? (
          <div className="px-2">
            <ErrorMessage error={results.error} />
          </div>
        ) : results.loading && debounced && !results.data ? (
          <Loading className="h-48" />
        ) : (
          <>
            {market.length > 0 && <p className="px-2 pb-1 text-[11px] font-semibold tracking-[0.12em] text-slate-500 uppercase">Mercado</p>}
            {market.length === 0 && mine.length === 0 && debounced && !results.loading && (
              <p className="py-10 text-center text-sm text-slate-500">Sin resultados para «{debounced}».</p>
            )}
            {!debounced && mine.length === 0 && <p className="py-10 text-center text-sm text-slate-500">Busca por nombre, ticker o ISIN.</p>}
            <ul className={`transition-opacity ${results.loading ? 'opacity-50' : ''}`}>
              {market.map((r) => (
                <li key={r.symbol}>
                  <button
                    type="button"
                    disabled={adding != null}
                    onClick={() => void pickMarket(r)}
                    className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-white/[0.04] disabled:opacity-60"
                  >
                    <AssetLogo symbol={r.symbol} type={r.type} className="size-8" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-100">{r.name}</p>
                      <p className="truncate text-xs text-slate-500">
                        {investmentTypeLabels[r.type]} · {r.symbol}
                        {r.exchange ? ` · ${r.exchange}` : ''}
                      </p>
                    </div>
                    {adding === r.symbol && <span className="text-xs text-slate-400">Añadiendo…</span>}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
