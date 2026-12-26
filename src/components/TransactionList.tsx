import { Pencil, Trash2 } from 'lucide-react'
import type { Category, Transaction } from '../api/types'
import { formatDayHeading, formatMoney, paymentMethodLabels } from '../lib/format'
import { categoryColor, tint } from '../lib/theme'
import CategoryIcon from './CategoryIcon'
import { SwipeableRow, type SwipeAction } from './SwipeableRow'
import { IconButton } from './ui'

interface Props {
  transactions: Transaction[]
  categories?: Category[]
  onEdit?: (t: Transaction) => void
  onDelete?: (t: Transaction) => void
  /** Agrupa por dia con cabeceras (si no, lista plana). */
  grouped?: boolean
}

const NO_CATEGORY_COLOR = '#64748b'

export function Amount({ t, className = '' }: { t: Transaction; className?: string }) {
  const income = t.type === 'INCOME'
  return (
    <span className={`font-semibold whitespace-nowrap tabular-nums ${income ? 'text-income-text' : 'text-slate-100'} ${className}`}>
      {income ? '+' : '−'}
      {formatMoney(t.amount, t.currency)}
    </span>
  )
}

function Row({ t, categories, onEdit, onDelete }: { t: Transaction } & Omit<Props, 'transactions' | 'grouped'>) {
  const category = categories?.find((c) => c.id === t.categoryId)
  const color = t.categoryId ? categoryColor(category ?? { id: t.categoryId, color: null }) : NO_CATEGORY_COLOR
  // Bizum con destinatario/remitente: "Bizum a Andrea" (gasto) o "Bizum de Andrea" (ingreso)
  const payment =
    t.paymentMethod === 'BIZUM' && t.counterparty
      ? `${paymentMethodLabels.BIZUM} ${t.type === 'INCOME' ? 'de' : 'a'} ${t.counterparty}`
      : t.paymentMethod && paymentMethodLabels[t.paymentMethod]
  // Una devolucion (Bizum que devuelve un gasto) no es un ingreso: se indica en lugar de la categoria
  const meta = [t.reimbursedTransactionId != null ? 'Devolución' : (t.categoryName ?? 'Sin categoría'), t.accountName, payment].filter(Boolean)

  // Movil: deslizar a la izquierda para editar o borrar (y tocar la fila para editar)
  const actions: SwipeAction[] = [
    ...(onEdit ? [{ key: 'edit', label: 'Editar', icon: Pencil, className: 'bg-primary-500 text-white', onClick: () => onEdit(t) }] : []),
    ...(onDelete ? [{ key: 'delete', label: 'Borrar', icon: Trash2, className: 'bg-loss text-white', onClick: () => onDelete(t) }] : []),
  ]

  const content = (
    <div className="group flex items-center gap-4 rounded-2xl px-3 py-3 transition-colors hover:bg-white/[0.025]">
      <span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ backgroundColor: tint(color, 0.14), color }}>
        <CategoryIcon name={t.categoryName} className="size-[18px]" strokeWidth={2} />
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-100">{t.description}</p>
        <p className="mt-0.5 truncate text-xs text-slate-500">{meta.join(' · ')}</p>
      </div>

      <Amount t={t} className="text-sm" />

      {(onEdit || onDelete) && (
        <div className="flex gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:hidden">
          {onEdit && <IconButton icon={Pencil} label="Editar" onClick={() => onEdit(t)} />}
          {onDelete && <IconButton icon={Trash2} label="Borrar" tone="danger" onClick={() => onDelete(t)} />}
        </div>
      )}
    </div>
  )

  return (
    <li className="-mx-3">
      {actions.length > 0 ? (
        <SwipeableRow actions={actions} onTap={onEdit && (() => onEdit(t))}>
          {content}
        </SwipeableRow>
      ) : (
        content
      )}
    </li>
  )
}

export default function TransactionList({ transactions, grouped = false, ...rowProps }: Props) {
  if (!grouped) {
    return (
      <ul>
        {transactions.map((t) => (
          <Row key={t.id} t={t} {...rowProps} />
        ))}
      </ul>
    )
  }

  const hasActions = Boolean(rowProps.onEdit || rowProps.onDelete)
  // La API los devuelve del mas reciente al mas antiguo: se agrupan conservando ese orden
  const days: { date: string; items: Transaction[] }[] = []
  for (const t of transactions) {
    const last = days[days.length - 1]
    if (last?.date === t.transactionDate) last.items.push(t)
    else days.push({ date: t.transactionDate, items: [t] })
  }

  return (
    <div className="space-y-6">
      {days.map((day) => {
        const net = day.items.reduce((sum, t) => sum + (t.type === 'INCOME' ? t.netAmount : -t.netAmount), 0)
        return (
          <section key={day.date}>
            {/* El total del dia se alinea con los importes (deja el hueco de los botones) */}
            <div className={`flex items-center justify-between border-b border-white/[0.07] pb-2 text-xs ${hasActions ? 'pr-[82px]' : ''}`}>
              <h3 className="font-semibold text-slate-300">{formatDayHeading(day.date)}</h3>
              <span className="text-slate-500 tabular-nums">
                {net >= 0 ? '+' : '−'}
                {formatMoney(Math.abs(net))}
              </span>
            </div>
            <ul className="mt-1">
              {day.items.map((t) => (
                <Row key={t.id} t={t} {...rowProps} />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
