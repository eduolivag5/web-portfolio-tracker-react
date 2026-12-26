import type { AccountType } from '../api/types'
import { bankLogo } from '../lib/banks'
import { accountColor, accountTypeIcon, tint } from '../lib/theme'

/** Circulo de una cuenta: el logo de su banco si se reconoce, si no el icono de su tipo con su color. */
export function AccountAvatar({
  account,
  className = 'size-10',
  iconClassName = 'size-[18px]',
}: {
  account: { id?: number; name: string; institution?: string | null; type: AccountType }
  className?: string
  iconClassName?: string
}) {
  const logo = bankLogo(account.name, account.institution)
  if (logo) {
    return (
      <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full ring-1 ring-white/10 ${className}`} style={{ backgroundColor: logo.background }}>
        <img src={logo.src} alt={logo.name} className="object-contain" style={{ width: `${logo.size}%`, height: `${logo.size}%` }} draggable={false} />
      </span>
    )
  }
  const Icon = accountTypeIcon[account.type]
  const color = account.id != null ? accountColor(account.id) : '#8fb4ff'
  return (
    <span className={`grid shrink-0 place-items-center rounded-full ${className}`} style={{ backgroundColor: tint(color, 0.14), color }}>
      <Icon className={iconClassName} />
    </span>
  )
}
