import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Pencil, Plus, Tag, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { categoriesApi, transactionsApi } from '../api/endpoints'
import type { Category, TransactionType } from '../api/types'
import { Donut, DonutAmount, type DonutSlice } from '../components/Donut'
import { Button, Delta, EmptyState, ErrorMessage, Field, FormActions, IconButton, LoadingRows, Modal, PageHeader, Section, Segmented, Skeleton, Tabs } from '../components/ui'
import { SwipeableRow, type SwipeAction } from '../components/SwipeableRow'
import { useApi } from '../hooks/useApi'
import { currentMonth, formatMoney, formatMonth, formatMonthShort, monthRange, shiftMonth } from '../lib/format'
import { inputClass } from '../lib/styles'
import CategoryIcon from '../components/CategoryIcon'
import { categoricalPalette, categoryColor, tint } from '../lib/theme'

const NO_CATEGORY_COLOR = '#64748b'

interface Row {
  category: Category | null
  amount: number
  previous: number
  count: number
}

export default function Categories() {
  const [month, setMonth] = useState(currentMonth())
  const [type, setType] = useState<TransactionType>('EXPENSE')
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const [actionError, setActionError] = useState<unknown>()

  const prevMonth = shiftMonth(month, -1)
  const from = monthRange(prevMonth).from
  const to = monthRange(month).to
  const categories = useApi(['categories'], () => categoriesApi.list())
  // Cada resultado lleva su mes: al cambiar de mes se sigue viendo el anterior (atenuado) hasta que llega el nuevo
  const transactions = useApi(['transactions', 'month', month], async () => ({ month, list: await transactionsApi.list({ from, to }) }))
  const shownMonth = transactions.data?.month ?? month
  const stale = transactions.data !== undefined && transactions.loading

  async function handleDelete(c: Category) {
    if (!confirm(`¿Eliminar la categoría "${c.name}"? Sus movimientos se quedarán sin categoría.`)) return
    try {
      await categoriesApi.remove(c.id)
      categories.reload()
    } catch (err) {
      setActionError(err)
    }
  }

  const list = categories.data ?? []
  const ofType = list.filter((c) => c.type === type)

  // Importe, importe del mes anterior y numero de movimientos de cada categoria
  const rows = new Map<number | 'none', Row>(ofType.map((c) => [c.id, { category: c, amount: 0, previous: 0, count: 0 }]))
  for (const t of transactions.data?.list ?? []) {
    if (t.type !== type) continue
    const key = t.categoryId ?? 'none'
    const row = rows.get(key) ?? { category: null, amount: 0, previous: 0, count: 0 }
    if (t.transactionDate.startsWith(shownMonth)) {
      row.amount += t.netAmount
      row.count += 1
    } else {
      row.previous += t.netAmount
    }
    rows.set(key, row)
  }
  const ranked = [...rows.values()].filter((r) => r.category || r.amount > 0).sort((a, b) => b.amount - a.amount || (a.category?.name ?? '').localeCompare(b.category?.name ?? ''))
  const total = ranked.reduce((sum, r) => sum + r.amount, 0)
  const previousTotal = ranked.reduce((sum, r) => sum + r.previous, 0)
  const withAmount = ranked.filter((r) => r.amount > 0)

  const colorOf = (r: Row) => (r.category ? categoryColor(r.category) : NO_CATEGORY_COLOR)
  const slices = withAmount.map((r) => ({
    key: String(r.category?.id ?? 'none'),
    name: r.category?.name ?? 'Sin categoría',
    value: r.amount,
    color: colorOf(r),
    count: 1,
  }))
  // Las 6 que mas pesan y el resto juntas en "Otras" (en el ranking de abajo estan todas)
  const legend =
    slices.length <= 7
      ? slices
      : [
          ...slices.slice(0, 6),
          { key: 'rest', name: 'Otras', value: slices.slice(6).reduce((sum, x) => sum + x.value, 0), color: NO_CATEGORY_COLOR, count: slices.length - 6 },
        ]
  const donutSlices: DonutSlice[] = legend.map((x) => ({ key: x.key, label: x.name, value: x.value, color: x.color }))

  const isExpense = type === 'EXPENSE'
  const prevLabel = formatMonthShort(shiftMonth(shownMonth, -1))
  const loading = categories.data === undefined || (transactions.data === undefined && !transactions.error)

  return (
    <>
      <PageHeader
        title="Categorías"
        fab={{ label: 'Nueva categoría', onClick: () => setEditing('new') }}
        actions={
          <>
            <div className="flex items-center gap-1 rounded-full bg-white/[0.04] p-1 ring-1 ring-white/[0.07]">
              <button type="button" className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-white/5 hover:text-white" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Mes anterior">
                <ChevronLeft className="size-4" />
              </button>
              <span className="w-36 text-center text-sm font-semibold text-white">{formatMonth(month)}</span>
              <button type="button" className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-white/5 hover:text-white" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Mes siguiente">
                <ChevronRight className="size-4" />
              </button>
            </div>
            <Button icon={Plus} onClick={() => setEditing('new')}>
              Nueva
            </Button>
          </>
        }
      />

      <div className="mb-8">
        <Tabs
          value={type}
          onChange={setType}
          options={[
            { value: 'EXPENSE', label: 'Gastos', count: list.filter((c) => c.type === 'EXPENSE').length },
            { value: 'INCOME', label: 'Ingresos', count: list.filter((c) => c.type === 'INCOME').length },
          ]}
        />
      </div>

      {actionError != null && (
        <div className="mb-6">
          <ErrorMessage error={actionError} />
        </div>
      )}

      {categories.error ? (
        <ErrorMessage error={categories.error} />
      ) : loading ? (
        <CategoriesSkeleton />
      ) : (
        <div className={`transition-opacity duration-200 ${stale ? 'opacity-50' : ''}`}>
          {/* Cabecera: donut con el reparto y el total en el centro; al lado, las categorias con su peso */}
          <section className="animate-rise mb-10 rounded-3xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06] sm:p-7">
            {slices.length === 0 ? (
              <div className="grid min-h-64 place-items-center">
                <EmptyState title={`Sin ${isExpense ? 'gastos' : 'ingresos'} en ${formatMonth(shownMonth).toLowerCase()}`} icon={Tag} />
              </div>
            ) : (
              <div className="flex flex-col items-center gap-8 lg:flex-row lg:gap-12">
                <Donut slices={donutSlices} total={total}>
                  <p className="text-xs font-medium text-slate-500">{isExpense ? 'Gastado' : 'Ingresado'}</p>
                  <DonutAmount text={formatMoney(total)} />
                  <div className="mt-1">
                    <Delta current={total} previous={previousTotal} upIsGood={!isExpense} label={prevLabel} />
                  </div>
                </Donut>

                <div className="w-full min-w-0 flex-1">
                  <ul className="space-y-1">
                    {legend.map((x) => (
                      <li key={x.key} className="flex items-center gap-3 py-2">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ backgroundColor: tint(x.color, 0.14), color: x.color }}>
                          {x.key === 'rest' ? <span className="text-xs font-semibold">+{x.count}</span> : <CategoryIcon name={x.name} className="size-4" strokeWidth={2} />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="truncate text-sm font-medium text-slate-100">{x.name}</span>
                            <span className="shrink-0 text-sm font-semibold text-white tabular-nums">{formatMoney(x.value)}</span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-2.5">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                              <div className="h-full rounded-full transition-[width] duration-700 ease-smooth" style={{ width: `${(x.value / total) * 100}%`, backgroundColor: x.color }} />
                            </div>
                            <span className="w-9 shrink-0 text-right text-xs text-slate-500 tabular-nums">{Math.round((x.value / total) * 100)}%</span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <dl className="mt-4 flex gap-8 border-t border-white/[0.07] pt-4 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500">Con movimientos</dt>
                      <dd className="font-semibold text-slate-100 tabular-nums">
                        {withAmount.filter((r) => r.category).length} de {ofType.length}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Movimientos</dt>
                      <dd className="font-semibold text-slate-100 tabular-nums">{ranked.reduce((sum, r) => sum + r.count, 0)}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            )}
          </section>

          {/* Ranking */}
          <Section title="Ranking" subtitle={`${ranked.length} categorías`}>
            {ranked.length === 0 ? (
              <EmptyState title={`Aún no tienes categorías de ${isExpense ? 'gastos' : 'ingresos'}`} icon={Tag}>
                Crea la primera para empezar a clasificar.
              </EmptyState>
            ) : (
              <div>
                <div className="hidden grid-cols-[2rem_minmax(0,1.6fr)_6rem_8rem_minmax(0,1fr)_8rem_4.5rem] gap-x-5 pb-3 text-[11px] font-semibold tracking-[0.12em] text-slate-500 uppercase md:grid">
                  <span>#</span>
                  <span>Categoría</span>
                  <span className="text-right">Movs.</span>
                  <span className="text-right">vs {prevLabel}</span>
                  <span>Peso</span>
                  <span className="text-right">Importe</span>
                  <span />
                </div>
                <ol className="border-t border-white/[0.07]">
                  {ranked.map((r, i) => (
                    <RankRow
                      key={r.category?.id ?? 'none'}
                      row={r}
                      rank={r.amount > 0 ? i + 1 : null}
                      total={total}
                      color={colorOf(r)}
                      upIsGood={!isExpense}
                      onEdit={r.category ? () => setEditing(r.category) : undefined}
                      onDelete={r.category ? () => handleDelete(r.category as Category) : undefined}
                    />
                  ))}
                </ol>
                <button
                  type="button"
                  onClick={() => setEditing('new')}
                  className="mt-3 inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-slate-500 transition-colors hover:bg-white/[0.04] hover:text-primary-300"
                >
                  <Plus className="size-4" /> Añadir categoría de {isExpense ? 'gastos' : 'ingresos'}
                </button>
              </div>
            )}
          </Section>
        </div>
      )}

      {editing && (
        <Modal title={editing === 'new' ? 'Nueva categoría' : 'Editar categoría'} onClose={() => setEditing(null)}>
          <CategoryForm
            category={editing === 'new' ? undefined : editing}
            defaultType={type}
            defaultColor={categoricalPalette[list.length % categoricalPalette.length]}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null)
              categories.reload()
            }}
          />
        </Modal>
      )}
    </>
  )
}

