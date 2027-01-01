import { ArrowDownRight, ArrowUpRight, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { plannedMovementsApi } from '../../api/endpoints'
import type { Category, PlanFrequency, PlannedMovement, TransactionType } from '../../api/types'
import { parseDecimal, toInput } from '../../lib/crypto'
import { formatMoney, formatPercent } from '../../lib/format'
import { inputClass } from '../../lib/styles'
import { CategoryPicker } from '../CategoryPicker'
import { StepDots, StepSummary } from '../FormSteps'
import { Select } from '../Select'
import { Button, ErrorMessage, Field, FormActions, Modal, Segmented } from '../ui'

const monthOptions = Array.from({ length: 12 }, (_, i) => {
  const label = new Date(2000, i, 1).toLocaleDateString('es-ES', { month: 'long' })
  return { value: i + 1, label: label.charAt(0).toUpperCase() + label.slice(1) }
})

const NO_END = 0

type ShareMode = 'none' | 'half' | 'custom'
const shareOptions: { value: ShareMode; label: string }[] = [
  { value: 'none', label: 'No' },
  { value: 'half', label: '50 %' },
  { value: 'custom', label: 'Otro' },
]

/** Mes y año por separado, para no tener una lista de 60 meses. */
function MonthYear({ label, month, year, years, onChange, allowNoEnd = false }: {
  label: string
  month: number
  /** NO_END = sin fin (solo si allowNoEnd). */
  year: number
  years: number[]
  onChange: (month: number, year: number) => void
  allowNoEnd?: boolean
}) {
  const yearOptions = [...(allowNoEnd ? [{ value: NO_END, label: 'Sin fin' }] : []), ...years.map((y) => ({ value: y, label: String(y) }))]
  return (
    <div>
      <span className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">{label}</span>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        {year === NO_END ? (
          <p className="py-2.5 text-sm text-slate-500">Cada mes, sin fecha de fin</p>
        ) : (
          <Select aria-label={`${label}: mes`} value={month} onChange={(m) => onChange(m, year)} options={monthOptions} />
        )}
        <Select aria-label={`${label}: año`} value={year} onChange={(y) => onChange(month, y)} options={yearOptions} />
      </div>
    </div>
  )
}

const split = (ym: string | null | undefined, fallback: [number, number]): [number, number] => {
  if (!ym) return fallback
  const [y, m] = ym.split('-').map(Number)
  return [m, y]
}
const join = (month: number, year: number) => `${year}-${String(month).padStart(2, '0')}`

