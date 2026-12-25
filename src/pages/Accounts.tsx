import { History, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { accountsApi } from '../api/endpoints'
import type { Account, AccountRequest, AccountType } from '../api/types'
import { AllocationBar } from '../components/charts'
import { Button, EmptyState, ErrorMessage, Field, FormActions, IconButton, Kpi, KpiStrip, Loading, Modal, PageHeader, Section } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { accountTypeLabels, basicAccountTypes, formatMoney, today } from '../lib/format'
import { inputClass } from '../lib/styles'
import { accountColor, accountTypeIcon, tint } from '../lib/theme'

export default function Accounts() {
  const accounts = useApi(() => accountsApi.list())
  const total = useApi(() => accountsApi.totalBalance())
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

  const list = accounts.data ?? []
  const assets = list.filter((a) => a.active && !a.liability)
  const debts = list.filter((a) => a.active && a.liability)
  const inactive = list.filter((a) => !a.active)
  const assetsTotal = assets.reduce((sum, a) => sum + a.currentBalance, 0)
  const debtsTotal = debts.reduce((sum, a) => sum + a.currentBalance, 0)

  const rowProps = { onEdit: (a: Account) => setEditing(a), onRecord: (a: Account) => setRecording(a), onDelete: handleDelete }

  return (
    <>
      <PageHeader
        eyebrow="Patrimonio"
        title="Cuentas"
        actions={
          <Button icon={Plus} onClick={() => setEditing('new')}>
            Nueva cuenta
          </Button>
        }
      />

      <div className="mb-10 animate-rise">
        <p className="text-xs font-semibold tracking-[0.16em] text-slate-500 uppercase">Saldo total</p>
        <p className="mt-3 text-5xl font-semibold tracking-tighter text-white tabular-nums sm:text-7xl">{total.data ? formatMoney(total.data.totalBalance) : '—'}</p>
        <p className="mt-2 text-sm text-slate-500">Cuentas activas, restando las deudas.</p>
      </div>

      <KpiStrip className="mb-14">
        <Kpi label="Activos" value={accounts.data ? formatMoney(assetsTotal) : '—'} footer={<span className="text-xs text-slate-500">{assets.length} {assets.length === 1 ? 'cuenta' : 'cuentas'}</span>} />
        <Kpi label="Deudas" value={accounts.data ? formatMoney(debtsTotal) : '—'} footer={<span className="text-xs text-slate-500">{debts.length} {debts.length === 1 ? 'cuenta' : 'cuentas'}</span>} />
        <Kpi
          label="Endeudamiento"
          value={assetsTotal > 0 ? `${Math.round((debtsTotal / assetsTotal) * 100)}%` : '—'}
          footer={<span className="text-xs text-slate-500">Deudas sobre activos</span>}
        />
      </KpiStrip>

      {actionError != null && (
        <div className="mb-6">
          <ErrorMessage error={actionError} />
        </div>
      )}

      {accounts.loading && !accounts.data ? (
        <Loading className="h-64" />
      ) : accounts.error ? (
        <ErrorMessage error={accounts.error} />
      ) : list.length === 0 ? (
        <EmptyState title="Aún no tienes cuentas" icon={Wallet}>
          Crea una para asignarle movimientos.
        </EmptyState>
      ) : (
        <div className="space-y-14">
          {assets.length > 0 && assetsTotal > 0 && (
            <Section title="Reparto del saldo">
              <AllocationBar
                items={assets.filter((a) => a.currentBalance > 0).map((a) => ({ key: String(a.id), name: a.name, value: a.currentBalance, color: accountColor(a.id) }))}
              />
            </Section>
          )}

          <Section title="Activos" subtitle={formatMoney(assetsTotal)}>
            <AccountTable accounts={assets} total={assetsTotal} {...rowProps} />
            <button
              type="button"
              onClick={() => setEditing('new')}
              className="mt-2 inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-slate-500 transition-colors hover:bg-white/[0.04] hover:text-primary-300"
            >
              <Plus className="size-4" /> Añadir cuenta
            </button>
          </Section>

          {debts.length > 0 && (
            <Section title="Deudas" subtitle={formatMoney(debtsTotal)}>
              <AccountTable accounts={debts} total={debtsTotal} {...rowProps} />
            </Section>
          )}

          {inactive.length > 0 && (
            <Section title="Inactivas">
              <div className="opacity-60">
                <AccountTable accounts={inactive} {...rowProps} />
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
  onEdit,
  onRecord,
  onDelete,
}: {
  accounts: Account[]
  /** Si se indica, se muestra el peso de cada cuenta sobre este total. */
  total?: number
  onEdit: (a: Account) => void
  onRecord: (a: Account) => void
  onDelete: (a: Account) => void
}) {
  if (accounts.length === 0) return <p className="py-4 text-sm text-slate-500">Ninguna.</p>
  return (
    <ul>
      {accounts.map((a) => {
        const Icon = accountTypeIcon[a.type]
        const color = accountColor(a.id)
        const share = total ? (a.currentBalance / total) * 100 : null
        return (
          <li key={a.id} className="group -mx-3 grid grid-cols-[2.5rem_minmax(0,1fr)_auto_6.75rem] items-center gap-x-4 rounded-2xl px-3 py-3.5 transition-colors hover:bg-white/[0.025] sm:grid-cols-[2.5rem_minmax(0,1.4fr)_minmax(0,1fr)_10rem_8rem_6.75rem]">
            <span className="grid size-10 place-items-center rounded-full" style={{ backgroundColor: tint(color, 0.14), color }}>
              <Icon className="size-[18px]" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-100">{a.name}</p>
              <p className="truncate text-xs text-slate-500">{a.institution ?? 'Sin entidad'}</p>
            </div>
            <span className="hidden text-sm text-slate-400 sm:block">{accountTypeLabels[a.type]}</span>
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
            <span className="text-right text-sm font-semibold text-white tabular-nums">
              {a.liability && '−'}
              {formatMoney(a.currentBalance, a.currency)}
            </span>
            <div className="flex justify-end gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
              <IconButton icon={History} label="Registrar saldo" onClick={() => onRecord(a)} />
              <IconButton icon={Pencil} label="Editar" onClick={() => onEdit(a)} />
              <IconButton icon={Trash2} label="Borrar" tone="danger" onClick={() => onDelete(a)} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function AccountForm({ account, onSaved, onCancel }: { account?: Account; onSaved: () => void; onCancel: () => void }) {
  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState<AccountType>(account?.type ?? 'CHECKING')
  const [institution, setInstitution] = useState(account?.institution ?? '')
  const [balance, setBalance] = useState(account ? String(account.currentBalance) : '')
  const [active, setActive] = useState(account?.active ?? true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()

  // Si la cuenta es de un tipo avanzado (deposito, prestamo...), se mantiene en la lista
  const types = account && !basicAccountTypes.includes(account.type) ? [...basicAccountTypes, account.type] : basicAccountTypes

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

      <div className="grid grid-cols-2 gap-3">
        <Field label="Nombre">
          <input className={inputClass} required maxLength={100} placeholder="Cuenta nómina" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Field label="Entidad">
          <input className={inputClass} maxLength={100} placeholder="ING" value={institution} onChange={(e) => setInstitution(e.target.value)} />
        </Field>
      </div>
      <Field label={type === 'CREDIT_CARD' ? 'Deuda pendiente (€)' : 'Saldo actual (€)'}>
        <input className={inputClass} inputMode="decimal" required placeholder="0,00" value={balance} onChange={(e) => setBalance(e.target.value)} />
      </Field>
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
          <input type="date" className={inputClass} required max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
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
