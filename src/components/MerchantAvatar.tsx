import { useState } from 'react'
import { logoForeground, type MerchantLogo } from '../lib/merchants'

/** Circulo con el logo de una marca (o sus iniciales) sobre su color. */
export function MerchantAvatar({
  logo,
  className = 'size-10',
  textClassName,
}: {
  logo: MerchantLogo
  className?: string
  /** Tamaño de las iniciales (en circulos pequeños hay que bajarlo). */
  textClassName?: string
}) {
  const fg = logoForeground(logo)
  // Imagen de public/logos; si no carga, se queda lo de siempre (logo dibujado o iniciales)
  const [failed, setFailed] = useState<string | null>(null)
  if (logo.image && failed !== logo.image) {
    return (
      <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-white ring-1 ring-white/10 ${className}`} title={logo.name}>
        <img src={logo.image} alt={logo.name} loading="lazy" decoding="async" className="size-full object-cover" onError={() => setFailed(logo.image!)} />
      </span>
    )
  }
  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full ring-1 ring-white/10 ${className}`}
      style={{ backgroundColor: logo.bg, color: fg }}
      title={logo.name}
    >
      {logo.parts ? (
        <svg viewBox="0 0 24 24" className="size-[58%]" role="img" aria-label={logo.name}>
          {logo.parts.map((part) => (
            <path key={part.d} d={part.d} fill={part.fill} />
          ))}
        </svg>
      ) : logo.path ? (
        <svg viewBox="0 0 24 24" className="size-[52%]" fill="currentColor" role="img" aria-label={logo.name}>
          <path d={logo.path} />
        </svg>
      ) : (
        <span aria-label={logo.name} className={`font-bold tracking-tight ${textClassName ?? ((logo.text?.length ?? 1) > 2 ? 'text-[9px]' : 'text-sm')}`}>
          {logo.text}
        </span>
      )}
    </span>
  )
}
