import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cryptoApi } from '../../api/endpoints'
import type { CryptoAsset, CryptoHolding } from '../../api/types'
import { CryptoLogo } from '../CryptoLogo'
import { ErrorMessage, Loading } from '../ui'
import { useApi } from '../../hooks/useApi'
import { plClass, targetFromAsset, type CoinTarget } from '../../lib/crypto'
import { formatPrice, formatQuantity, formatSignedPercent } from '../../lib/format'
import { inputClass } from '../../lib/styles'

export function CoinPicker({ assets, holdingsById, onPick }: { assets: CryptoAsset[]; holdingsById: Map<number, CryptoHolding>; onPick: (target: CoinTarget) => void }) {
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 350)
    return () => clearTimeout(timer)
  }, [query])

  const results = useApi(['crypto', 'search', debounced], () => cryptoApi.search(debounced))
  const q = query.trim().toLowerCase()
  const mine = assets
    .filter((a) => !q || a.symbol.toLowerCase().startsWith(q) || a.name.toLowerCase().includes(q))
    .sort((a, b) => (holdingsById.get(b.id)?.currentValue ?? 0) - (holdingsById.get(a.id)?.currentValue ?? 0))
  const ownedSymbols = new Set(assets.map((a) => a.symbol.toUpperCase()))
  const market = (results.data ?? []).filter((c) => !ownedSymbols.has(c.symbol.toUpperCase()))

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-500" />
        <input className={`${inputClass} pl-10`} placeholder="Busca por nombre o símbolo: bitcoin, ETH, solana…" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
      </div>

      <div className="-mx-2 max-h-96 overflow-y-auto">
        {mine.length > 0 && (
          <>
            <p className="px-2 pb-1 text-[11px] font-semibold tracking-[0.12em] text-slate-500 uppercase">Tus monedas</p>
            <ul className="mb-3">
              {mine.map((a) => {
                const h = holdingsById.get(a.id)
                return (
                  <li key={a.id}>
                    <button type="button" onClick={() => onPick(targetFromAsset(a))} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-white/[0.04]">
                      <CryptoLogo symbol={a.symbol} cmcId={a.externalId} colorId={a.id} className="size-8" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-100">
                          {a.name} <span className="text-slate-500">{a.symbol}</span>
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">{h && h.quantity > 0 ? `Tienes ${formatQuantity(h.quantity)}` : 'Sin saldo'}</p>
                      </div>
                      <p className="text-sm text-slate-200 tabular-nums">{formatPrice(a.currentPrice, a.priceCurrency)}</p>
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
        ) : results.loading && !results.data ? (
          <Loading className="h-48" />
        ) : (
          <>
            {market.length > 0 && <p className="px-2 pb-1 text-[11px] font-semibold tracking-[0.12em] text-slate-500 uppercase">Mercado</p>}
            {market.length === 0 && mine.length === 0 && debounced && !results.loading && (
              <p className="py-10 text-center text-sm text-slate-500">Sin resultados para «{debounced}».</p>
            )}
            <ul className={`transition-opacity ${results.loading ? 'opacity-50' : ''}`}>
              {market.map((c) => (
                <li key={c.cmcId}>
                  <button
                    type="button"
                    onClick={() => onPick({ symbol: c.symbol, name: c.name, cmcId: c.cmcId, currentPrice: c.price, priceCurrency: c.currency })}
                    className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-white/[0.04]"
                  >
                    <CryptoLogo symbol={c.symbol} cmcId={c.cmcId} className="size-8" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-100">
                        {c.name} <span className="text-slate-500">{c.symbol}</span>
                      </p>
                      <p className="text-xs text-slate-500">{c.rank != null ? `#${c.rank}` : 'Sin ranking'}</p>
                    </div>
                    {c.price != null && (
                      <div className="text-right">
                        <p className="text-sm text-slate-200 tabular-nums">{formatPrice(c.price, c.currency)}</p>
                        {c.percentChange24h != null && <p className={`text-xs tabular-nums ${plClass(c.percentChange24h)}`}>{formatSignedPercent(c.percentChange24h)}</p>}
                      </div>
                    )}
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

// ---------- Formulario de una operacion ----------

