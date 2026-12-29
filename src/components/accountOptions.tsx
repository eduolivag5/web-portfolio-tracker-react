import type { Account } from '../api/types'
import { lockedAccountTypes } from '../lib/format'
import { AccountAvatar } from './AccountAvatar'

/**
 * Opciones de un desplegable de cuentas: de mayor a menor saldo, con las deudas al final. Con `onlySpendable` se
 * quitan las cuentas de dinero bloqueado (depositos, inversiones...), salvo `keepId` (la que ya estuviera elegida).
 */
export function accountOptions(accounts: Account[], { onlySpendable = false, keepId }: { onlySpendable?: boolean; keepId?: number | null } = {}) {
  return accounts
    .filter((a) => (a.active || a.id === keepId) && (!onlySpendable || !lockedAccountTypes.includes(a.type) || a.id === keepId))
    .sort((a, b) => (b.liability ? -b.currentBalance : b.currentBalance) - (a.liability ? -a.currentBalance : a.currentBalance))
    .map((a) => ({
      value: String(a.id),
      label: a.name,
      hint: a.institution ?? undefined,
      icon: <AccountAvatar account={a} className="size-5" iconClassName="size-3" />,
    }))
}
