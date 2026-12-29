import type { Account } from '../api/types'
import { isOthersAccount, lockedAccountTypes } from '../lib/format'
import { AccountAvatar } from './AccountAvatar'

/**
 * Opciones de un desplegable de cuentas: de mayor a menor saldo, con las deudas al final. Con `onlySpendable` se
 * quitan las cuentas de dinero bloqueado (depositos, inversiones...) y las de otras personas (no son gastos ni ingresos
 * tuyos), salvo `keepId` (la que ya estuviera elegida). En los traspasos si salen: p. ej. la aportacion de otra persona.
 */
export function accountOptions(accounts: Account[], { onlySpendable = false, keepId }: { onlySpendable?: boolean; keepId?: number | null } = {}) {
  return accounts
    .filter(
      (a) =>
        (a.active || a.id === keepId) &&
        (!onlySpendable || a.id === keepId || (!lockedAccountTypes.includes(a.type) && !isOthersAccount(a))),
    )
    .sort((a, b) => (b.liability ? -b.currentBalance : b.currentBalance) - (a.liability ? -a.currentBalance : a.currentBalance))
    .map((a) => ({
      value: String(a.id),
      label: a.name,
      hint: isOthersAccount(a) ? 'De otra persona' : (a.institution ?? undefined),
      icon: <AccountAvatar account={a} className="size-5" iconClassName="size-3" />,
    }))
}
