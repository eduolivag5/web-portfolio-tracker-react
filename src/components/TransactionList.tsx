import { ArrowDownRight, ArrowLeftRight, ArrowRight, ArrowUpRight, Check, ChevronDown, Pencil, Repeat, Tag, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Category, Transaction, Transfer } from '../api/types'
import { formatDate, formatDayHeading, formatMoney, paymentMethodLabels } from '../lib/format'
import { transactionsApi } from '../api/endpoints'
import { useApi } from '../hooks/useApi'
import type { Planned } from '../lib/planned'
import { merchantLogo } from '../lib/merchants'
import { isRefund } from '../lib/refunds'
import { categoryColor, tint } from '../lib/theme'
import CategoryIcon from './CategoryIcon'
import { MerchantAvatar } from './MerchantAvatar'
import { SwipeableRow, type SwipeAction } from './SwipeableRow'
import { ErrorMessage, IconButton } from './ui'

interface Props {
  transactions: Transaction[]
  categories?: Category[]
  onEdit?: (t: Transaction) => void
  onDelete?: (t: Transaction) => void
  /** Modo seleccion: cada movimiento lleva un circulo y tocarlo lo marca o desmarca (en vez de editarlo). */
  selectedIds?: ReadonlySet<number>
  onToggleSelect?: (t: Transaction) => void
  /** Agrupa por dia con cabeceras (si no, lista plana). */
  grouped?: boolean
  /** Con grouped: cada dia en su propia tarjeta, que se puede plegar tocando la cabecera. */
  dayCards?: boolean
  /** Muestra como mucho estos movimientos (contados ya sin las devoluciones, que van dentro de su gasto). */
  limit?: number
  /** Traspasos entre cuentas propias, que se mezclan por fecha con los movimientos (solo en la lista por dias). */
  transfers?: Transfer[]
  onEditTransfer?: (t: Transfer) => void
  onDeleteTransfer?: (t: Transfer) => void
  /** Recurrentes previstos que aun no se han apuntado (solo en la lista por dias): se ven atenuados y no suman. */
  planned?: Planned[]
  onOpenPlanned?: (p: Planned) => void
  /** Movimiento recien guardado: se ilumina un momento y, si no se ve, se desplaza hasta el. */
  highlightId?: number | null
}

const NO_CATEGORY_COLOR = '#64748b'

/** Texto del medio de pago: "Bizum a Andrea" (gasto), "Bizum de Andrea" (ingreso), "Tarjeta"... */
function paymentLabel(t: Transaction): string | null {
  if (t.paymentMethod === 'BIZUM' && t.counterparty) return `${paymentMethodLabels.BIZUM} ${t.type === 'INCOME' ? 'de' : 'a'} ${t.counterparty}`
  return t.paymentMethod ? paymentMethodLabels[t.paymentMethod] : null
}

/**
 * Importe de un movimiento. En un gasto con devoluciones (Bizum que te devuelven) se ve lo que te ha costado de
 * verdad y, debajo, lo que pagaste.
 */
export function Amount({ t, className = '' }: { t: Transaction; className?: string }) {
  const income = t.type === 'INCOME'
  const reimbursed = !income && t.reimbursedAmount > 0
  const value = (
    <span className={`font-semibold whitespace-nowrap tabular-nums ${income ? 'text-income-text' : 'text-slate-100'} ${className}`}>
      {income ? '+' : '−'}
      {formatMoney(reimbursed ? t.netAmount : t.amount, t.currency)}
    </span>
  )
  if (!reimbursed) return value
  return (
    <span className="flex flex-col items-end">
      {value}
      <span className="text-[11px] whitespace-nowrap text-slate-500 tabular-nums">
        pagaste {formatMoney(t.amount, t.currency)}
      </span>
    </span>
  )
}

