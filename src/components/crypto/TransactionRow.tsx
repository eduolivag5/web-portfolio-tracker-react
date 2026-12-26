import { Pencil, Trash2 } from 'lucide-react'
import type { CryptoAsset, CryptoTransaction } from '../../api/types'
import { CryptoLogo } from '../CryptoLogo'
import { SwipeableRow } from '../SwipeableRow'
import { IconButton } from '../ui'
import { inflows, typeIcon } from '../../lib/crypto'
import { cryptoTransactionTypeLabels, formatDate, formatMoney, formatPrice, formatQuantity } from '../../lib/format'

export function TransactionRow({ transaction: t, asset, onEdit, onDelete }: { transaction: CryptoTransaction; asset?: CryptoAsset; onEdit: () => void; onDelete: () => void }) {
  const Icon = typeIcon[t.type]
  const inflow = inflows.includes(t.type)
  // Compras: dinero que sale; ventas: dinero que entra
  const fiatSign = t.type === 'BUY' ? '−' : t.type === 'SELL' ? '+' : ''
  return (
    <li className="-mx-3">
      {/* Movil: deslizar a la izquierda para editar o borrar (y tocar la fila para editar) */}
      <SwipeableRow
        onTap={onEdit}
        actions={[
          { key: 'edit', label: 'Editar', icon: Pencil, className: 'bg-primary-500 text-white', onClick: onEdit },
          { key: 'delete', label: 'Borrar', icon: Trash2, className: 'bg-loss text-white', onClick: onDelete },
        ]}
      >
    <div className="group flex items-center gap-4 rounded-2xl px-3 py-3 transition-colors hover:bg-white/[0.025]">
      <span className="relative">
        <CryptoLogo symbol={t.assetSymbol} cmcId={asset?.externalId} colorId={t.assetId} className="size-9" />
        <span className="absolute -right-1 -bottom-1 grid size-[18px] place-items-center rounded-full bg-[#0c111c] text-slate-300 ring-1 ring-white/10">
          <Icon className="size-2.5" strokeWidth={2.5} />
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-100">
          {cryptoTransactionTypeLabels[t.type]} · {inflow ? '+' : '−'}
          {formatQuantity(t.quantity)} {t.assetSymbol}
        </p>
        <p className="truncate text-xs text-slate-500">
          {formatDate(t.transactionDate.slice(0, 10))}
          {t.pricePerUnit != null && ` · ${formatPrice(t.pricePerUnit, t.fiatCurrency)}/u`}
          {t.fee != null && ` · comisión ${t.feeCurrency && t.feeCurrency.length === 3 && ['EUR', 'USD'].includes(t.feeCurrency) ? formatMoney(t.fee, t.feeCurrency) : `${formatQuantity(t.fee)} ${t.feeCurrency ?? ''}`}`}
          {t.platform && ` · ${t.platform}`}
        </p>
      </div>
      <span className={`text-right text-sm font-semibold tabular-nums ${t.type === 'SELL' ? 'text-gain' : 'text-white'}`}>
        {t.totalFiat != null ? `${fiatSign}${formatMoney(t.totalFiat, t.fiatCurrency)}` : '—'}
      </span>
      <div className="flex gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:hidden">
        <IconButton icon={Pencil} label="Editar" onClick={onEdit} />
        <IconButton icon={Trash2} label="Borrar" tone="danger" onClick={onDelete} />
      </div>
    </div>
      </SwipeableRow>
    </li>
  )
}
