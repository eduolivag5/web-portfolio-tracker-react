import { History, Pencil, Plus, Trash2, UserRound, Wallet } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { accountsApi } from '../api/endpoints'
import type { Account, AccountRequest, AccountType, Frequency } from '../api/types'
import { AccountAvatar } from '../components/AccountAvatar'
import { AllocationBar } from '../components/charts'
import { DatePicker } from '../components/DatePicker'
import { Select } from '../components/Select'
import { SwipeableRow } from '../components/SwipeableRow'
import { BigNumber, Button, EmptyState, ErrorMessage, Field, FormActions, IconButton, LoadingRows, Modal, PageHeader, Section } from '../components/ui'
import { useApi } from '../hooks/useApi'
import {
  accountTypeLabels,
  addToDate,
  basicAccountTypes,
  depositInterest,
  formatDate,
  formatMoney,
  formatPercent,
  frequencyLabels,
  isOthersAccount,
  isPartlyOwned,
  optionalRateAccountTypes,
  ownedBalance,
  ratedAccountTypes,
  today,
} from '../lib/format'
import { inputClass } from '../lib/styles'
import { accountBrandColors } from '../lib/banks'
import { accountTypeIcon } from '../lib/theme'

export default function Accounts() {
  const accounts = useApi(['accounts', { onlyActive: false }], () => accountsApi.list())
  const total = useApi(['accounts', 'total'], () => accountsApi.totalBalance())
  const [editing, setEditing] = useState<Account | 'new' | null>(null)
  const [recording, setRecording] = useState<Account | null>(null)
  const [actionError, setActionError] = useState<unknown>()

  function reload() {
    accounts.reload()
    total.reload()
  }

  async function handleDelete(a: Account) {
    if (!confirm(`¿Eliminar la cuenta "${a.name}"? Sus movimientos se conservan, sin cuenta asociada.`)) return
    try {
      await accountsApi.remove(a.id)
      reload()
    } catch (err) {
      setActionError(err)
    }
  }

  // De mayor a menor saldo tuyo. En las compartidas cuenta solo tu parte
  const list = [...(accounts.data ?? [])].sort((a, b) => ownedBalance(b) - ownedBalance(a))
  // Las cuentas de otras personas (tu parte 0 %) salen al final y apagadas, pero no suman en el total
  const others = list.filter((a) => a.active && isOthersAccount(a))
  const mine = list.filter((a) => a.active && !isOthersAccount(a))
  // Orden: las que tienen saldo; despues, apagadas, las vacias y las de otras personas
  const rows = [...mine.filter((a) => !isDimmed(a)), ...mine.filter(isDimmed), ...others]
  // Color de cada cuenta: el de su banco (en tonos distintos si hay varias del mismo) o uno de la paleta
  const colors = accountBrandColors(list)
  const inactive = list.filter((a) => !a.active)
  // (si quedara alguna cuenta antigua de deuda, resta)
  const mineTotal = mine.reduce((sum, a) => sum + (a.liability ? -ownedBalance(a) : ownedBalance(a)), 0)
  const positive = mine.filter((a) => !a.liability && ownedBalance(a) > 0)

  const rowProps = { onEdit: (a: Account) => setEditing(a), onRecord: (a: Account) => setRecording(a), onDelete: handleDelete }

  return (
    <>
      <PageHeader
        eyebrow="Patrimonio"
        title="Cuentas"
        fab={{ label: 'Nueva cuenta', onClick: () => setEditing('new') }}
        actions={
          <Button icon={Plus} onClick={() => setEditing('new')}>
            Nueva cuenta
          </Button>
        }
      />

      <div className="mb-10 animate-rise">
        <p className="text-xs font-semibold tracking-[0.16em] text-slate-500 uppercase">Saldo total</p>
        <BigNumber value={total.data ? formatMoney(total.data.totalBalance) : total.error ? '—' : undefined} />
      </div>


      {actionError != null && (
        <div className="mb-6">
          <ErrorMessage error={actionError} />
        </div>
      )}

      {accounts.loading && !accounts.data ? (
        <LoadingRows rows={5} avatar="size-10" />
      ) : accounts.error ? (
        <ErrorMessage error={accounts.error} />
      ) : list.length === 0 ? (
        <EmptyState title="Aún no tienes cuentas" icon={Wallet}>
          Crea una para asignarle movimientos.
        </EmptyState>
      ) : (
        <div className="space-y-10">
          {positive.length > 0 && (
            <Section title="Reparto del saldo">
              <AllocationBar
                items={positive.map((a) => ({ key: String(a.id), name: a.name, value: ownedBalance(a), color: colors.get(a.id) ?? '#8fb4ff' }))}
              />
            </Section>
          )}

          <Section title="Cuentas" subtitle={`${mine.length} · ${formatMoney(mineTotal)}`}>
            <AccountTable accounts={rows} total={mineTotal} colors={colors} {...rowProps} />
            <button
              type="button"
              onClick={() => setEditing('new')}
              className="mt-2 inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-slate-500 transition-colors hover:bg-white/[0.04] hover:text-primary-300"
            >
              <Plus className="size-4" /> Añadir cuenta
            </button>
          </Section>

          {inactive.length > 0 && (
            <Section title="Inactivas">
              <div className="opacity-60">
                <AccountTable accounts={inactive} colors={colors} {...rowProps} />
              </div>
            </Section>
          )}
        </div>
      )}

      {recording && (
        <Modal title={`Registrar saldo · ${recording.name}`} onClose={() => setRecording(null)}>
          <BalanceForm
            account={recording}
            onCancel={() => setRecording(null)}
            onSaved={() => {
              setRecording(null)
              reload()
            }}
          />
        </Modal>
      )}

      {editing && (
        <Modal title={editing === 'new' ? 'Nueva cuenta' : 'Editar cuenta'} onClose={() => setEditing(null)}>
          <AccountForm
            account={editing === 'new' ? undefined : editing}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null)
              reload()
            }}
          />
        </Modal>
      )}
    </>
  )
}

