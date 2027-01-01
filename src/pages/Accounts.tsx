import { Bitcoin, ChartLine, ChevronDown, ChevronRight, History, Landmark, Pencil, PiggyBank, Plus, Trash2, TrendingUp, UserRound, Wallet, type LucideIcon } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { accountsApi } from '../api/endpoints'
import { queries } from '../api/queries'
import type { Account, AccountRequest, AccountType, Frequency } from '../api/types'
import { AccountAvatar } from '../components/AccountAvatar'
import { DatePicker } from '../components/DatePicker'
import { Donut, DonutAmount, type DonutSlice } from '../components/Donut'
import { Select } from '../components/Select'
import { SwipeableRow } from '../components/SwipeableRow'
import { Button, EmptyState, ErrorMessage, Field, FormActions, IconButton, Modal, PageHeader, Section, Skeleton } from '../components/ui'
import { useApi } from '../hooks/useApi'
import {
  accountTypeLabels,
  addToDate,
  basicAccountTypes,
  depositInterest,
  formatDate,
  formatMoney,
  formatPercent,
  formatRate,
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
  const accounts = useApi(...queries.accounts())
  // Mismos datos (y cache) que el inicio: cripto e inversiones para el reparto del patrimonio
  const netWorth = useApi(...queries.netWorth())
  const [editing, setEditing] = useState<Account | 'new' | null>(null)
  const [recording, setRecording] = useState<Account | null>(null)
  const navigate = useNavigate()
  const [actionError, setActionError] = useState<unknown>()

  function reload() {
    accounts.reload()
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
  // Por grupos; dentro, las que tienen saldo y despues, apagadas, las vacias y las de otras personas
  const groups = accountGroups.map((g) => {
    const inGroup = (a: Account) => g.types.includes(a.type)
    const own = mine.filter(inGroup)
    return {
      ...g,
      rows: [...own.filter((a) => !isDimmed(a)), ...own.filter(isDimmed), ...others.filter(inGroup)],
      total: own.reduce((sum, a) => sum + (a.liability ? -ownedBalance(a) : ownedBalance(a)), 0),
    }
  }).filter((g) => g.rows.length > 0)
  // Color de cada cuenta: el de su banco (en tonos distintos si hay varias del mismo) o uno de la paleta
  const colors = accountBrandColors(list)
  const inactive = list.filter((a) => !a.active)
  // (si quedara alguna cuenta antigua de deuda, resta)
  const mineTotal = mine.reduce((sum, a) => sum + (a.liability ? -ownedBalance(a) : ownedBalance(a)), 0)
  const crypto = netWorth.data?.crypto ?? 0
  const investments = netWorth.data?.investments ?? 0
  // Reparto del patrimonio: grupos de cuentas, cripto y fondos/acciones (solo lo que tiene valor)
  const slices: DonutSlice[] = [
    ...groups.map((g) => ({ key: g.key, label: g.label, value: g.total, color: g.color })),
    { key: 'crypto', label: 'Cripto', value: crypto, color: CRYPTO_COLOR },
    { key: 'investments', label: 'Fondos y acciones', value: investments, color: INVESTMENTS_COLOR },
  ].filter((x) => x.value > 0)
  const grandTotal = mineTotal + crypto + investments
  const sliceTotal = slices.reduce((sum, x) => sum + x.value, 0)

  const rowProps = { onOpen: (a: Account) => navigate(`/cuentas/${a.id}`), onEdit: (a: Account) => setEditing(a), onRecord: (a: Account) => setRecording(a), onDelete: handleDelete }

  return (
    <>
      <PageHeader
        title="Cuentas"
        fab={{ label: 'Nueva cuenta', onClick: () => setEditing('new') }}
        actions={
          <Button icon={Plus} onClick={() => setEditing('new')}>
            Nueva cuenta
          </Button>
        }
      />


      {actionError != null && (
        <div className="mb-6">
          <ErrorMessage error={actionError} />
        </div>
      )}

      {accounts.loading && !accounts.data ? (
        <AccountsSkeleton />
      ) : accounts.error ? (
        <ErrorMessage error={accounts.error} />
      ) : list.length === 0 ? (
        <EmptyState title="Aún no tienes cuentas" icon={Wallet}>
          Crea una para asignarle movimientos.
        </EmptyState>
      ) : (
        <div className="space-y-10">
          {/* Patrimonio: donut con el reparto y el total en el centro */}
          <section className="animate-rise">
            <div className="flex flex-col items-center gap-6 sm:flex-row sm:gap-10">
              <Donut slices={slices} total={sliceTotal}>
                <p className="text-xs font-medium text-slate-500">Patrimonio neto</p>
                {netWorth.data === undefined && !netWorth.error ? (
                  <Skeleton className="mt-1 h-7 w-28 rounded-lg" />
                ) : (
                  <DonutAmount text={formatMoney(grandTotal)} />
                )}
              </Donut>
              <ul className="flex w-full flex-wrap justify-center gap-2 sm:flex-col sm:justify-start">
                {slices.map((x) => (
                  <li key={x.key} className="flex items-center gap-2 rounded-full bg-white/[0.04] py-1.5 pr-3.5 pl-2.5 text-sm ring-1 ring-white/[0.06] sm:w-full sm:rounded-2xl sm:py-2.5">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: x.color }} />
                    <span className="text-slate-300 sm:flex-1">{x.label}</span>
                    <span className="font-semibold text-white tabular-nums">{Math.round((x.value / sliceTotal) * 100)} %</span>
                    <span className="hidden w-28 text-right text-slate-400 tabular-nums sm:inline">{formatMoney(x.value)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold tracking-tight text-white">Tus cuentas</h2>
              <button
                type="button"
                onClick={() => setEditing('new')}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-primary-300 transition-colors hover:bg-white/[0.04] hover:text-primary-200"
              >
                <Plus className="size-3.5" /> Añadir
              </button>
            </div>
            <div className="space-y-3">
              {groups.map((g, i) => (
                <GroupCard
                  key={g.key}
                  icon={g.icon}
                  color={g.color}
                  title={g.label}
                  subtitle={`${g.rows.length} ${g.rows.length === 1 ? 'cuenta' : 'cuentas'}`}
                  value={g.total}
                  share={sliceTotal > 0 && g.total > 0 ? (g.total / sliceTotal) * 100 : 0}
                  defaultOpen={i === 0}
                >
                  <div className="px-5 pb-2">
                    <AccountTable accounts={g.rows} total={g.total} colors={colors} {...rowProps} />
                  </div>
                </GroupCard>
              ))}
              {crypto > 0 && (
                <GroupCard
                  icon={Bitcoin}
                  color={CRYPTO_COLOR}
                  title="Cripto"
                  subtitle="Ver tu cartera"
                  value={crypto}
                  share={sliceTotal > 0 ? (crypto / sliceTotal) * 100 : 0}
                  to="/cripto"
                />
              )}
              {investments > 0 && (
                <GroupCard
                  icon={ChartLine}
                  color={INVESTMENTS_COLOR}
                  title="Fondos y acciones"
                  subtitle="Ver tus inversiones"
                  value={investments}
                  share={sliceTotal > 0 ? (investments / sliceTotal) * 100 : 0}
                  to="/inversiones"
                />
              )}
            </div>
          </section>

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
  onOpen,
  onEdit,
  onRecord,
  onDelete,
}: {
  accounts: Account[]
  /** Si se indica, se muestra el peso de cada cuenta sobre este total. */
  total?: number
  colors: Map<number, string>
  /** Abre el detalle de la cuenta, con la grafica de su saldo. */
  onOpen: (a: Account) => void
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
            {/* Movil: deslizar a la izquierda para registrar saldo, editar o borrar. Tocar la fila abre su detalle */}
            <SwipeableRow
              onTap={() => onOpen(a)}
              actions={[
                { key: 'record', label: 'Saldo', icon: History, className: 'bg-gain text-white', onClick: () => onRecord(a) },
                { key: 'edit', label: 'Editar', icon: Pencil, className: 'bg-slate-600 text-white', onClick: () => onEdit(a) },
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

/** Grupos de cuentas por tipo, en este orden. Color de cada uno en el donut y en su barra. */
const accountGroups: { key: string; label: string; icon: LucideIcon; color: string; types: AccountType[] }[] = [
  { key: 'liquidity', label: 'Liquidez', icon: Wallet, color: '#3fd67c', types: ['CHECKING', 'SAVINGS', 'REMUNERATED', 'SHARED', 'CASH'] },
  { key: 'term', label: 'Ahorro a plazo', icon: PiggyBank, color: '#8fb4ff', types: ['DEPOSIT', 'HOUSING'] },
  { key: 'invest', label: 'Inversión', icon: TrendingUp, color: '#f5a400', types: ['INVESTMENT', 'BROKER', 'PENSION'] },
  { key: 'other', label: 'Otras', icon: Landmark, color: '#94a3b8', types: ['OTHER', 'LOAN', 'MORTGAGE', 'CREDIT_CARD'] },
]
const CRYPTO_COLOR = '#ff6a1a'
const INVESTMENTS_COLOR = '#a48bff'


/**
 * Tarjeta de un grupo: icono, nombre, barra con su peso en el patrimonio y total. Se despliega para ver sus cuentas
 * (animando la altura) o, con `to`, lleva a otra pagina.
 */
function GroupCard({
  icon: Icon,
  color,
  title,
  subtitle,
  value,
  share,
  defaultOpen = false,
  to,
  children,
}: {
  icon: LucideIcon
  color: string
  title: string
  subtitle: string
  value: number
  share: number
  defaultOpen?: boolean
  to?: string
  children?: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  const header = (
    <>
      <span className="grid size-11 shrink-0 place-items-center rounded-full" style={{ backgroundColor: `${color}22`, color }}>
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-[15px] font-semibold text-white">{title}</span>
          <span className="text-[15px] font-semibold whitespace-nowrap text-white tabular-nums">{formatMoney(value)}</span>
        </span>
        <span className="mt-2 flex items-center gap-2.5">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
            <span className="block h-full rounded-full transition-[width] duration-700 ease-smooth" style={{ width: `${Math.min(100, Math.max(0, share))}%`, backgroundColor: color }} />
          </span>
          <span className="w-10 text-right text-xs text-slate-500 tabular-nums">{Math.round(share)} %</span>
        </span>
        <span className="mt-1 block text-xs text-slate-500">{subtitle}</span>
      </span>
    </>
  )

  if (to) {
    return (
      <Link to={to} className="flex items-center gap-4 rounded-3xl bg-white/[0.03] px-5 py-4 ring-1 ring-white/[0.06] transition-colors hover:bg-white/[0.05]">
        {header}
        <ChevronRight className="size-4 shrink-0 text-slate-500" />
      </Link>
    )
  }
  return (
    <section className="rounded-3xl bg-white/[0.03] ring-1 ring-white/[0.06]">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-4 px-5 py-4 text-left">
        {header}
        <ChevronDown className={`size-4 shrink-0 text-slate-500 transition-transform duration-300 ease-smooth ${open ? 'rotate-180' : ''}`} />
      </button>
      <div className={`grid transition-[grid-template-rows] duration-300 ease-smooth ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="min-h-0 overflow-hidden" inert={!open}>
          <div className="border-t border-white/[0.05]">{children}</div>
        </div>
      </div>
    </section>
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

export function AccountForm({ account, onSaved, onCancel }: { account?: Account; onSaved: () => void; onCancel: () => void }) {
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
      {showRate && !['LOAN', 'MORTGAGE', 'CREDIT_CARD'].includes(type) && (
        <p className="-mt-2 max-w-prose text-xs leading-relaxed text-slate-400">
          {type === 'DEPOSIT'
            ? 'Con interés, cada último día de mes se apunta solo un ingreso «Intereses de …»: capital × interés ÷ 12, en bruto. Interés simple: lo cobrado no genera más intereses.'
            : 'Con interés, cada último día de mes se apunta solo un ingreso «Intereses de …»: saldo a fin de mes × interés ÷ 12, en bruto. Interés compuesto: lo cobrado se suma al saldo y genera intereses los meses siguientes.'}
        </p>
      )}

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
export function BalanceForm({ account, onSaved, onCancel }: { account: Account; onSaved: () => void; onCancel: () => void }) {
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
/** Hueco mientras cargan las cuentas: el donut con su leyenda y las tarjetas de cada tipo de cuenta. */
function AccountsSkeleton() {
  return (
    <div className="space-y-10" aria-busy>
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:gap-10">
        <div className="relative size-64 shrink-0 sm:size-72">
          {/* El aro del donut: el mismo grosor que el de verdad, recortado con una mascara */}
          <div
            className="skeleton absolute inset-0 rounded-full"
            style={{ mask: 'radial-gradient(circle closest-side, transparent 75%, #000 75.5%, #000 93%, transparent 93.5%)' }}
          />
        </div>
        <div className="flex w-full flex-wrap justify-center gap-2 sm:flex-col">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-32 rounded-full sm:h-11 sm:w-full sm:rounded-2xl" />
          ))}
        </div>
      </div>
      <section>
        <Skeleton className="mb-4 h-5 w-32" />
        <div className="space-y-3">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex items-center gap-4 rounded-3xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06]">
              <Skeleton className="size-10 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-1.5 w-full rounded-full" />
              </div>
              <Skeleton className="h-5 w-24" />
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
