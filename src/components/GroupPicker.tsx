import { Check, Plus, Tag, Unlink } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { groupsApi } from '../api/endpoints'
import { queries } from '../api/queries'
import type { Transaction } from '../api/types'
import { useApi } from '../hooks/useApi'
import { formatMoney } from '../lib/format'
import { inputClass } from '../lib/styles'
import { selectionTotal } from '../lib/groups'
import { ErrorMessage, FormActions, LoadingRows } from './ui'

/**
 * Elegir el grupo de unos movimientos: uno que ya existe o uno nuevo escribiendo su nombre. Si alguno ya estaba en un
 * grupo, tambien se pueden sacar de el.
 */
export default function GroupPicker({ transactions, onDone, onCancel }: { transactions: Transaction[]; onDone: () => void; onCancel: () => void }) {
  const groups = useApi(...queries.groups())
  // Si todos estan ya en el mismo grupo, sale marcado
  const current = transactions.every((t) => t.groupId != null && t.groupId === transactions[0]?.groupId) ? transactions[0].groupId : null
  const [choice, setChoice] = useState<number | 'new' | null>(current)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()
  const ids = transactions.map((t) => t.id)
  const anyGrouped = transactions.some((t) => t.groupId != null)
  const total = selectionTotal(transactions)

  const trimmed = name.trim().replace(/\s+/g, ' ')
  // Un nombre que ya existe es ese grupo, no uno nuevo
  const existing = groups.data?.find((g) => g.name.toLocaleLowerCase('es') === trimmed.toLocaleLowerCase('es'))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (choice === null || (choice === 'new' && !trimmed)) {
      setError(new Error('Elige un grupo o escribe el nombre de uno nuevo'))
      return
    }
    setSaving(true)
    setError(undefined)
    try {
      const groupId = choice === 'new' ? (existing?.id ?? (await groupsApi.create(trimmed)).id) : choice
      await groupsApi.add(groupId, ids)
      onDone()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  async function ungroup() {
    setSaving(true)
    setError(undefined)
    try {
      await groupsApi.ungroup(ids)
      onDone()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <p className="text-sm text-slate-400">
        {transactions.length} {transactions.length === 1 ? 'movimiento' : 'movimientos'} · suman{' '}
        <span className="font-semibold text-white tabular-nums">
          {total < 0 ? '−' : total > 0 ? '+' : ''}
          {formatMoney(Math.abs(total))}
        </span>
      </p>

      {/* Grupo nuevo: escribir el nombre lo elige */}
      <label
        className={`flex items-center gap-3 rounded-2xl px-4 py-3 ring-1 transition-colors ${
          choice === 'new' ? 'bg-primary-400/[0.07] ring-primary-400/60' : 'ring-white/[0.08]'
        }`}
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-400/12 text-primary-300">
          <Plus className="size-4" />
        </span>
        <input
          className={`${inputClass} bg-transparent px-0 ring-0 hover:ring-0 focus:bg-transparent focus:ring-0`}
          placeholder="Nuevo grupo: Viaje Alemania…"
          maxLength={100}
          enterKeyHint="done"
          value={name}
          onFocus={() => setChoice('new')}
          onChange={(e) => {
            setName(e.target.value)
            setChoice('new')
          }}
        />
      </label>
      {choice === 'new' && existing && <p className="-mt-3 text-xs text-slate-500">Ya existe: se añadirán a «{existing.name}».</p>}

      {groups.loading && !groups.data ? (
        <LoadingRows rows={3} />
      ) : groups.error ? (
        <ErrorMessage error={groups.error} />
      ) : (
        groups.data &&
        groups.data.length > 0 && (
          <div>
            <p className="mb-2 text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">O uno que ya tienes</p>
            <ul className="space-y-1.5">
              {groups.data.map((g) => {
                const selected = choice === g.id
                return (
                  <li key={g.id}>
                    <button
                      type="button"
                      onClick={() => setChoice(g.id)}
                      aria-pressed={selected}
                      className={`flex w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left ring-1 transition-colors ${
                        selected ? 'bg-primary-400/[0.07] ring-primary-400/60' : 'ring-white/[0.06] hover:ring-white/15'
                      }`}
                    >
                      <Tag className="size-4 shrink-0 text-slate-500" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-100">{g.name}</span>
                        <span className="block text-xs text-slate-500">
                          {g.transactionCount} {g.transactionCount === 1 ? 'movimiento' : 'movimientos'} · {formatMoney(g.expenseTotal)} gastado
                        </span>
                      </span>
                      <span
                        className={`grid size-5 shrink-0 place-items-center rounded-full transition-colors ${
                          selected ? 'bg-primary-400 text-slate-950' : 'ring-2 ring-white/15'
                        }`}
                      >
                        {selected && <Check className="size-3.5" strokeWidth={3} />}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      )}

      {anyGrouped && (
        <button
          type="button"
          onClick={ungroup}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-slate-400 transition-colors hover:bg-white/[0.04] hover:text-rose-300 disabled:opacity-50"
        >
          <Unlink className="size-4" /> Sacar de su grupo
        </button>
      )}

      <ErrorMessage error={error} />
      <FormActions wide onCancel={onCancel} saving={saving} submitLabel="Agrupar" />
    </form>
  )
}