/** Hueco de carga con la forma de la pagina: total del mes, resumen, mapa y ranking. */
function CategoriesSkeleton() {
  return (
    <div aria-busy>
      <div className="mb-10 flex flex-col items-center gap-8 rounded-3xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06] sm:p-7 lg:flex-row lg:gap-12">
        <Skeleton className="size-64 shrink-0 rounded-full sm:size-72" />
        <div className="w-full flex-1 space-y-5">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-xl" />
          ))}
        </div>
      </div>
      <Skeleton className="mb-6 h-5 w-24" />
      <LoadingRows rows={6} avatar="size-8" />
    </div>
  )
}

function RankRow({
  row,
  rank,
  total,
  color,
  upIsGood,
  onEdit,
  onDelete,
}: {
  row: Row
  rank: number | null
  total: number
  color: string
  upIsGood: boolean
  onEdit?: () => void
  onDelete?: () => void
}) {
  const share = total > 0 ? (row.amount / total) * 100 : 0
  const change = row.previous > 0 ? ((row.amount - row.previous) / row.previous) * 100 : null
  const empty = row.amount === 0

  // Movil: deslizar a la izquierda para editar o borrar (y tocar la fila para editar)
  const actions: SwipeAction[] = [
    ...(onEdit ? [{ key: 'edit', label: 'Editar', icon: Pencil, className: 'bg-slate-600 text-white', onClick: onEdit }] : []),
    ...(onDelete ? [{ key: 'delete', label: 'Borrar', icon: Trash2, className: 'bg-loss text-white', onClick: onDelete }] : []),
  ]

  const content = (
    <div
      className={`group grid grid-cols-[2rem_minmax(0,1fr)_auto_4.5rem] items-center gap-x-5 py-3.5 md:grid-cols-[2rem_minmax(0,1.6fr)_6rem_8rem_minmax(0,1fr)_8rem_4.5rem] pointer-coarse:grid-cols-[2rem_minmax(0,1fr)_auto] md:pointer-coarse:grid-cols-[2rem_minmax(0,1.6fr)_6rem_8rem_minmax(0,1fr)_8rem] ${
        empty ? 'text-slate-500' : ''
      }`}
    >
      <span className="text-sm font-semibold text-slate-600 tabular-nums">{rank ? String(rank).padStart(2, '0') : '—'}</span>

      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ backgroundColor: tint(color, empty ? 0.07 : 0.15), color }}>
          {row.category ? <CategoryIcon name={row.category.name} className="size-[18px]" /> : <Tag className="size-[18px]" />}
        </span>
        <div className="min-w-0">
          <p className={`truncate text-sm font-semibold ${empty ? 'text-slate-400' : 'text-slate-100'}`}>{row.category?.name ?? 'Sin categoría'}</p>
          <p className="truncate text-xs text-slate-500">{row.category ? row.category.description || '—' : 'Movimientos sin clasificar'}</p>
        </div>
      </div>

      <span className="hidden text-right text-sm text-slate-400 tabular-nums md:block">{row.count}</span>

      <span className="hidden justify-end md:flex">
        {change === null ? (
          <span className="text-xs text-slate-600">{row.amount > 0 ? 'Nuevo' : '—'}</span>
        ) : Math.abs(change) < 0.5 ? (
          <span className="text-xs text-slate-400">=</span>
        ) : (
          <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${change > 0 === upIsGood ? 'text-gain' : 'text-loss'}`}>
            {change > 0 ? <ArrowUpRight className="size-3.5" strokeWidth={2.5} /> : <ArrowDownRight className="size-3.5" strokeWidth={2.5} />}
            {Math.abs(change).toLocaleString('es-ES', { maximumFractionDigits: 0 })}%
          </span>
        )}
      </span>

      <div className="hidden items-center gap-3 md:flex">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full rounded-full" style={{ width: `${share}%`, backgroundColor: color }} />
        </div>
        <span className="w-9 text-right text-xs text-slate-500 tabular-nums">{Math.round(share)}%</span>
      </div>

      <span className={`text-right text-sm font-semibold tabular-nums ${empty ? 'text-slate-500' : 'text-white'}`}>{formatMoney(row.amount)}</span>

      <div className="flex justify-end gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:hidden">
        {onEdit && <IconButton icon={Pencil} label="Editar" onClick={onEdit} />}
        {onDelete && <IconButton icon={Trash2} label="Borrar" tone="danger" onClick={onDelete} />}
      </div>
    </div>
  )

  return (
    <li className="border-b border-white/[0.05]">
      {actions.length > 0 ? (
        <SwipeableRow actions={actions} onTap={onEdit}>
          {content}
        </SwipeableRow>
      ) : (
        content
      )}
    </li>
  )
}

function CategoryForm({
  category,
  defaultType,
  defaultColor,
  onSaved,
  onCancel,
}: {
  category?: Category
  defaultType: TransactionType
  defaultColor: string
  onSaved: () => void
  onCancel: () => void
}) {
  const [name, setName] = useState(category?.name ?? '')
  const [type, setType] = useState<TransactionType>(category?.type ?? defaultType)
  const [color, setColor] = useState(category ? categoryColor(category) : defaultColor)
  const [description, setDescription] = useState(category?.description ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(undefined)
    const data = { name: name.trim(), type, color: color.toUpperCase(), description: description.trim() || null }
    try {
      if (category) await categoriesApi.update(category.id, data)
      else await categoriesApi.create(data)
      onSaved()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Vista previa: el icono se elige solo segun el nombre */}
      <div className="flex flex-col items-center gap-3 py-2 text-center">
        <span className="grid size-16 place-items-center rounded-full transition-colors" style={{ backgroundColor: tint(color, 0.16), color }}>
          <CategoryIcon name={name} className="size-7" />
        </span>
        <div>
          <p className="font-semibold text-white">{name || 'Nueva categoría'}</p>
        </div>
      </div>

      <div className="flex justify-center">
        <Segmented
          value={type}
          onChange={setType}
          options={[
            { value: 'EXPENSE', label: 'Gasto' },
            { value: 'INCOME', label: 'Ingreso' },
          ]}
        />
      </div>

      <Field label="Nombre">
        <input className={inputClass} required maxLength={100} placeholder="Supermercado" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>

      <div>
        <span className="mb-2 block text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">Color</span>
        <div className="flex flex-wrap items-center gap-2.5">
          {categoricalPalette.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              onClick={() => setColor(c)}
              className={`size-8 rounded-full transition-transform hover:scale-110 ${color.toLowerCase() === c ? 'ring-2 ring-white ring-offset-2 ring-offset-[#131315]' : ''}`}
              style={{ backgroundColor: c }}
            />
          ))}
          <label className="relative grid size-8 cursor-pointer place-items-center rounded-full ring-1 ring-white/20 hover:ring-white/40" title="Otro color">
            <Plus className="size-4 text-slate-400" />
            <input type="color" className="absolute inset-0 cursor-pointer opacity-0" value={color} onChange={(e) => setColor(e.target.value)} />
          </label>
        </div>
      </div>

      <Field label="Descripción">
        <input className={inputClass} maxLength={255} placeholder="Opcional" value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <ErrorMessage error={error} />
      <FormActions onCancel={onCancel} saving={saving} />
    </form>
  )
}
