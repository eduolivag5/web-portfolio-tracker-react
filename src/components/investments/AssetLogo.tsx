import type { InvestmentAssetType } from '../../api/types'
import { investmentTypeColor } from '../../lib/investments'
import { tint } from '../../lib/theme'

/** Logo de una accion, ETF o fondo: sus iniciales sobre el color de su tipo. */
export function AssetLogo({ symbol, type, className = 'size-10' }: { symbol: string; type: InvestmentAssetType; className?: string }) {
  const color = investmentTypeColor[type]
  // Sin el sufijo de la bolsa (SAN.MC -> SAN) ni los prefijos de los fondos de Yahoo (0P00000RQC -> RQC)
  const base = symbol.split('.')[0]
  const label = base.startsWith('0P') ? base.slice(-3) : base.slice(0, 4)
  return (
    <span className={`grid shrink-0 place-items-center rounded-full text-[10px] font-bold tracking-tight ${className}`} style={{ backgroundColor: tint(color, 0.16), color }}>
      {label}
    </span>
  )
}
