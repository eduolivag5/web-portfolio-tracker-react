import { useId } from 'react'

/** Logo de la app: tres barras que crecen sobre un cuadrado azul (igual que public/favicon.svg). */
export function AppLogo({ className = 'size-9' }: { className?: string }) {
  const gradientId = useId()
  return (
    <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} role="img" aria-label="Mis finanzas">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#8eaaff" />
          <stop offset="1" stopColor="#3457f0" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${gradientId})`} />
      <rect x="7.5" y="17" width="4.5" height="8" rx="2.25" fill="#060912" fillOpacity={0.55} />
      <rect x="13.75" y="12.5" width="4.5" height="12.5" rx="2.25" fill="#060912" fillOpacity={0.78} />
      <rect x="20" y="7" width="4.5" height="18" rx="2.25" fill="#060912" />
    </svg>
  )
}
