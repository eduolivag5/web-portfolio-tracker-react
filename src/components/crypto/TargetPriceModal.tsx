import { useState, type FormEvent, type ReactNode } from 'react'
import { convertPrice, currencySymbol, parseDecimal, priceInput, type Fiat } from '../../lib/crypto'
import { formatMoney, formatMultiplier, formatPrice, formatQuantity } from '../../lib/format'
import { inputClass } from '../../lib/styles'
import { ErrorMessage, Field, FormActions, Modal, Segmented } from '../ui'

/** Multiplicadores rapidos: rellenan el objetivo con el precio actual por ese numero. */
const QUICK = [2, 3, 5, 10]

/** Lo que hace falta de una cripto, accion o fondo para ponerle un objetivo. */
export interface TargetAsset {
  symbol: string
  name: string
  currentPrice: number | null
  priceCurrency: string
  targetPrice: number | null
  targetPriceCurrency: string | null
}

/**
 * Precio objetivo de venta de una cripto, accion o fondo: al escribirlo se ve cuanto tiene que multiplicarse el
 * precio actual para llegar a el y lo que valdria lo que tienes.
 */
export function TargetPriceModal({
  asset,
  logo,
  quantity,
  currency: pageCurrency,
  usdRate,
  onSave,
  onClose,
  onSaved,
}: {
  asset: TargetAsset
  /** Logo del activo, delante de su nombre. */
  logo: ReactNode
  quantity: number
  /** Divisa de la pagina: la propuesta si la moneda aun no tiene objetivo. */
  currency: Fiat
  /** 1 USD = usdRate EUR. */
  usdRate: number | null
  /** Guarda el objetivo (o lo quita con null). */
  onSave: (price: number | null, currency: string) => Promise<unknown>
  onClose: () => void
  onSaved: () => void
}) {
  // EUR y USD; y la moneda de cotizacion si es otra (una accion de Londres, en GBP)
  const currencies = [...new Set<string>(['EUR', 'USD', asset.priceCurrency])]
  const [currency, setCurrency] = useState<string>(() => {
    if (asset.targetPriceCurrency && currencies.includes(asset.targetPriceCurrency)) return asset.targetPriceCurrency
    return asset.priceCurrency === 'EUR' || asset.priceCurrency === 'USD' ? pageCurrency : asset.priceCurrency
  })
  const [price, setPrice] = useState(() => priceInput(asset.targetPrice))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()

  // Precio actual en la divisa del objetivo
  const current = asset.currentPrice == null ? null : convertPrice(asset.currentPrice, asset.priceCurrency, currency, usdRate)
  const target = parseDecimal(price)
  const valid = price.trim() !== '' && Number.isFinite(target) && target > 0
  const multiplier = valid && current != null && current > 0 ? target / current : null

  function changeCurrency(next: string) {
    // El objetivo escrito se pasa a la otra divisa, para no tener que volver a calcularlo
    const converted = valid ? convertPrice(target, currency, next, usdRate) : null
    if (converted != null) setPrice(priceInput(converted))
    setCurrency(next)
  }

  async function save(value: number | null) {
    setSaving(true)
    setError(undefined)
    try {
      await onSave(value, currency)
      onSaved()
      onClose()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid) {
      setError(new Error('Escribe un precio mayor que cero'))
      return
    }
    void save(target)
  }

  return (
    <Modal title={`Objetivo de venta · ${asset.symbol}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <div className="flex items-center gap-3">
          {logo}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{asset.name}</p>
            <p className="text-xs text-slate-400 tabular-nums">Ahora {current != null ? formatPrice(current, currency) : 'sin precio'}</p>
          </div>
        </div>

        <div className="flex items-end gap-3">
          <Field label={`Precio objetivo (${currencySymbol(currency)})`} className="flex-1">
            <input className={inputClass} inputMode="decimal" placeholder={current != null ? priceInput(current * 2) : '0,00'} value={price} onChange={(e) => setPrice(e.target.value)} autoFocus />
          </Field>
          <Segmented<string> value={currency} onChange={changeCurrency} options={currencies.map((c) => ({ value: c, label: `${c} ${currencySymbol(c)}`.trim() }))} />
        </div>

        {current != null && current > 0 && (
          <div className="flex flex-wrap gap-2">
            {QUICK.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setPrice(priceInput(current * n))}
                className="rounded-full px-3 py-1.5 text-xs font-semibold text-slate-300 tabular-nums ring-1 ring-white/10 transition-colors hover:bg-white/[0.05] hover:text-white"
              >
                {formatMultiplier(n).replace(',00', '')}
              </button>
            ))}
          </div>
        )}

        {multiplier != null && (
          <div className="rounded-xl bg-white/[0.03] px-4 py-3 ring-1 ring-white/[0.06]">
            {multiplier <= 1 ? (
              <p className="text-sm font-semibold text-gain">Ya está por encima del objetivo</p>
            ) : (
              <>
                <p className="text-xs text-slate-400">Tiene que multiplicarse</p>
                <p className="text-2xl font-semibold tracking-tight text-primary-300 tabular-nums">{formatMultiplier(multiplier)}</p>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  Subir un {((multiplier - 1) * 100).toLocaleString('es-ES', { maximumFractionDigits: 0 })}% desde {formatPrice(current, currency)}
                </p>
              </>
            )}
            {quantity > 0 && (
              <p className="mt-2 border-t border-white/[0.06] pt-2 text-xs text-slate-400 tabular-nums">
                Tus {formatQuantity(quantity)} {asset.symbol} valdrían <span className="font-semibold text-slate-200">{formatMoney(quantity * target, currency)}</span>
              </p>
            )}
          </div>
        )}

        {error != null && <ErrorMessage error={error} />}

        {asset.targetPrice != null && (
          <button type="button" onClick={() => void save(null)} disabled={saving} className="text-sm font-semibold text-loss hover:underline disabled:opacity-60">
            Quitar objetivo
          </button>
        )}

        <FormActions onCancel={onClose} saving={saving} />
      </form>
    </Modal>
  )
}