type RowProps = { t: Transaction; /** Botones de editar y borrar al pasar el raton (en las tarjetas por dia no, para que el importe quede alineado con el total del dia). */ inlineActions?: boolean } & Pick<Props, 'categories' | 'onEdit' | 'onDelete' | 'selectedIds' | 'onToggleSelect' | 'highlightId'>

/** Recurrente previsto: atenuado y con borde discontinuo, porque aun no ha pasado. Tocarlo lleva a gestionarlo. */
function PlannedRow({ p, onOpen }: { p: Planned; onOpen?: (p: Planned) => void }) {
  const Icon = p.kind === 'INCOME' ? ArrowUpRight : p.kind === 'EXPENSE' ? ArrowDownRight : ArrowLeftRight
  const logo = p.kind !== 'TRANSFER' ? merchantLogo(p.description) : undefined
  const content = (
    <>
      {logo ? (
        <span className="opacity-60">
          <MerchantAvatar logo={logo} />
        </span>
      ) : (
        <span className="grid size-10 shrink-0 place-items-center rounded-full border border-dashed border-white/20 text-slate-500">
          <Icon className="size-[18px]" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-medium text-slate-300">
          <Repeat className="size-3.5 shrink-0 text-slate-500" aria-hidden />
          <span className="truncate">{p.description}</span>
        </p>
        <p className="mt-0.5 truncate text-xs text-slate-500">
          <span className="font-medium text-slate-400">Previsto</span> · {p.detail}
        </p>
      </div>
      <span className="text-sm font-semibold whitespace-nowrap text-slate-500 tabular-nums">
        {p.kind === 'INCOME' ? '+' : p.kind === 'EXPENSE' ? '−' : ''}
        {formatMoney(p.amount, p.currency)}
      </span>
    </>
  )
  return (
    <li className="-mx-3">
      {onOpen ? (
        <button type="button" onClick={() => onOpen(p)} className="flex w-full items-center gap-4 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-white/[0.025]">
          {content}
        </button>
      ) : (
        <div className="flex items-center gap-4 px-3 py-3">{content}</div>
      )}
    </li>
  )
}

/** Traspaso entre cuentas propias: ni ingreso ni gasto, en tono neutro y con las dos cuentas. */
function TransferRow({ t, onEdit, onDelete }: { t: Transfer; onEdit?: (t: Transfer) => void; onDelete?: (t: Transfer) => void }) {
  const actions: SwipeAction[] = [
    ...(onEdit ? [{ key: 'edit', label: 'Editar', icon: Pencil, className: 'bg-slate-600 text-white', onClick: () => onEdit(t) }] : []),
    ...(onDelete ? [{ key: 'delete', label: 'Borrar', icon: Trash2, className: 'bg-loss text-white', onClick: () => onDelete(t) }] : []),
  ]
  const content = (
    <div className="group flex items-center gap-4 rounded-2xl px-3 py-3 transition-colors hover:bg-white/[0.025]">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-400/12 text-primary-300">
        <ArrowLeftRight className="size-[18px]" strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-medium text-slate-100">
          {t.recurringTransferId != null && <Repeat className="size-3.5 shrink-0 text-slate-500" aria-label="Recurrente" />}
          <span className="truncate">{t.description || 'Traspaso'}</span>
        </p>
        <p className="mt-0.5 truncate text-xs text-slate-500">
          {t.fromAccountName ?? 'Cuenta borrada'} <ArrowRight aria-hidden className="inline size-3 align-[-1px]" />
          <span className="sr-only">a</span> {t.toAccountName ?? 'Cuenta borrada'}
        </p>
      </div>
      <span className="text-sm font-semibold whitespace-nowrap text-slate-300 tabular-nums">{formatMoney(t.amount, t.currency)}</span>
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

function Row({ t, categories, onEdit, onDelete, selectedIds, onToggleSelect, highlightId, inlineActions = true }: RowProps) {
  const [expanded, setExpanded] = useState(false)
  const highlighted = highlightId === t.id
  const rowRef = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (!highlighted) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    rowRef.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
  }, [highlighted])
  const selecting = onToggleSelect !== undefined
  const selected = selectedIds?.has(t.id) ?? false
  const category = categories?.find((c) => c.id === t.categoryId)
  const color = t.categoryId ? categoryColor(category ?? { id: t.categoryId, color: null }) : NO_CATEGORY_COLOR
  const meta = [t.categoryName ?? 'Sin categoría', t.accountName, paymentLabel(t)].filter(Boolean)
  const logo = merchantLogo(t.description)
  const reimbursed = t.type === 'EXPENSE' && t.reimbursedAmount > 0

  // Movil: deslizar a la izquierda para editar o borrar (y tocar la fila para editar)
  const actions: SwipeAction[] = [
    ...(onEdit ? [{ key: 'edit', label: 'Editar', icon: Pencil, className: 'bg-slate-600 text-white', onClick: () => onEdit(t) }] : []),
    ...(onDelete ? [{ key: 'delete', label: 'Borrar', icon: Trash2, className: 'bg-loss text-white', onClick: () => onDelete(t) }] : []),
  ]

  const content = (
    <div
      className={`group flex items-center gap-4 rounded-2xl px-3 py-3 transition-colors ${selected ? 'bg-primary-400/[0.07]' : 'hover:bg-white/[0.025]'} ${highlighted ? 'animate-saved' : ''}`}
    >
      {selecting && (
        <span
          aria-hidden
          className={`grid size-5 shrink-0 place-items-center rounded-full transition-colors duration-150 ${
            selected ? 'bg-primary-400 text-slate-950' : 'ring-2 ring-white/20'
          }`}
        >
          {selected && <Check className="size-3.5" strokeWidth={3} />}
        </span>
      )}
      {/* Si la descripcion es de una marca conocida (Netflix, Mercadona...), su logo; si no, el icono de la categoria */}
      {logo ? (
        <MerchantAvatar logo={logo} />
      ) : (
        <span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ backgroundColor: tint(color, 0.14), color }}>
          <CategoryIcon name={t.categoryName} className="size-[18px]" strokeWidth={2} />
        </span>
      )}

      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-medium text-slate-100">
          {t.recurringTransactionId != null && <Repeat className="size-3.5 shrink-0 text-slate-500" aria-label="Recurrente" />}
          <span className="truncate">{t.description}</span>
        </p>
        <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
          {t.groupName && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-400/10 px-1.5 py-px font-medium text-primary-200">
              <Tag className="size-3" />
              {t.groupName}
            </span>
          )}
          <span className="truncate">{meta.join(' · ')}</span>
        </p>
        {reimbursed && (
          <button
            type="button"
            onClick={(e) => {
              // En modo seleccion, desplegar las devoluciones no marca el movimiento
              e.stopPropagation()
              setExpanded((v) => !v)
            }}
            aria-expanded={expanded}
            className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-income-text/10 px-2 py-0.5 text-[11px] font-medium text-income-text transition-colors hover:bg-income-text/15"
          >
            Te devolvieron {formatMoney(t.reimbursedAmount, t.currency)}
            <ChevronDown className={`size-3 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      <Amount t={t} className="text-sm" />

      {inlineActions && !selecting && (onEdit || onDelete) && (
        <div className="flex gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:hidden">
          {onEdit && <IconButton icon={Pencil} label="Editar" onClick={() => onEdit(t)} />}
          {onDelete && <IconButton icon={Trash2} label="Borrar" tone="danger" onClick={() => onDelete(t)} />}
        </div>
      )}
    </div>
  )

  return (
    <li ref={rowRef} className="-mx-3">
      {selecting ? (
        <div
          role="checkbox"
          aria-checked={selected}
          tabIndex={0}
          className="cursor-pointer select-none"
          onClick={() => onToggleSelect(t)}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault()
              onToggleSelect(t)
            }
          }}
        >
          {content}
        </div>
      ) : actions.length > 0 ? (
        <SwipeableRow actions={actions} onTap={onEdit && (() => onEdit(t))}>
          {content}
        </SwipeableRow>
      ) : (
        content
      )}
      {expanded && <RefundList expenseId={t.id} onEdit={onEdit} onDelete={onDelete} />}
    </li>
  )
}

/** Devoluciones de un gasto, pedidas a la API al desplegarlo: asi salen todas, aunque sean de otro mes. */
function RefundList({ expenseId, onEdit, onDelete }: { expenseId: number } & Pick<Props, 'onEdit' | 'onDelete'>) {
  const refunds = useApi(['transactions', 'reimbursements', expenseId], () => transactionsApi.reimbursements(expenseId))
  return (
    <ul className="mr-3 mb-2 ml-[3.75rem] border-l border-white/[0.08] pl-3">
      {refunds.error ? (
        <li className="px-2 py-1.5">
          <ErrorMessage error={refunds.error} />
        </li>
      ) : !refunds.data ? (
        <li className="px-2 py-1.5 text-[11px] text-slate-500">Cargando…</li>
      ) : (
        refunds.data.map((r) => <RefundRow key={r.id} r={r} onEdit={onEdit} onDelete={onDelete} />)
      )}
    </ul>
  )
}

/** Una devolucion dentro de su gasto: quien y cuando la devolvio. Tocarla la abre para editarla. */
function RefundRow({ r, onEdit, onDelete }: { r: Transaction } & Pick<Props, 'onEdit' | 'onDelete'>) {
  const info = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs text-slate-300">{paymentLabel(r) ?? r.description}</span>
        <span className="block truncate text-[11px] text-slate-500">
          {formatDate(r.transactionDate)}
          {paymentLabel(r) && r.description ? ` · ${r.description}` : ''}
        </span>
      </span>
      <span className="text-xs font-semibold whitespace-nowrap text-income-text tabular-nums">+{formatMoney(r.amount, r.currency)}</span>
    </>
  )
  return (
    <li className="group/refund flex items-center gap-1">
      {onEdit ? (
        <button type="button" onClick={() => onEdit(r)} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-white/[0.03]">
          {info}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3 px-2 py-1.5">{info}</div>
      )}
      {onDelete && (
        <span className="opacity-0 transition-opacity group-hover/refund:opacity-100 group-focus-within/refund:opacity-100 pointer-coarse:opacity-100">
          <IconButton icon={Trash2} label="Borrar devolución" tone="danger" onClick={() => onDelete(r)} />
        </span>
      )}
    </li>
  )
}

type Item =
  | { kind: 'transaction'; date: string; t: Transaction }
  | { kind: 'transfer'; date: string; t: Transfer }
  | { kind: 'planned'; date: string; t: Planned }

export default function TransactionList({
  transactions,
  grouped = false,
  dayCards = false,
  limit,
  transfers = [],
  onEditTransfer,
  onDeleteTransfer,
  planned = [],
  onOpenPlanned,
  ...rowProps
}: Props) {
  // Las devoluciones van dentro de su gasto (se ven al desplegarlo): nunca salen como movimientos sueltos
  const shown = transactions.filter((t) => !isRefund(t)).slice(0, limit)
  const row = (t: Transaction) => <Row key={t.id} t={t} {...rowProps} inlineActions={!dayCards} />

  if (!grouped) return <ul>{shown.map(row)}</ul>

  // Movimientos y traspasos, del mas reciente al mas antiguo (sort es estable: dentro del dia se respeta el orden de la API)
  const items: Item[] = [
    ...shown.map((t) => ({ kind: 'transaction' as const, date: t.transactionDate, t })),
    ...transfers.map((t) => ({ kind: 'transfer' as const, date: t.transferDate, t })),
    ...planned.map((t) => ({ kind: 'planned' as const, date: t.date, t })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  const hasActions = Boolean(rowProps.onEdit || rowProps.onDelete)
  // La API los devuelve del mas reciente al mas antiguo: se agrupan conservando ese orden
  const days: { date: string; items: Item[] }[] = []
  for (const item of items) {
    const last = days[days.length - 1]
    if (last?.date === item.date) last.items.push(item)
    else days.push({ date: item.date, items: [item] })
  }

  return (
    <div className={dayCards ? 'space-y-3' : 'space-y-6'}>
      {days.map((day) => {
        // Los traspasos no cambian el total del dia: el dinero sigue siendo tuyo
        // (ni los previstos, que aun no han pasado)
        const net = day.items.reduce((sum, i) => (i.kind !== 'transaction' ? sum : sum + (i.t.type === 'INCOME' ? i.t.netAmount : -i.t.netAmount)), 0)
        const onlyPlanned = day.items.every((i) => i.kind === 'planned')
        const list = (
          <ul className={dayCards ? 'px-5 pb-2' : 'mt-1'}>
            {day.items.map((i) =>
              i.kind === 'transaction' ? (
                row(i.t)
              ) : i.kind === 'transfer' ? (
                <TransferRow key={`transfer-${i.t.id}`} t={i.t} onEdit={onEditTransfer} onDelete={onDeleteTransfer} />
              ) : (
                <PlannedRow key={i.t.key} p={i.t} onOpen={onOpenPlanned} />
              ),
            )}
          </ul>
        )
        if (dayCards) {
          return (
            <DayCard key={day.date} title={formatDayHeading(day.date)} net={onlyPlanned ? null : net}>
              {list}
            </DayCard>
          )
        }
        return (
          <section key={day.date}>
            {/* El total del dia se alinea con los importes (deja el hueco de los botones) */}
            <div className={`flex items-center justify-between border-b border-white/[0.07] pb-2 text-xs ${hasActions ? 'pr-[82px]' : ''}`}>
              <h3 className="font-semibold text-slate-300">{formatDayHeading(day.date)}</h3>
              {onlyPlanned ? (
                <span className="text-slate-600">Previsto</span>
              ) : (
                <span className="text-slate-500 tabular-nums">
                  {net >= 0 ? '+' : '−'}
                  {formatMoney(Math.abs(net))}
                </span>
              )}
            </div>
            {list}
          </section>
        )
      })}
    </div>
  )
}

/**
 * Un dia en su tarjeta: cabecera con el dia, lo que suma (en el color de gasto o ingreso) y una flecha para plegarlo.
 * Se pliega animando la altura (grid de 1fr a 0fr), sin medir nada.
 */
function DayCard({ title, net, children }: { title: string; net: number | null; children: ReactNode }) {
  const [open, setOpen] = useState(true)
  return (
    <section className="rounded-3xl bg-white/[0.03] ring-1 ring-white/[0.06]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-5 py-3.5 text-left"
      >
        {/* La flecha va delante del dia: asi el total queda en el mismo borde que los importes de debajo */}
        <ChevronDown className={`size-4 shrink-0 text-slate-500 transition-transform duration-300 ease-smooth ${open ? '' : '-rotate-90'}`} />
        <h3 className="flex-1 text-sm font-semibold text-white">{title}</h3>
        {net === null ? (
          <span className="text-xs text-slate-600">Previsto</span>
        ) : (
          <span className={`text-sm font-semibold tabular-nums ${net >= 0 ? 'text-income-text' : 'text-expense-text'}`}>
            {net >= 0 ? '+' : '−'}
            {formatMoney(Math.abs(net))}
          </span>
        )}
      </button>
      <div className={`grid transition-[grid-template-rows] duration-300 ease-smooth ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="min-h-0 overflow-hidden" inert={!open}>
          {children}
        </div>
      </div>
    </section>
  )
}
