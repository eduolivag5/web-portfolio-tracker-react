import { Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { investmentsApi } from '../../api/endpoints'
import type { CryptoAsset, InvestmentAsset, RecurringInvestment, TradeSide } from '../../api/types'
import { currencySymbol, fiatOptions, parseDecimal, toInput, type Fiat } from '../../lib/crypto'
import { today } from '../../lib/format'
import { inputClass } from '../../lib/styles'
import { CryptoLogo } from '../CryptoLogo'
import { DatePicker } from '../DatePicker'
import { RecurrenceFields, type Recurrence } from '../RecurrenceFields'
import { Select } from '../Select'
import { Button, ErrorMessage, Field, FormActions, Modal, Segmented } from '../ui'
import { AssetLogo } from './AssetLogo'

type Mode = 'amount' | 'quantity'

/**
 * Compra o venta recurrente de una cripto o de una accion, ETF o fondo: por importe (100 € al mes) o por cantidad.
 * Cada vez se apunta al precio de ese dia.
 */
export function RecurringInvestmentModal({
  recurring,
  cryptoAssets,
  investmentAssets,
  currency: pageCurrency,
  onClose,
  onSaved,
}: {
  recurring?: RecurringInvestment
  cryptoAssets: CryptoAsset[]
  investmentAssets: InvestmentAsset[]
  /** Divisa de la pagina: la propuesta para las cripto. */
  currency: Fiat
  onClose: () => void
  onSaved: () => void
}) {
  const options = [
    ...investmentAssets.map((a) => ({ value: `i:${a.id}`, label: `${a.name} (${a.symbol})`, icon: <AssetLogo symbol={a.symbol} type={a.type} className="size-5" /> })),
    ...cryptoAssets.map((a) => ({ value: `c:${a.id}`, label: `${a.name} (${a.symbol})`, icon: <CryptoLogo symbol={a.symbol} cmcId={a.externalId} colorId={a.id} className="size-5" /> })),
  ]
  const [assetKey, setAssetKey] = useState(() =>
    recurring ? (recurring.cryptoAssetId != null ? `c:${recurring.cryptoAssetId}` : `i:${recurring.investmentAssetId}`) : (options[0]?.value ?? ''),
  )
  const [side, setSide] = useState<TradeSide>(recurring?.side ?? 'BUY')
  const [mode, setMode] = useState<Mode>(recurring?.quantity != null ? 'quantity' : 'amount')
  const [value, setValue] = useState(toInput(recurring?.amount ?? recurring?.quantity))
  const [cryptoCurrency, setCryptoCurrency] = useState<Fiat>(recurring?.currency === 'USD' ? 'USD' : recurring?.currency === 'EUR' ? 'EUR' : pageCurrency)
  const [fee, setFee] = useState(toInput(recurring?.fee))
  const [startDate, setStartDate] = useState(recurring?.startDate ?? today())
  const [recurrence, setRecurrence] = useState<Recurrence>({ frequency: recurring?.frequency ?? 'MONTHLY', endDate: recurring?.endDate ?? '' })
  const [active, setActive] = useState(recurring?.active ?? true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()

  const isCrypto = assetKey.startsWith('c:')
  const assetId = Number(assetKey.slice(2))
  const investment = isCrypto ? undefined : investmentAssets.find((a) => a.id === assetId)
  const crypto = isCrypto ? cryptoAssets.find((a) => a.id === assetId) : undefined
  // En acciones y fondos, su moneda de cotizacion
  const currency = isCrypto ? cryptoCurrency : (investment?.currency ?? 'EUR')
  const unit = mode === 'amount' ? currencySymbol(currency) : isCrypto ? (crypto?.symbol ?? '') : 'títulos'
  const past = startDate < today()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const number = parseDecimal(value)
    if (!assetKey) return setError(new Error('Elige qué comprar o vender'))
    if (!(number > 0)) return setError(new Error(mode === 'amount' ? 'Indica el importe' : 'Indica la cantidad'))
    const feeValue = fee.trim() ? parseDecimal(fee) : null
    if (feeValue != null && !(feeValue >= 0)) return setError(new Error('La comisión no es válida'))
    setSaving(true)
    setError(undefined)
    const data = {
      cryptoAssetId: isCrypto ? assetId : null,
      investmentAssetId: isCrypto ? null : assetId,
      side,
      amount: mode === 'amount' ? number : null,
      quantity: mode === 'quantity' ? number : null,
      currency,
      fee: feeValue,
      platform: recurring?.platform ?? null,
      frequency: recurrence.frequency,
      startDate,
      endDate: recurrence.endDate || null,
      active,
      notes: recurring?.notes ?? null,
    }
    try {
      if (recurring) await investmentsApi.updateRecurring(recurring.id, data)
      else await investmentsApi.createRecurring(data)
      onSaved()
      onClose()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  async function remove() {
    if (!recurring || !confirm('¿Borrar esta operación recurrente? Las operaciones ya apuntadas se quedan.')) return
    setSaving(true)
    try {
      await investmentsApi.removeRecurring(recurring.id)
      onSaved()
      onClose()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  return (
    <Modal title={recurring ? 'Editar operación recurrente' : 'Nueva operación recurrente'} onClose={onClose}>
      {options.length === 0 ? (
        <p className="text-sm text-slate-400">Primero registra una operación de la cripto, acción o fondo: luego podrás programar sus compras o ventas.</p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <Field label="Qué">
            <Select aria-label="Qué" value={assetKey} onChange={setAssetKey} options={options} />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">Tipo</span>
              <Segmented<TradeSide>
                fullWidth
                value={side}
                onChange={setSide}
                options={[
                  { value: 'BUY', label: 'Compra' },
                  { value: 'SELL', label: 'Venta' },
                ]}
              />
            </div>
            <div>
              <span className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">Por</span>
              <Segmented<Mode>
                fullWidth
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'amount', label: 'Importe' },
                  { value: 'quantity', label: 'Cantidad' },
                ]}
              />
            </div>
          </div>

          <div className="flex items-end gap-3">
            <Field label={`${mode === 'amount' ? 'Importe' : 'Cantidad'} (${unit})`} className="flex-1">
              <input className={inputClass} inputMode="decimal" required placeholder={mode === 'amount' ? '100' : '0,01'} value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
            </Field>
            {isCrypto && <Segmented<Fiat> value={cryptoCurrency} onChange={setCryptoCurrency} options={fiatOptions} />}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Primera vez">
              <DatePicker aria-label="Primera vez" required value={startDate} onChange={setStartDate} />
            </Field>
            <Field label={`Comisión (${currencySymbol(currency)}) · opcional`}>
              <input className={inputClass} inputMode="decimal" placeholder="0,00" value={fee} onChange={(e) => setFee(e.target.value)} />
            </Field>
          </div>

          <RecurrenceFields value={recurrence} onChange={setRecurrence} startDate={startDate} />

          <p className="text-xs text-slate-500">
            Cada vez se apunta sola al precio de ese día{mode === 'amount' ? ', con los títulos que salgan por ese importe' : ''}.
            {past && ' Las fechas que ya han pasado se apuntan ahora, cada una al cierre de su día.'}
          </p>

          {recurring && (
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input type="checkbox" checked={!active} onChange={(e) => setActive(!e.target.checked)} className="size-4 accent-primary-400" />
              En pausa
              {recurring.lastError && !recurring.active && <span className="text-xs text-loss">({recurring.lastError})</span>}
            </label>
          )}

          <ErrorMessage error={error} />
          {recurring && (
            <Button variant="ghost" icon={Trash2} onClick={() => void remove()} disabled={saving} className="text-loss">
              Borrar
            </Button>
          )}
          <FormActions onCancel={onClose} saving={saving} />
        </form>
      )}
    </Modal>
  )
}
