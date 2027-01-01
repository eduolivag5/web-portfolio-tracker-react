import { ChevronLeft } from 'lucide-react'
import { formatMoney } from '../lib/format'

/** Indicador del paso: dos rayitas, la del paso actual mas larga y verde. */
export function StepDots({ step }: { step: 1 | 2 }) {
  return (
    <div className="flex justify-center gap-1.5" aria-label={`Paso ${step} de 2`} role="img">
      {[1, 2].map((n) => (
        <span
          key={n}
          className={`h-1 rounded-full transition-all duration-300 ease-smooth ${n === step ? 'w-6 bg-primary-400' : 'w-3 bg-white/15'}`}
        />
      ))}
    </div>
  )
}

/** Resumen del primer paso al principio del segundo: tocarlo vuelve atras para cambiarlo. */
export function StepSummary({
  amount,
  description,
  detail,
  tone,
  onBack,
}: {
  amount: string
  description: string
  detail: string
  tone: 'income' | 'expense' | 'transfer'
  onBack: () => void
}) {
  const value = Number(amount.replace(',', '.'))
  return (
    <button
      type="button"
      onClick={onBack}
      className="flex w-full animate-fade-in items-center gap-3 rounded-2xl bg-white/[0.03] px-4 py-3 text-left ring-1 ring-white/[0.07] transition-colors active:bg-white/[0.06]"
    >
      <ChevronLeft className="size-4 shrink-0 text-slate-500" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-slate-100">{description.trim() || 'Sin descripción'}</span>
        <span className="block truncate text-xs text-slate-500">{detail}</span>
      </span>
      <span
        className={`text-lg font-semibold whitespace-nowrap tabular-nums ${
          tone === 'income' ? 'text-income-text' : tone === 'expense' ? 'text-expense-text' : 'text-white'
        }`}
      >
        {Number.isFinite(value) ? formatMoney(value) : amount}
      </span>
    </button>
  )
}
