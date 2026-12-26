import { useState } from 'react'
import { cmcLogoUrl } from '../lib/coinColor'
import { accountColor, tint } from '../lib/theme'

/** Logo de una cripto; si no tiene id de CoinMarketCap o la imagen no carga, sus iniciales sobre su color. */
export function CryptoLogo({
  symbol,
  cmcId,
  colorId,
  className = 'size-10',
}: {
  symbol: string
  cmcId?: string | null
  /** Id para el color de respaldo (el del activo). */
  colorId?: number
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const src = failed ? null : cmcLogoUrl(cmcId)
  if (src) {
    return (
      <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-white/[0.04] ring-1 ring-white/10 ${className}`}>
        <img src={src} alt={symbol} className="size-full object-cover" loading="lazy" draggable={false} onError={() => setFailed(true)} />
      </span>
    )
  }
  const color = colorId != null ? accountColor(colorId) : '#8fb4ff'
  return (
    <span className={`grid shrink-0 place-items-center rounded-full text-[10px] font-bold tracking-tight ${className}`} style={{ backgroundColor: tint(color, 0.16), color }}>
      {symbol.slice(0, 4)}
    </span>
  )
}
