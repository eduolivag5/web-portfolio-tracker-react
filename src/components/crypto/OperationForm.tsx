import { ArrowLeft } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { cryptoApi } from '../../api/endpoints'
import type { CryptoTransaction, CryptoTransactionType } from '../../api/types'
import { CryptoLogo } from '../CryptoLogo'
import { DatePicker } from '../DatePicker'
import { ExchangeLogo } from '../ExchangeLogo'
import { Select } from '../Select'
import { ErrorMessage, Field, FormActions, IconButton, Segmented } from '../ui'
import {
  convertPrice,
  currencySymbol,
  fiatOptions,
  inflows,
  outflows,
  parseDecimal,
  priced,
  priceInput,
  readFiat,
  selectableTypes,
  toInput,
  typeIcon,
  type CoinTarget,
  type Fiat,
} from '../../lib/crypto'
import { exchanges, findExchange } from '../../lib/exchanges'
import { cryptoTransactionTypeLabels, formatMoney, formatPrice, formatQuantity, today } from '../../lib/format'
import { inputClass } from '../../lib/styles'

export function OperationForm({
  target,
  transaction,
  held,
  usdRate,
  onBack,
  onSaved,
  onCancel,
}: {
  target: CoinTarget
  transaction?: CryptoTransaction
  /** Cantidad que se tiene ahora de la moneda. */
  held: number
  usdRate: number | null
  onBack?: () => void
  onSaved: () => void
  onCancel: () => void
}) {
  const [type, setType] = useState<CryptoTransactionType>(transaction?.type ?? 'BUY')
  const [quantity, setQuantity] = useState(toInput(transaction?.quantity))
  const [fiat, setFiat] = useState<Fiat>(() => (transaction ? (transaction.fiatCurrency === 'USD' ? 'USD' : 'EUR') : readFiat('crypto.fiat')))
  // En una operacion nueva se propone el precio actual (en USD), pasado a la divisa elegida mientras no se cambie a mano
  const suggestedPrice = (f: Fiat) => (target.currentPrice == null ? null : convertPrice(target.currentPrice, target.priceCurrency, f, usdRate))
  const [price, setPrice] = useState(() => (transaction ? toInput(transaction.pricePerUnit) : priceInput(suggestedPrice(fiat))))
  const [priceEdited, setPriceEdited] = useState(transaction != null)
  const [fee, setFee] = useState(toInput(transaction?.fee))
  const [date, setDate] = useState(transaction?.transactionDate.slice(0, 10) ?? today())
  // Nombre de un exchange conocido tal cual esta en la lista ("bitunix" → "BitUnix"); si no, el texto guardado
  const [platform, setPlatform] = useState(findExchange(transaction?.platform)?.name ?? transaction?.platform ?? '')
  const [notes, setNotes] = useState(transaction?.notes ?? '')
  // Si se crea la moneda pero falla la operacion, al reintentar se reutiliza
  const [assetId, setAssetId] = useState<number | undefined>(target.assetId)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()

  // Solo compra y venta; al editar una operacion antigua de otro tipo se mantiene su tipo como opcion
  const typeOptions = transaction && !selectableTypes.includes(transaction.type) ? [...selectableTypes, transaction.type] : selectableTypes
  const needsPrice = priced.includes(type)
  const isOutflow = outflows.includes(type)
  // La comision va en la divisa de la operacion, salvo si ya estaba en una cripto (BNB, la propia moneda...)
  const feeCurrency = transaction?.feeCurrency && !['EUR', 'USD'].includes(transaction.feeCurrency) ? transaction.feeCurrency : fiat
  const qty = parseDecimal(quantity)
  const unitPrice = parseDecimal(price)
  const feeValue = fee.trim() ? parseDecimal(fee) : 0
  // Al editar una salida, lo que habia antes de ella incluye su propia cantidad
  const available = held + (transaction && outflows.includes(transaction.type) ? transaction.quantity : 0) - (transaction && inflows.includes(transaction.type) ? transaction.quantity : 0)

  function changeFiat(value: Fiat) {
    setFiat(value)
    if (!priceEdited) setPrice(priceInput(suggestedPrice(value)))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!(qty > 0)) return setError(new Error('Indica una cantidad mayor que 0'))
    if (needsPrice && !(unitPrice >= 0)) return setError(new Error('Indica el precio por unidad'))
    if (fee.trim() && !(feeValue >= 0)) return setError(new Error('La comisión no es válida'))
    localStorage.setItem('crypto.fiat', fiat)
    setSaving(true)
    setError(undefined)
    // Al editar se conserva la hora original si no cambia el dia
    const transactionDate = transaction && transaction.transactionDate.startsWith(date) ? transaction.transactionDate : `${date}T12:00:00`
    try {
      let id = assetId
      if (id == null) {
        const asset = await cryptoApi.createAsset({
          symbol: target.symbol,
          name: target.name,
          externalId: target.cmcId,
          currentPrice: target.currentPrice,
          priceCurrency: target.priceCurrency,
        })
        id = asset.id
        setAssetId(id)
      }
      const data = {
        assetId: id,
        type,
        quantity: qty,
        pricePerUnit: needsPrice ? unitPrice : null,
        fiatCurrency: fiat,
        fee: fee.trim() ? feeValue : null,
        feeCurrency: fee.trim() ? feeCurrency : null,
        transactionDate,
        platform: platform.trim() || null,
        txHash: transaction?.txHash ?? null,
        notes: notes.trim() || null,
      }
      if (transaction) await cryptoApi.updateTransaction(transaction.id, data)
      else await cryptoApi.createTransaction(data)
      onSaved()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  const fiatSymbol = currencySymbol(fiat)
  const amount = needsPrice && qty > 0 && unitPrice >= 0 ? qty * unitPrice : null
  const net = amount == null ? null : type === 'BUY' ? amount + (feeCurrency === fiat ? feeValue : 0) : amount - (feeCurrency === fiat ? feeValue : 0)
  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex items-center gap-3">
        {onBack && <IconButton icon={ArrowLeft} label="Elegir otra moneda" onClick={onBack} />}
        <CryptoLogo symbol={target.symbol} cmcId={target.cmcId} colorId={target.assetId} className="size-10" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-white">
            {target.name} <span className="font-medium text-slate-500">{target.symbol}</span>
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {target.currentPrice != null ? `${formatPrice(target.currentPrice, target.priceCurrency)} ahora` : 'Sin precio'}
            {target.assetId != null ? ` · tienes ${formatQuantity(held)}` : ' · moneda nueva'}
          </p>
        </div>
      </div>

      <div>
        <span className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">Tipo</span>
        <Segmented<CryptoTransactionType>
          fullWidth
          size="md"
          value={type}
          onChange={setType}
          options={typeOptions.map((t) => ({ value: t, label: cryptoTransactionTypeLabels[t], icon: typeIcon[t] }))}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">{needsPrice ? 'Moneda del precio' : 'Moneda de la comisión'}</span>
        <Segmented<Fiat> value={fiat} onChange={changeFiat} options={fiatOptions} />
      </div>

      <div className={needsPrice ? 'grid grid-cols-2 gap-3' : ''}>
        <Field label={`Cantidad (${target.symbol})`}>
          <div className="relative">
            <input className={`${inputClass} ${isOutflow && available > 0 ? 'pr-14' : ''}`} inputMode="decimal" required placeholder="0,0425" value={quantity} onChange={(e) => setQuantity(e.target.value)} autoFocus />
            {isOutflow && available > 0 && (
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
        {needsPrice && (
          <Field label={`Precio por unidad (${fiatSymbol})`}>
            <input
              className={inputClass}
              inputMode="decimal"
              required
              value={price}
              onChange={(e) => {
                setPrice(e.target.value)
                setPriceEdited(true)
              }}
            />
          </Field>
        )}
      </div>
      {isOutflow && qty > available + 1e-12 && (
        <p className="-mt-2 text-xs text-amber-300">Ahora tienes {formatQuantity(available)} {target.symbol}: no puedes {type === 'SELL' ? 'vender' : 'sacar'} más.</p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Fecha">
          <DatePicker aria-label="Fecha" required max={today()} value={date} onChange={setDate} />
        </Field>
        <Field label={`Comisión (${currencySymbol(feeCurrency)}) · opcional`}>
          <input className={inputClass} inputMode="decimal" placeholder="0,00" value={fee} onChange={(e) => setFee(e.target.value)} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Exchange o wallet">
          <Select
            aria-label="Exchange o wallet"
            value={platform}
            onChange={setPlatform}
            options={[
              { value: '', label: 'Sin indicar', icon: <ExchangeLogo exchange={undefined} /> },
              ...exchanges.map((e) => ({ value: e.name, label: e.name, icon: <ExchangeLogo exchange={e} /> })),
              // Una operacion antigua con otro exchange escrito a mano lo conserva como opcion
              ...(platform && !findExchange(platform) ? [{ value: platform, label: platform, icon: <ExchangeLogo exchange={undefined} /> }] : []),
            ]}
          />
        </Field>
        <Field label="Notas">
          <input className={inputClass} maxLength={500} placeholder="Opcional" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
      {net != null && (
        <p className="text-sm text-slate-400">
          {type === 'BUY' ? 'Pagas' : 'Cobras'}: <span className="font-semibold text-white tabular-nums">{formatMoney(net, fiat)}</span>
          {feeValue > 0 && feeCurrency === fiat && <span className="text-slate-500"> (comisión incluida)</span>}
        </p>
      )}
      <ErrorMessage error={error} />
      <FormActions onCancel={onCancel} saving={saving} />
    </form>
  )
}