/** Alta y edicion de un ingreso o gasto planificado: puntual (en un mes) o mensual (desde un mes, hasta otro o sin fin). */
export function PlannedMovementModal({
  movement,
  year,
  categories,
  onClose,
  onSaved,
}: {
  movement?: PlannedMovement
  /** Año que se esta viendo: el propuesto para un gasto nuevo. */
  year: number
  categories: Category[]
  onClose: () => void
  onSaved: () => void
}) {
  const now = new Date()
  const defaultMonth: [number, number] = year === now.getFullYear() ? [now.getMonth() + 1, year] : [1, year]
  // En dos pasos, como al añadir un movimiento, para que cada uno quepa sin desplazarse
  const [step, setStep] = useState<1 | 2>(1)
  const [type, setType] = useState<TransactionType>(movement?.type ?? 'EXPENSE')
  const [name, setName] = useState(movement?.name ?? '')
  const [amount, setAmount] = useState(toInput(movement?.amount))
  // Compartido (con tu pareja, 50 %): solo cuenta tu parte
  const [share, setShare] = useState<ShareMode>(movement?.sharePercent == null ? 'none' : movement.sharePercent === 50 ? 'half' : 'custom')
  const [customShare, setCustomShare] = useState(movement?.sharePercent != null && movement.sharePercent !== 50 ? toInput(movement.sharePercent) : '')
  const [frequency, setFrequency] = useState<PlanFrequency>(movement?.frequency ?? 'ONCE')
  const [[startM, startY], setStart] = useState(split(movement?.startMonth, defaultMonth))
  const [[endM, endY], setEnd] = useState<[number, number]>(movement?.endMonth ? split(movement.endMonth, [12, year]) : [12, NO_END])
  const [categoryId, setCategoryId] = useState<number | null>(movement?.categoryId ?? null)
  const [done, setDone] = useState(movement?.done ?? false)
  const [notes, setNotes] = useState(movement?.notes ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()

  const monthly = frequency === 'MONTHLY'
  const firstYear = Math.min(now.getFullYear() - 1, startY, endY === NO_END ? startY : endY)
  const years = Array.from({ length: Math.max(now.getFullYear() + 6, startY + 1, endY + 1) - firstYear }, (_, i) => firstYear + i)
  const income = type === 'INCOME'
  const sharePercent = share === 'none' ? null : share === 'half' ? 50 : customShare.trim() ? parseDecimal(customShare) : null
  const amountValue = parseDecimal(amount)
  const ownedPreview = sharePercent != null && amountValue > 0 ? (amountValue * sharePercent) / 100 : null
  const typeCategories = categories.filter((c) => c.type === type)

  function changeType(next: TransactionType) {
    setType(next)
    // La categoria tiene que ser del mismo tipo
    if (categoryId != null && categories.find((c) => c.id === categoryId)?.type !== next) setCategoryId(null)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const value = parseDecimal(amount)
    if (share === 'custom' && !(sharePercent != null && sharePercent > 0 && sharePercent <= 100)) return setError(new Error('Indica tu parte, entre 1 y 100 %'))
    if (!name.trim()) return setError(new Error('Indica qué es'))
    if (!(value > 0)) return setError(new Error('Indica el importe'))
    if (step === 1) {
      setError(undefined)
      setStep(2)
      return
    }
    const startMonth = join(startM, startY)
    const endMonth = monthly && endY !== NO_END ? join(endM, endY) : null
    if (endMonth && endMonth < startMonth) return setError(new Error('El último mes no puede ser anterior al primero'))
    setSaving(true)
    setError(undefined)
    const data = {
      type,
      name: name.trim(),
      amount: value,
      sharePercent,
      currency: movement?.currency ?? null,
      frequency,
      startMonth,
      endMonth,
      categoryId,
      done: !monthly && done,
      notes: notes.trim() || null,
    }
    try {
      if (movement) await plannedMovementsApi.update(movement.id, data)
      else await plannedMovementsApi.create(data)
      onSaved()
      onClose()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  async function remove() {
    if (!movement || !confirm(`¿Borrar «${movement.name}»?`)) return
    setSaving(true)
    try {
      await plannedMovementsApi.remove(movement.id)
      onSaved()
      onClose()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  return (
    <Modal title={movement ? (income ? 'Editar ingreso planificado' : 'Editar gasto planificado') : 'Planificar'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
        <StepDots step={step} />
        {step === 1 && (
          <>
            <div className="flex justify-center">
              <Segmented<TransactionType>
                value={type}
                onChange={changeType}
                options={[
                  { value: 'EXPENSE', label: 'Gasto', icon: ArrowDownRight, indicatorClassName: 'bg-expense/15 ring-1 ring-expense/30', activeClassName: 'text-expense-text' },
                  { value: 'INCOME', label: 'Ingreso', icon: ArrowUpRight, indicatorClassName: 'bg-income/15 ring-1 ring-income/30', activeClassName: 'text-income-text' },
                ]}
              />
            </div>

            <Field label="Qué">
              <input className={inputClass} required maxLength={150} placeholder={income ? 'Paga extra, devolución de Hacienda…' : 'Ordenador nuevo, viaje a Italia…'} value={name} onChange={(e) => setName(e.target.value)} autoFocus={!movement} />
            </Field>

            <div>
              <span className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">Cuándo</span>
              <Segmented<PlanFrequency>
                fullWidth
                value={frequency}
                onChange={setFrequency}
                options={[
                  { value: 'ONCE', label: 'Una vez' },
                  { value: 'MONTHLY', label: 'Cada mes' },
                ]}
              />
            </div>

            <Field label={monthly ? 'Importe al mes (€)' : 'Importe aproximado (€)'}>
              <input className={inputClass} inputMode="decimal" required placeholder={monthly ? '200' : '1000'} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>

            <div role="group" aria-label="Compartido">
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <span className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">Compartido</span>
                {ownedPreview != null && <span className="text-xs text-slate-400 tabular-nums">Tu parte: {formatMoney(ownedPreview)}{monthly ? '/mes' : ''}</span>}
              </div>
              <div className="flex items-center gap-1.5">
                {shareOptions.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={share === o.value}
                    onClick={() => setShare(o.value)}
                    className={`h-9 rounded-full px-3.5 text-sm transition-colors ${
                      share === o.value ? 'bg-primary-400/15 font-medium text-primary-100 ring-1 ring-primary-400/50' : 'text-slate-300 ring-1 ring-white/[0.1] hover:text-white'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
                {share === 'custom' && (
                  <label className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-slate-400">
                    <input
                      className={`${inputClass} py-1.5! text-right`}
                      inputMode="decimal"
                      aria-label="Tu parte, en porcentaje"
                      placeholder="40"
                      value={customShare}
                      onChange={(e) => setCustomShare(e.target.value)}
                      autoFocus
                    />
                    %
                  </label>
                )}
              </div>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <StepSummary
              amount={amount.replace(',', '.')}
              description={name}
              detail={[monthly ? 'Cada mes' : 'Una vez', sharePercent != null && `tu parte ${formatPercent(sharePercent)}`, categories.find((c) => c.id === categoryId)?.name].filter(Boolean).join(' · ')}
              tone={income ? 'income' : 'expense'}
              onBack={() => setStep(1)}
            />

            <MonthYear label={monthly ? 'Desde' : 'Mes'} month={startM} year={startY} years={years} onChange={(m, y) => setStart([m, y])} />
            {monthly && <MonthYear label="Hasta" month={endM} year={endY} years={years} allowNoEnd onChange={(m, y) => setEnd([m, y])} />}

            <Field label="Categoría · opcional">
              <CategoryPicker categories={typeCategories} value={categoryId} onChange={setCategoryId} emptyText={income ? 'No hay categorías de ingreso' : 'No hay categorías de gasto'} />
            </Field>

            <Field label="Notas · opcional">
              <input className={inputClass} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>

            {(!monthly || movement) && (
              <div className="flex items-center justify-between gap-3">
                {!monthly ? (
                  <label className="flex items-center gap-2 text-sm text-slate-300">
                    <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} className="size-4 accent-primary-400" />
                    {income ? 'Ya está cobrado' : 'Ya está hecho'}
                  </label>
                ) : (
                  <span />
                )}
                {movement && (
                  <Button variant="ghost" icon={Trash2} onClick={() => void remove()} disabled={saving} className="-mr-3 text-loss">
                    Borrar
                  </Button>
                )}
              </div>
            )}
          </>
        )}

        <ErrorMessage error={error} />
        <FormActions wide onCancel={onClose} saving={saving} submitLabel={step === 1 ? 'Siguiente' : 'Guardar'} />
      </form>
    </Modal>
  )
}