function AccountTable({
  accounts,
  total,
  colors,
  onEdit,
  onRecord,
  onDelete,
}: {
  accounts: Account[]
  /** Si se indica, se muestra el peso de cada cuenta sobre este total. */
  total?: number
  colors: Map<number, string>
  onEdit: (a: Account) => void
  onRecord: (a: Account) => void
  onDelete: (a: Account) => void
}) {
  if (accounts.length === 0) return <p className="py-4 text-sm text-slate-500">Ninguna.</p>
  return (
    <ul>
      {accounts.map((a) => {
        const color = colors.get(a.id) ?? '#8fb4ff'
        const foreign = isOthersAccount(a)
        const share = total && !isDimmed(a) ? (ownedBalance(a) / total) * 100 : null
        return (
          // Vacia o de otra persona: algo apagada (no te afecta), pero se puede seguir editando
          <li key={a.id} className={`-mx-3 ${isDimmed(a) ? 'opacity-65 transition-opacity hover:opacity-100' : ''}`}>
            {/* Movil: deslizar a la izquierda para registrar saldo, editar o borrar (y tocar la fila para editar) */}
            <SwipeableRow
              onTap={() => onEdit(a)}
              actions={[
                { key: 'record', label: 'Saldo', icon: History, className: 'bg-gain text-white', onClick: () => onRecord(a) },
                { key: 'edit', label: 'Editar', icon: Pencil, className: 'bg-primary-500 text-white', onClick: () => onEdit(a) },
                { key: 'delete', label: 'Borrar', icon: Trash2, className: 'bg-loss text-white', onClick: () => onDelete(a) },
              ]}
            >
          <div className="group grid grid-cols-[2.5rem_minmax(0,1fr)_auto_6.75rem] items-center gap-x-4 rounded-2xl px-3 py-3.5 transition-colors hover:bg-white/[0.025] sm:grid-cols-[2.5rem_minmax(0,1.4fr)_minmax(0,1fr)_10rem_8rem_6.75rem] pointer-coarse:grid-cols-[2.5rem_minmax(0,1fr)_auto] sm:pointer-coarse:grid-cols-[2.5rem_minmax(0,1.4fr)_minmax(0,1fr)_10rem_8rem]">
            <AccountAvatar account={a} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-100">{a.name}</p>
              <p className="truncate text-xs text-slate-500">
                {a.institution ?? 'Sin entidad'}
                {a.annualInterestRate != null && a.annualInterestRate > 0 && <span className="text-primary-300"> · {formatRate(a.annualInterestRate)} anual</span>}
              </p>
            </div>
            <div className="hidden min-w-0 sm:block">
              <p className="truncate text-sm text-slate-400">{accountTypeLabels[a.type]}</p>
              {a.type === 'DEPOSIT' && a.maturityDate && <DepositInfo account={a} />}
            </div>
            <div className="hidden items-center gap-2 sm:flex">
              {share !== null && (
                <>
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
                    <div className="h-full rounded-full" style={{ width: `${Math.max(0, share)}%`, backgroundColor: color }} />
                  </div>
                  <span className="w-9 text-right text-xs text-slate-500 tabular-nums">{Math.round(share)}%</span>
                </>
              )}
            </div>
            <div className="text-right">
              {foreign ? (
                // Su saldo no se sigue (los traspasos que salen la dejarian en negativo): solo se indica que no es tuya
                <p className="flex items-center justify-end gap-1.5 text-xs whitespace-nowrap text-slate-500">
                  <UserRound className="size-3.5" /> No es tuya
                </p>
              ) : (
              <p className="text-sm font-semibold text-white tabular-nums">
                {a.liability && '−'}
                {formatMoney(ownedBalance(a), a.currency)}
              </p>
              )}
              {/* Compartida: se ve tu parte y, debajo, de cuanto es */}
              {isPartlyOwned(a) && (
                <p className="text-xs whitespace-nowrap text-slate-500 tabular-nums">
                  {formatPercent(a.ownershipPercent!)} de {formatMoney(a.currentBalance, a.currency)}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:hidden">
              <IconButton icon={History} label="Registrar saldo" onClick={() => onRecord(a)} />
              <IconButton icon={Pencil} label="Editar" onClick={() => onEdit(a)} />
              <IconButton icon={Trash2} label="Borrar" tone="danger" onClick={() => onDelete(a)} />
            </div>
          </div>
            </SwipeableRow>
          </li>
        )
      })}
    </ul>
  )
}

/** Cuenta que no te afecta ahora: sin saldo o de otra persona. Se muestra mas apagada y al final de su grupo. */
function isDimmed(a: Account): boolean {
  return isOthersAccount(a) || a.currentBalance === 0
}

/** Vencimiento de un deposito e intereses que se cobraran al final. */
function DepositInfo({ account: a }: { account: Account }) {
  const maturity = a.maturityDate!
  const matured = maturity <= today()
  const interest = a.annualInterestRate && a.openingDate ? depositInterest(a.initialAmount ?? a.currentBalance, a.annualInterestRate, a.openingDate, maturity) : null
  return (
    <p className="truncate text-xs text-slate-500">
      {matured ? 'Venció' : 'Vence'} el {formatDate(maturity)}
      {interest !== null && !matured && <span className="text-income-text"> · +{formatMoney(interest, a.currency)}</span>}
    </p>
  )
}

/** Plazos habituales de un deposito, en meses. */
const depositTerms = [3, 6, 12, 18, 24, 36]

/** Frecuencias de pago de intereses que se ofrecen en un deposito ('' = al vencimiento). */
const depositFrequencies: Frequency[] = ['MONTHLY', 'QUARTERLY', 'SEMIANNUAL', 'ANNUAL']

function AccountForm({ account, onSaved, onCancel }: { account?: Account; onSaved: () => void; onCancel: () => void }) {
  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState<AccountType>(account?.type ?? 'CHECKING')
  const [institution, setInstitution] = useState(account?.institution ?? '')
  const [balance, setBalance] = useState(account ? String(account.currentBalance) : '')
  const [active, setActive] = useState(account?.active ?? true)
  const [rate, setRate] = useState(account?.annualInterestRate != null ? String(account.annualInterestRate).replace('.', ',') : '')
  const [openingDate, setOpeningDate] = useState(account?.openingDate ?? today())
  const [maturityDate, setMaturityDate] = useState(account?.maturityDate ?? '')
  const [frequency, setFrequency] = useState<Frequency | ''>(account?.interestFrequency ?? '')
  const [ownership, setOwnership] = useState(account?.ownershipPercent ?? 100)
  // Tarjeta de Cartera (Apple Pay): plegada salvo que ya tenga una
  const [walletCard, setWalletCard] = useState(account?.walletCardName ?? '')
  const [walletOpen, setWalletOpen] = useState(Boolean(account?.walletCardName))
  // En las compartidas se pide siempre; en el resto, solo si se indica que la cuenta no es solo tuya
  const [shareOpen, setShareOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()

  // Si la cuenta es de un tipo avanzado (deposito, prestamo...), se mantiene en la lista
  const types = account && !basicAccountTypes.includes(account.type) ? [...basicAccountTypes, account.type] : basicAccountTypes
  const needsRate = ratedAccountTypes.includes(type)
  const showRate = needsRate || optionalRateAccountTypes.includes(type)
  const isDeposit = type === 'DEPOSIT'
  const rateNumber = Number(rate.replace(',', '.'))
  const balanceNumber = Number(balance.replace(',', '.'))
  // Si la cuenta ya tenia otra frecuencia (semanal...), se mantiene en el desplegable
  const frequencies = frequency && !depositFrequencies.includes(frequency) ? [...depositFrequencies, frequency] : depositFrequencies
  const showOwnership = type === 'SHARED' || shareOpen || ownership < 100
  const ownershipNumber = showOwnership ? ownership : 100
  const othersAccount = ownershipNumber === 0
  // Solo las cuentas con las que pagas pueden tener tarjeta en Cartera
  const canHaveWalletCard = !othersAccount && !isDeposit
  const ownedPreview = ownershipNumber > 0 && ownershipNumber < 100 && balanceNumber ? (balanceNumber * ownershipNumber) / 100 : null
  const interestPreview =
    isDeposit && rateNumber > 0 && balanceNumber > 0 && openingDate && maturityDate > openingDate
      ? depositInterest(account?.initialAmount ?? balanceNumber, rateNumber, openingDate, maturityDate)
      : null

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(undefined)
    const data: AccountRequest = {
      // PUT sustituye todos los datos: se conservan los campos que este formulario no edita
      ...(account ?? {}),
      name: name.trim(),
      type,
      institution: institution.trim() || null,
      currentBalance: Number(balance.replace(',', '.') || 0),
      active,
      annualInterestRate: showRate ? (rate.trim() ? Number(rate.replace(',', '.')) : needsRate ? 0 : null) : (account?.annualInterestRate ?? null),
      ...(isDeposit && { openingDate: openingDate || null, maturityDate: maturityDate || null, interestFrequency: frequency || null }),
      ownershipPercent: ownershipNumber,
      walletCardName: canHaveWalletCard ? walletCard.trim() || null : null,
    }
    try {
      if (account) await accountsApi.update(account.id, data)
      else await accountsApi.create(data)
      onSaved()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <span className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">Tipo</span>
        <div className="grid grid-cols-4 gap-2">
          {types.map((t) => {
            const Icon = accountTypeIcon[t]
            const selected = type === t
            return (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`flex flex-col items-center gap-1.5 rounded-2xl px-1 py-3 text-[11px] leading-tight font-medium transition-all ${
                  selected ? 'bg-primary-400/12 text-primary-200 ring-1 ring-primary-400/50' : 'text-slate-400 ring-1 ring-white/[0.08] hover:text-slate-200 hover:ring-white/20'
                }`}
              >
                <Icon className="size-4" />
                {accountTypeLabels[t]}
              </button>
            )
          })}
        </div>
      </div>


      <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,1fr)] items-end gap-3">
        <AccountAvatar account={{ id: account?.id, name, institution, type }} className="mb-0.5 size-11" iconClassName="size-5" />
        <Field label="Nombre">
          <input className={inputClass} required maxLength={100} placeholder="Cuenta nómina" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Field label="Entidad">
          <input className={inputClass} maxLength={100} placeholder="Santander, N26…" value={institution} onChange={(e) => setInstitution(e.target.value)} />
        </Field>
      </div>
      <div className={showRate ? 'grid grid-cols-2 gap-3' : ''}>
        <Field label={type === 'CREDIT_CARD' ? 'Deuda pendiente (€)' : isDeposit ? 'Importe depositado (€)' : othersAccount ? 'Saldo actual (€) · opcional' : 'Saldo actual (€)'}>
          <input className={inputClass} inputMode="decimal" required={!othersAccount} placeholder="0,00" value={balance} onChange={(e) => setBalance(e.target.value)} />
        </Field>
        {showRate && (
          <Field label={needsRate ? 'Interés anual (%)' : 'Interés anual (%) · opcional'}>
            <input className={inputClass} inputMode="decimal" required={needsRate} pattern="\d+([.,]\d{1,4})?" title="Por ejemplo 2,5" placeholder="2,00" value={rate} onChange={(e) => setRate(e.target.value)} />
          </Field>
        )}
      </div>

      {showOwnership ? (
        <div className="space-y-3 rounded-2xl p-4 ring-1 ring-white/[0.08]">
          <div className="flex items-baseline justify-between">
            <span className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">Tu parte</span>
            <span className="text-lg font-semibold text-white tabular-nums">{ownership === 0 ? 'No es tuya' : formatPercent(ownership)}</span>
          </div>
          <input
            type="range"
            aria-label="Tu parte de la cuenta, en porcentaje"
            min={0}
            max={100}
            step={1}
            value={ownership}
            onChange={(e) => setOwnership(Number(e.target.value))}
            className="h-6 w-full cursor-pointer accent-primary-400"
          />
          {/* Atajos para los repartos habituales */}
          <div className="flex flex-wrap gap-1.5">
            {[0, 25, 50, 75, 100].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setOwnership(p)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                  ownership === p ? 'bg-primary-400/12 text-primary-200 ring-1 ring-primary-400/50' : 'text-slate-400 ring-1 ring-white/[0.08] hover:text-slate-200'
                }`}
              >
                {p === 0 ? 'De otra persona' : `${p} %`}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            {othersAccount ? (
              'Es de otra persona: no suma en tu patrimonio. Sirve para registrar lo que aporta, con un traspaso (también recurrente) a tu cuenta compartida.'
            ) : ownedPreview !== null ? (
              <>
                En tu patrimonio contará <span className="font-semibold text-slate-300">{formatMoney(ownedPreview)}</span> de esta cuenta.
              </>
            ) : (
              'Al 100 %, todo el saldo suma en tu patrimonio.'
            )}
          </p>
        </div>
      ) : (
        <button type="button" onClick={() => setShareOpen(true)} className="text-xs font-medium text-primary-300 hover:text-primary-200">
          ¿La compartes con alguien o no es tuya? Indica tu parte
        </button>
      )}

      {canHaveWalletCard &&
        (walletOpen ? (
          <Field label="Tarjeta en Cartera · opcional" className="animate-fade-in">
            <div className="relative">
              <Wallet className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-500" />
              <input
                className={`${inputClass} pl-10`}
                maxLength={100}
                placeholder="Nombre tal cual sale en Cartera"
                value={walletCard}
                onChange={(e) => setWalletCard(e.target.value)}
              />
            </div>
            <span className="mt-1.5 block text-xs text-slate-500">
              Los pagos con Apple Pay con esta tarjeta se apuntan solos en esta cuenta (con el atajo de Cartera).
            </span>
          </Field>
        ) : (
          <button type="button" onClick={() => setWalletOpen(true)} className="block text-xs font-medium text-primary-300 hover:text-primary-200">
            ¿Pagas con su tarjeta en Apple Pay? Asóciala para apuntar los pagos solos
          </button>
        ))}

      {isDeposit && (
        <div className="space-y-4 rounded-2xl p-4 ring-1 ring-white/[0.08]">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Fecha de apertura">
              <DatePicker aria-label="Fecha de apertura" value={openingDate} onChange={setOpeningDate} />
            </Field>
            <Field label="Vencimiento">
              <DatePicker
                aria-label="Vencimiento"
                required
                min={openingDate ? addToDate(openingDate, { days: 1 }) : undefined}
                value={maturityDate}
                onChange={setMaturityDate}
              />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-slate-500">Plazo</span>
            {depositTerms.map((months) => {
              const date = addToDate(openingDate || today(), { months })
              const selected = maturityDate === date
              return (
                <button
                  key={months}
                  type="button"
                  onClick={() => setMaturityDate(date)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                    selected ? 'bg-primary-400/12 text-primary-200 ring-1 ring-primary-400/50' : 'text-slate-400 ring-1 ring-white/[0.08] hover:text-slate-200'
                  }`}
                >
                  {months} meses
                </button>
              )
            })}
          </div>
          <Field label="Pago de intereses">
            <Select<Frequency | ''>
              aria-label="Pago de intereses"
              value={frequency}
              onChange={setFrequency}
              options={[{ value: '', label: 'Al vencimiento' }, ...frequencies.map((f) => ({ value: f, label: frequencyLabels[f] }))]}
            />
          </Field>
          {interestPreview !== null && (
            <p className="text-sm text-slate-400">
              Al vencer cobrarás unos <span className="font-semibold text-income-text">{formatMoney(interestPreview)}</span> brutos de intereses.
            </p>
          )}
        </div>
      )}

      <label className="flex cursor-pointer items-center justify-between rounded-xl px-4 py-3 ring-1 ring-white/[0.08]">
        <span className="text-sm text-slate-200">Cuenta activa</span>
        <input type="checkbox" className="peer sr-only" checked={active} onChange={(e) => setActive(e.target.checked)} />
        <span className="relative h-6 w-11 rounded-full bg-slate-700 transition-colors peer-checked:bg-primary-400 peer-focus-visible:ring-2 peer-focus-visible:ring-primary-300 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
      </label>
      <ErrorMessage error={error} />
      <FormActions onCancel={onCancel} saving={saving} />
    </form>
  )
}

