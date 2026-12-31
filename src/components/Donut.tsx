import type { ReactNode } from 'react'

export interface DonutSlice {
  key: string
  label: string
  value: number
  color: string
}

/** Donut grueso en SVG: un arco por parte, con un pequeño hueco entre ellos y el contenido en el centro. */
export function Donut({ slices, total, children }: { slices: DonutSlice[]; total: number; children: ReactNode }) {
  const r = 42
  const circumference = 2 * Math.PI * r
  const gap = slices.length > 1 ? 3 : 0
  let offset = 0
  return (
    <div className="relative size-64 shrink-0 sm:size-72">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="9" />
        {total > 0 &&
          slices.map((x) => {
            const length = (x.value / total) * circumference
            const arc = (
              <circle
                key={x.key}
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke={x.color}
                strokeWidth="9"
                strokeDasharray={`${Math.max(0.01, length - gap)} ${circumference}`}
                strokeDashoffset={-offset}
                className="transition-[stroke-dasharray,stroke-dashoffset] duration-700 ease-smooth"
              />
            )
            offset += length
            return arc
          })}
      </svg>
      {/* El contenido va dentro del hueco (75 % del diametro), con margen para no tocar el aro */}
      <div className="@container absolute inset-[16%] grid place-content-center justify-items-center text-center">{children}</div>
    </div>
  )
}

/**
 * Importe del centro del donut: la letra se ajusta a su largo para que quepa siempre en el hueco. Necesita el
 * contenedor del centro (`@container`) que pone Donut.
 */
export function DonutAmount({ text, className = 'text-white' }: { text: string; className?: string }) {
  return (
    <p
      className={`mt-0.5 max-w-full font-semibold tracking-tight whitespace-nowrap tabular-nums ${className}`}
      style={{ fontSize: `min(2.25rem, ${(100 / (text.length * 0.6)).toFixed(1)}cqw)` }}
    >
      {text}
    </p>
  )
}
