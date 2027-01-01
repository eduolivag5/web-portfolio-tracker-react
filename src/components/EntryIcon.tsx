import { ArrowLeftRight } from 'lucide-react'
import type { Entry } from '../lib/recurringEntries'
import { categoryColor, tint } from '../lib/theme'
import CategoryIcon from './CategoryIcon'
import { MerchantAvatar } from './MerchantAvatar'

/** Icono de un cobro o pago previsto: el logo de la marca, el icono de su categoria o el de traspaso. */
export function EntryIcon({ entry, className = 'size-5', small = false }: { entry: Entry; className?: string; small?: boolean }) {
  if (entry.logo) return <MerchantAvatar logo={entry.logo} className={className} textClassName={small ? 'text-[8px] leading-none' : 'text-[10px]'} />
  if (entry.tone === 'transfer') {
    return (
      <span className={`grid shrink-0 place-items-center rounded-full bg-primary-400/15 text-primary-300 ${className}`}>
        <ArrowLeftRight className="size-[60%]" />
      </span>
    )
  }
  const color = entry.category ? categoryColor(entry.category) : '#64748b'
  return (
    <span className={`grid shrink-0 place-items-center rounded-full ${className}`} style={{ backgroundColor: tint(color, 0.22), color }}>
      <CategoryIcon name={entry.category?.name ?? null} className="size-[60%]" strokeWidth={2.25} />
    </span>
  )
}