/** Guarda el saldo de una cuenta en una fecha. Con fechas pasadas se rellena el historico (y la evolucion del patrimonio). */
function BalanceForm({ account, onSaved, onCancel }: { account: Account; onSaved: () => void; onCancel: () => void }) {
  const [date, setDate] = useState(today())
  const [balance, setBalance] = useState(String(account.currentBalance))
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(undefined)
    try {
      await accountsApi.recordBalance(account.id, { balance: Number(balance.replace(',', '.') || 0), date, notes: notes.trim() || null })
      onSaved()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <p className="text-sm text-slate-400">
        Registra cuánto tenía la cuenta en una fecha. Si es una fecha pasada, solo se guarda en el histórico; si es hoy, también actualiza el saldo actual.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Fecha">
          <DatePicker aria-label="Fecha" required max={today()} value={date} onChange={setDate} />
        </Field>
        <Field label={account.liability ? 'Deuda pendiente (€)' : 'Saldo (€)'}>
          <input className={inputClass} inputMode="decimal" required value={balance} onChange={(e) => setBalance(e.target.value)} autoFocus />
        </Field>
      </div>
      <Field label="Notas">
        <input className={inputClass} maxLength={500} placeholder="Opcional" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <ErrorMessage error={error} />
      <FormActions onCancel={onCancel} saving={saving} submitLabel="Registrar" />
    </form>
  )
}

/** 2.5 -> '2,50%' (siempre dos decimales) */
function formatRate(rate: number): string {
  return rate.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
}
