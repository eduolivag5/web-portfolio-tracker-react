import { Wallet } from 'lucide-react'
import type { Exchange } from '../lib/exchanges'

/** Logo de un exchange en un circulo; sin exchange conocido, un icono de wallet. */
export function ExchangeLogo({ exchange, className = 'size-5' }: { exchange: Exchange | undefined; className?: string }) {
  if (!exchange) {
    return (
      <span className={`grid shrink-0 place-items-center rounded-full bg-white/[0.06] text-slate-400 ${className}`}>
        <Wallet className="size-[60%]" />
      </span>
    )
  }
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full ring-1 ring-white/10 ${className}`} style={{ backgroundColor: exchange.background }}>
      <img src={exchange.src} alt={exchange.name} className="object-contain" style={{ width: `${exchange.size}%`, height: `${exchange.size}%` }} draggable={false} />
    </span>
  )
}
