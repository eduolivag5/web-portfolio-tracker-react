import { ArrowDownToLine, ArrowLeft, ArrowUpFromLine } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { investmentsApi } from '../../api/endpoints'
import type { InvestmentAsset, InvestmentTransaction, InvestmentTransactionType } from '../../api/types'
import { currencySymbol, parseDecimal, priceInput, toInput } from '../../lib/crypto'
import { investmentTypeLabels } from '../../lib/investments'
import { formatMoney, formatPrice, formatQuantity, today } from '../../lib/format'
import { inputClass } from '../../lib/styles'
import { DatePicker } from '../DatePicker'
import { ErrorMessage, Field, FormActions, IconButton, Segmented } from '../ui'
import { AssetLogo } from './AssetLogo'

const typeOptions: { value: InvestmentTransactionType; label: string; icon: typeof ArrowDownToLine }[] = [
  { value: 'BUY', label: 'Compra', icon: ArrowDownToLine },
  { value: 'SELL', label: 'Venta', icon: ArrowUpFromLine },
]

/** Compra o venta de una accion, ETF o fondo. Los importes van en su moneda de cotizacion. */
export function InvestmentOperationForm({
  asset,
  transaction,
  held,
  onBack,
  onSaved,
  onCancel,
}: {
  asset: InvestmentAsset
  transaction?: InvestmentTransaction
  /** Titulos que se tienen ahora. */
  held: number
  onBack?: () => void
  onSaved: () => void
  onCancel: () => void
}) {
  const [type, setType] = useState<InvestmentTransactionType>(transaction?.type ?? 'BUY')
  const [quantity, setQuantity] = useState(toInput(transaction?.quantity))
  const [price, setPrice] = useState(() => (transaction ? toInput(transaction.pricePerUnit) : priceInput(asset.currentPrice)))
  const [fee, setFee] = useState(toInput(transaction?.fee))
  const [date, setDate] = useState(transaction?.transactionDate ?? today())
  const [notes, setNotes] = useState(transaction?.notes ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()

  const qty = parseDecimal(quantity)
  const unitPrice = parseDecimal(price)
  const feeValue = fee.trim() ? parseDecimal(fee) : 0
  const currency = asset.currency
  // Al editar una venta, lo que habia antes de ella incluye sus propios titulos
  const available = held + (transaction?.type === 'SELL' ? (transaction.quantity ?? 0) : 0) - (transaction?.type === 'BUY' ? (transaction.quantity ?? 0) : 0)
  // Dividendos y splits antiguos se conservan como estan
  const options = transaction && !['BUY', 'SELL'].includes(transaction.type) ? [...typeOptions, { value: transaction.type, label: transaction.type === 'DIVIDEND' ? 'Dividendo' : 'Split', icon: ArrowDownToLine }] : typeOptions

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!(qty > 0)) return setError(new Error('Indica cuántos títulos'))
    if (!(unitPrice >= 0)) return setError(new Error('Indica el precio por título'))
    if (fee.trim() && !(feeValue >= 0)) return setError(new Error('La comisión no es válida'))
    setSaving(true)
    setError(undefined)
    const data = {
      assetId: asset.id,
      type,
      quantity: qty,
      pricePerUnit: unitPrice,
      grossAmount: null,
      fee: fee.trim() ? feeValue : null,
      tax: transaction?.tax ?? null,
      transactionDate: date,
      accountId: transaction?.accountId ?? null,
      notes: notes.trim() || null,
    }
    try {
      if (transaction) await investmentsApi.updateTransaction(transaction.id, data)
      else await investmentsApi.createTransaction(data)
      onSaved()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  const amount = qty > 0 && unitPrice >= 0 ? qty * unitPrice : null
  const net = amount == null ? null : type === 'BUY' ? amount + feeValue : amount - feeValue
  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex items-center gap-3">
        {onBack && <IconButton icon={ArrowLeft} label="Elegir otro valor" onClick={onBack} />}
        <AssetLogo symbol={asset.symbol} type={asset.type} className="size-10" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-white">{asset.name}</p>
          <p className="truncate text-xs text-slate-500 tabular-nums">
            {investmentTypeLabels[asset.type]} · {asset.symbol} · {asset.currentPrice != null ? `${formatPrice(asset.currentPrice, currency)} ahora` : 'sin precio'} · tienes {formatQuantity(held)}
          </p>
        </div>
      </div>

      <div>
        <span className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">Tipo</span>
        <Segmented<InvestmentTransactionType> fullWidth size="md" value={type} onChange={setType} options={options} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Títulos">
          <div className="relative">
            <input className={`${inputClass} ${type === 'SELL' && available > 0 ? 'pr-14' : ''}`} inputMode="decimal" required placeholder="10" value={quantity} onChange={(e) => setQuantity(e.target.value)} autoFocus />
            {type === 'SELL' && available > 0 && (
              <button
                type="button"
                onClick={() => setQuantity(toInput(available))}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md px-2 py-1 text-[11px] font-semibold text-primary-300 hover:bg-white/[0.06]"
              >
                Todo
              </button>
            )}
          </div>
        </Field>
        <Field label={`Precio por título (${currencySymbol(currency)})`}>
          <input className={inputClass} inputMode="decimal" required value={price} onChange={(e) => setPrice(e.target.value)} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Fecha">
          <DatePicker aria-label="Fecha" required max={today()} value={date} onChange={setDate} />
        </Field>
        <Field label={`Comisión (${currencySymbol(currency)}) · opcional`}>
          <input className={inputClass} inputMode="decimal" placeholder="0,00" value={fee} onChange={(e) => setFee(e.target.value)} />
        </Field>
      </div>
      <Field label="Notas">
        <input className={inputClass} maxLength={500} placeholder="Opcional" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {net != null && (
        <p className="text-sm text-slate-400">
          {type === 'BUY' ? 'Pagas' : 'Cobras'}: <span className="font-semibold text-white tabular-nums">{formatMoney(net, currency)}</span>
          {feeValue > 0 && <span className="text-slate-500"> (comisión incluida)</span>}
        </p>
      )}
      <ErrorMessage error={error} />
      <FormActions onCancel={onCancel} saving={saving} />
    </form>
  )
}
