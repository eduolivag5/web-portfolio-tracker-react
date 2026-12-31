import { Pause, Repeat } from 'lucide-react'
import type { RecurringInvestment } from '../../api/types'
import { formatDate, formatMoney, formatQuantity, frequencyLabels } from '../../lib/format'
import { CryptoLogo } from '../CryptoLogo'
import { AssetLogo } from './AssetLogo'

/** Compras y ventas recurrentes: que, cuanto, cada cuanto y la proxima fecha (o por que estan paradas). */
export function RecurringInvestmentList({ items, onEdit }: { items: RecurringInvestment[]; onEdit: (r: RecurringInvestment) => void }) {
  if (items.length === 0) {
    return (
      <p className="flex items-center gap-2 py-2 text-sm text-slate-500">
        <Repeat className="size-4" />
        Programa compras o ventas periódicas (por ejemplo, 100 € al mes en un fondo) y se apuntarán solas.
      </p>
    )
  }
  return (
    <ul className="border-t border-white/[0.05]">
      {items.map((r) => {
        const what = r.amount != null ? formatMoney(r.amount, r.currency) : `${formatQuantity(r.quantity ?? 0)} ${r.assetType === 'CRYPTO' ? r.symbol : 'títulos'}`
        const status = !r.active
          ? r.lastError
            ? `En pausa: ${r.lastError}`
            : 'En pausa'
          : r.nextDate
            ? `Próxima el ${formatDate(r.nextDate)}`
            : 'Terminada'
        return (
          <li key={r.id} className="-mx-3">
            <button type="button" onClick={() => onEdit(r)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/[0.025]">
              {r.assetType === 'CRYPTO' ? (
                <CryptoLogo symbol={r.symbol} cmcId={r.externalId} colorId={r.cryptoAssetId ?? undefined} className="size-7" />
              ) : (
                <AssetLogo symbol={r.symbol} type={r.assetType} className="size-7" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-100">
                  {r.side === 'BUY' ? 'Compra' : 'Venta'} de {what} · {r.name}
                </p>
                <p className={`truncate text-xs ${r.active ? 'text-slate-500' : 'text-amber-300/90'}`}>
                  {frequencyLabels[r.frequency]} · {status}
                </p>
              </div>
              {!r.active && <Pause className="size-4 shrink-0 text-amber-300/80" />}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
