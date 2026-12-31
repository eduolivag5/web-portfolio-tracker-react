import { ArrowLeft, ListChecks, Pencil, Trash2, Unlink } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { accountsApi, categoriesApi, groupsApi, transactionsApi } from '../api/endpoints'
import type { Category, Transaction, TransactionGroup } from '../api/types'
import { SelectionAction, SelectionBar } from '../components/SelectionBar'
import TransactionList from '../components/TransactionList'
import { EmptyState, ErrorMessage, Field, FormActions, IconButton, LoadingRows, Modal, PageHeader, Skeleton } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { formatMoney } from '../lib/format'
import { inputClass } from '../lib/styles'
import { categoryColor } from '../lib/theme'
import { isRefund } from '../lib/refunds'
import { groupDates } from '../lib/groups'
import TransactionForm from './TransactionForm'

/** Un grupo: cuanto ha costado, en que, y sus movimientos (que se pueden editar o sacar del grupo). */
export default function GroupDetail() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const group = useApi(['transaction-groups', id], () => groupsApi.get(id))
  const transactions = useApi(['transactions', 'group', id], () => transactionsApi.list({ groupId: id }))
  const accounts = useApi(['accounts', { onlyActive: true }], () => accountsApi.list(true))
  const categories = useApi(['categories'], () => categoriesApi.list())
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Map<number, Transaction>>(() => new Map())
  const [actionError, setActionError] = useState<unknown>()

  const g = group.data
  const list = transactions.data ?? []
  const byCategory = expenseByCategory(list, categories.data ?? [])

  function toggleSelect(t: Transaction) {
    setSelected((prev) => {
      const next = new Map(prev)
      if (next.has(t.id)) next.delete(t.id)
      else next.set(t.id, t)
      return next
    })
  }

  function stopSelecting() {
    setSelecting(false)
    setSelected(new Map())
  }

  async function removeSelected() {
    try {
      await groupsApi.ungroup([...selected.keys()])
      stopSelecting()
      group.reload()
    } catch (err) {
      setActionError(err)
    }
  }

  async function handleDelete() {
    if (!g || !confirm(`¿Eliminar el grupo «${g.name}»? Sus movimientos no se borran: solo dejan de estar agrupados.`)) return
    try {
      await groupsApi.remove(g.id)
      group.reload()
      navigate('/grupos')
    } catch (err) {
      setActionError(err)
    }
  }

  if (group.error) {
    return (
      <>
        <BackLink />
        <ErrorMessage error={group.error} />
      </>
    )
  }

  return (
    <>
      <BackLink />
      <PageHeader
        title={g?.name ?? 'Grupo'}
        actions={
          g && (
            <>
              <IconButton variant="filled" icon={Pencil} label="Renombrar" onClick={() => setRenaming(true)} />
              <IconButton variant="filled" icon={Trash2} label="Eliminar grupo" tone="danger" onClick={handleDelete} />
            </>
          )
        }
      />

      {/* Lo gastado, grande */}
      <section className="mb-10 animate-rise rounded-3xl bg-white/[0.03] p-6 ring-1 ring-white/[0.06] sm:p-7">
        <p className="text-sm font-medium text-slate-400">Gastado</p>
        {g ? (
          <p className="mt-1 text-4xl font-semibold tracking-tighter text-white tabular-nums sm:text-5xl">{formatMoney(g.expenseTotal)}</p>
        ) : (
          <Skeleton className="mt-2 h-10 w-48 rounded-xl" />
        )}
        {g && (
          <p className="mt-2 text-sm text-slate-500">
            {g.transactionCount} {g.transactionCount === 1 ? 'movimiento' : 'movimientos'} · {groupDates(g)}
          </p>
        )}
        {g && g.incomeTotal > 0 && <IncomeSummary group={g} />}

        {byCategory.length > 0 && g && g.expenseTotal > 0 && (
          <ul className="mt-6 space-y-3 border-t border-white/[0.06] pt-5">
            {byCategory.map((c) => (
              <li key={c.key}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                  <span className="truncate text-slate-300">{c.name}</span>
                  <span className="font-medium whitespace-nowrap text-white tabular-nums">{formatMoney(c.total)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full rounded-full" style={{ width: `${(c.total / g.expenseTotal) * 100}%`, backgroundColor: c.color }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold tracking-tight text-white">Movimientos</h2>
          {list.length > 0 && (
            <button
              type="button"
              onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
              aria-pressed={selecting}
              className={`inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium ring-1 transition-colors ${
                selecting ? 'bg-primary-400/10 text-primary-200 ring-primary-400/40' : 'text-slate-300 ring-white/10 hover:text-white hover:ring-white/20'
              }`}
            >
              <ListChecks className="size-4" /> Seleccionar
            </button>
          )}
        </div>

        {actionError != null && (
          <div className="mb-4">
            <ErrorMessage error={actionError} />
          </div>
        )}

        {transactions.loading && !transactions.data ? (
          <LoadingRows rows={5} />
        ) : transactions.error ? (
          <ErrorMessage error={transactions.error} />
        ) : list.length === 0 ? (
          <EmptyState title="Este grupo está vacío">Añade movimientos desde «Movimientos» con Seleccionar → Agrupar.</EmptyState>
        ) : (
          <TransactionList
            grouped
            dayCards
            transactions={list}
            categories={categories.data}
            onEdit={setEditing}
            selectedIds={selecting ? new Set(selected.keys()) : undefined}
            onToggleSelect={selecting ? toggleSelect : undefined}
          />
        )}
      </section>

      {selecting && (
        <SelectionBar selected={[...selected.values()]} onCancel={stopSelecting}>
          <SelectionAction tone="neutral" onClick={removeSelected} disabled={selected.size === 0}>
            <Unlink className="size-4" /> Sacar
          </SelectionAction>
        </SelectionBar>
      )}

      {editing && (
        <Modal title="Editar movimiento" onClose={() => setEditing(null)}>
          <TransactionForm
            transaction={editing}
            accounts={accounts.data ?? []}
            categories={categories.data ?? []}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null)
              group.reload()
            }}
          />
        </Modal>
      )}

      {renaming && g && (
        <Modal title="Renombrar grupo" onClose={() => setRenaming(false)}>
          <RenameForm
            group={g}
            onCancel={() => setRenaming(false)}
            onSaved={() => {
              setRenaming(false)
              group.reload()
            }}
          />
        </Modal>
      )}
    </>
  )
}

function BackLink() {
  return (
    <Link to="/grupos" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 transition-colors hover:text-white">
      <ArrowLeft className="size-4" /> Grupos
    </Link>
  )
}

/** Si el grupo tiene ingresos (p. ej. lo que te pagaron por algo del viaje): cuanto y el balance. */
function IncomeSummary({ group }: { group: TransactionGroup }) {
  return (
    <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
      <span className="text-slate-500">
        Ingresos <span className="font-semibold text-income-text tabular-nums">+{formatMoney(group.incomeTotal)}</span>
      </span>
      <span className="text-slate-500">
        Balance{' '}
        <span className="font-semibold text-white tabular-nums">
          {group.netTotal < 0 ? '−' : '+'}
          {formatMoney(Math.abs(group.netTotal))}
        </span>
      </span>
    </div>
  )
}

function RenameForm({ group, onSaved, onCancel }: { group: TransactionGroup; onSaved: () => void; onCancel: () => void }) {
  const [name, setName] = useState(group.name)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(undefined)
    try {
      await groupsApi.rename(group.id, name.trim())
      onSaved()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Field label="Nombre">
        <input className={inputClass} required maxLength={100} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <ErrorMessage error={error} />
      <FormActions wide onCancel={onCancel} saving={saving} />
    </form>
  )
}

/** Gasto del grupo por categoria (con las devoluciones ya descontadas), de mayor a menor. */
function expenseByCategory(list: Transaction[], categories: Category[]) {
  const map = new Map<string, { key: string; name: string; total: number; color: string }>()
  for (const t of list) {
    if (t.type !== 'EXPENSE' || isRefund(t) || t.netAmount <= 0) continue
    const key = String(t.categoryId ?? 'none')
    const entry = map.get(key) ?? {
      key,
      name: t.categoryName ?? 'Sin categoría',
      total: 0,
      color: t.categoryId ? categoryColor(categories.find((c) => c.id === t.categoryId) ?? { id: t.categoryId, color: null }) : '#64748b',
    }
    entry.total += t.netAmount
    map.set(key, entry)
  }
  return [...map.values()].sort((a, b) => b.total - a.total)
}
