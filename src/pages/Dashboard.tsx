import { ArrowRight, ChartPie, Eye, EyeOff, LineChart, ShieldCheck, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { queries } from '../api/queries'
import type { NetWorth, NetWorthEvolution, Transaction } from '../api/types'
import { CashflowChart, CategoryDonut, NetWorthChart, type CashflowPoint, type Slice } from '../components/charts'
import { AccountAvatar } from '../components/AccountAvatar'
import TransactionList from '../components/TransactionList'
import { Button, Delta, EmptyState, ErrorMessage, Kpi, KpiStrip, Loading, LoadingRows, Modal, PageHeader, Section, Skeleton } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { accountTypeLabels, comparisonPeriod, currentMonth, inComparisonPeriod, formatMoney, formatMonth, formatPercent, formatSignedMoney, isOthersAccount, isPartlyOwned, ownedBalance, formatMonthShort, shiftMonth } from '../lib/format'
import { categoryColor, chartColors } from '../lib/theme'
import TransactionForm from './TransactionForm'
import { useSavedHighlight } from '../lib/useSavedHighlight'

const MONTHS = 6

const HIDE_KEY = 'portfolio.hideAmounts'

/** Ocultar los importes del inicio (el ojo junto a "Patrimonio neto"): se recuerda en este dispositivo. */
function useHiddenAmounts(): [boolean, (hidden: boolean) => void] {
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDE_KEY) === '1')
  return [
    hidden,
    (value: boolean) => {
      setHidden(value)
      if (value) localStorage.setItem(HIDE_KEY, '1')
      else localStorage.removeItem(HIDE_KEY)
    },
  ]
}

/** Desglose del patrimonio bajo la cifra principal: solo las partes que tienen valor (las cuentas siempre). */
function NetWorthBreakdown({ data }: { data: NetWorth }) {
  const parts: { label: string; value: number; to?: string; negative?: boolean }[] = [
    { label: 'Cuentas', value: data.accounts, to: '/cuentas' },
    { label: 'Cripto', value: data.crypto, to: '/cripto' },
    { label: 'Inversiones', value: data.investments, to: '/inversiones' },
    { label: 'Deudas', value: data.debts, to: '/cuentas', negative: true },
  ].filter((p, i) => i === 0 || p.value !== 0)

  return (
    <div className="mt-5 animate-fade-in">
      <div className="flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-sm">
        {parts.map((p) => {
          const content = (
            <>
              <span className="text-slate-400">{p.label}</span>
              <span className={'font-semibold tabular-nums ' + (p.negative ? 'text-loss' : 'text-slate-200')}>
                {p.negative ? '−' : ''}
                {formatMoney(p.value)}
              </span>
            </>
          )
          return p.to ? (
            <Link key={p.label} to={p.to} className="flex items-baseline gap-1.5 transition-colors hover:[&>span:last-child]:text-white">
              {content}
            </Link>
          ) : (
            <div key={p.label} className="flex items-baseline gap-1.5">
              {content}
            </div>
          )
        })}
      </div>
      {data.assetsWithoutPrice.length > 0 && (
        <p className="mt-2 text-center text-xs text-slate-400">Sin precio, no suman: {data.assetsWithoutPrice.join(', ')}</p>
      )}
    </div>
  )
}

/** En lugar de un grafico con importes, mientras estan ocultos. */
function HiddenAmounts({ onShow }: { onShow: () => void }) {
  return (
    <div className="flex h-40 flex-col items-center justify-center gap-4 rounded-3xl text-sm text-slate-400 ring-1 ring-white/[0.06]">
      <span className="flex items-center gap-2">
        <EyeOff className="size-4" />
        Importes ocultos
      </span>
      <button type="button" onClick={onShow} className="rounded-full px-4 py-2 text-xs font-semibold text-slate-200 ring-1 ring-white/10 transition-colors hover:bg-white/[0.05] hover:text-white">
        Mostrar
      </button>
    </div>
  )
}

/** Enlace a otra pagina. Gris claro con flecha (no verde: en el inicio el verde es "va bien"). */
function SeeAll({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-300 transition-colors hover:text-white">
      {label} <ArrowRight className="size-3.5" />
    </Link>
  )
}

export default function Dashboard() {
  const navigate = useNavigate()
  const month = currentMonth()
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [savedId, markSaved] = useSavedHighlight()
  const [hidden, setHidden] = useHiddenAmounts()

  // Cada bloque carga por separado: si uno falla, el resto se sigue mostrando
  // Patrimonio: cuentas + cripto + inversiones - deudas. Antes se ponen al dia los precios de cripto
  // (la API reutiliza los de los ultimos 100 s); si fallan, se usa el ultimo precio guardado.
  const netWorth = useApi(...queries.netWorth())
  const accounts = useApi(...queries.accounts(true))
  const transactions = useApi(...queries.dashboardTransactions(month))
  const categories = useApi(...queries.categories())
  const evolution = useApi(...queries.netWorthEvolution())

  const list = transactions.data ?? []

  // Totales por mes (los ultimos 6, incluido el actual). netAmount ya descuenta las devoluciones.
  const months = Array.from({ length: MONTHS }, (_, i) => shiftMonth(month, i - (MONTHS - 1)))
  const cashflow: CashflowPoint[] = months.map((m) => {
    const items = list.filter((t) => t.transactionDate.startsWith(m))
    return {
      label: formatMonthShort(m),
      income: items.filter((t) => t.type === 'INCOME').reduce((s, t) => s + t.netAmount, 0),
      expense: items.filter((t) => t.type === 'EXPENSE').reduce((s, t) => s + t.netAmount, 0),
    }
  })
  // Gastos del mes actual (lo devuelto ya descontado), para la pastilla bajo el patrimonio
  const current = cashflow[MONTHS - 1]
  // Se compara con el mismo periodo del mes anterior: si el mes va por el dia 10, con el 1-10 del anterior
  const period = comparisonPeriod(month)
  const prevLabel = period.label
  const prevItems = list.filter((t) => inComparisonPeriod(t.transactionDate, period))
  const previous = {
    income: prevItems.filter((t) => t.type === 'INCOME').reduce((s, t) => s + t.netAmount, 0),
    expense: prevItems.filter((t) => t.type === 'EXPENSE').reduce((s, t) => s + t.netAmount, 0),
  }
  const savings = current.income - current.expense
  const prevSavings = previous.income - previous.expense
  const rate = current.income > 0 ? (savings / current.income) * 100 : null
  const prevRate = previous.income > 0 ? (prevSavings / previous.income) * 100 : null

  // Gastos del mes actual por categoria
  const byCategory = new Map<string, Slice>()
  for (const t of list) {
    if (t.type !== 'EXPENSE' || !t.transactionDate.startsWith(month) || t.netAmount <= 0) continue
    const key = String(t.categoryId ?? 'none')
    const slice = byCategory.get(key) ?? {
      key,
      name: t.categoryName ?? 'Sin categoría',
      value: 0,
      color: t.categoryId ? categoryColor(categories.data?.find((c) => c.id === t.categoryId) ?? { id: t.categoryId, color: null }) : '#64748b',
    }
    slice.value += t.netAmount
    byCategory.set(key, slice)
  }
  const slices = [...byCategory.values()]

  // Indicadores del mes: hueco mientras cargan (y no un 0 € que luego cambia); '—' si fallan
  const txReady = transactions.data !== undefined
  // Con los importes ocultos, tambien estas cifras (los porcentajes se quedan: no dicen cuanto tienes)
  const kpi = (value: string) => (txReady ? (hidden ? '•••' : value) : transactions.error ? '—' : undefined)

  return (
    <>
      <PageHeader
        title="Inicio"
        actions={
          <>
            {/* En movil no hay barra lateral: seguridad va aqui (y cerrar sesion, dentro de Seguridad, lejos de un toque sin querer) */}
            <Button variant="secondary" icon={ShieldCheck} onClick={() => navigate('/seguridad')} className="lg:hidden">
              Seguridad
            </Button>
          </>
        }
      />

      {/* 1. Lo primero: el patrimonio, centrado, con su desglose */}
      <div className="mb-12 flex animate-rise flex-col items-center text-center">
        <button
          type="button"
          onClick={() => setHidden(!hidden)}
          aria-pressed={hidden}
          className="flex items-center gap-1.5 text-sm font-medium text-slate-400 transition-colors hover:text-slate-200"
        >
          Patrimonio neto
          {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          <span className="sr-only">{hidden ? 'Mostrar importes' : 'Ocultar importes'}</span>
        </button>
        {netWorth.data === undefined && !netWorth.error ? (
          <span className="mt-3 flex h-14 items-center sm:h-16">
            <Skeleton className="h-12 w-64 rounded-xl sm:h-14" />
          </span>
        ) : (
          <p className="mt-2 animate-fade-in text-5xl font-semibold tracking-tighter text-white tabular-nums sm:text-6xl">
            {netWorth.data ? (hidden ? '••••• €' : formatMoney(netWorth.data.netWorth)) : '—'}
          </p>
        )}
        {netWorth.data && !hidden && <NetWorthBreakdown data={netWorth.data} />}
        {netWorth.error != null && <p className="mt-2 text-sm text-rose-300">No se ha podido cargar el patrimonio.</p>}
      </div>

      {/* 2. Como va el mes, justo debajo (en movil, en la primera pantalla) */}
      <KpiStrip className="mb-12">
        <Kpi
          label="Ingresos del mes"
          marker={chartColors.income}
          value={kpi(formatMoney(current.income))}
          footer={<Delta current={current.income} previous={previous.income} upIsGood label={prevLabel} />}
        />
        <Kpi
          label="Gastos del mes"
          marker={chartColors.expense}
          value={kpi(formatMoney(current.expense))}
          footer={<Delta current={current.expense} previous={previous.expense} upIsGood={false} label={prevLabel} />}
        />
        <Kpi label="Ahorro del mes" value={kpi(formatMoney(savings))} footer={<Delta current={savings} previous={prevSavings} upIsGood label={prevLabel} />} />
        <Kpi
          label="Tasa de ahorro"
          value={kpi(rate === null ? '—' : `${Math.round(rate)}%`)}
          footer={
            <div className="flex items-center gap-3">
              <div className="h-1 w-20 overflow-hidden rounded-full bg-white/[0.07]">
                <div className="h-full rounded-full bg-primary-400" style={{ width: `${Math.max(0, Math.min(100, rate ?? 0))}%` }} />
              </div>
              <span className="text-xs text-slate-400">{prevRate === null ? '' : `${Math.round(prevRate)}% en ${prevLabel}`}</span>
            </div>
          }
        />
      </KpiStrip>

      {transactions.error != null && (
        <div className="mb-12">
          <ErrorMessage error={transactions.error} />
        </div>
      )}

      {/* 3. El detalle: ultimos movimientos y cuentas */}
      <div className="mb-12 grid gap-x-8 gap-y-12 lg:grid-cols-3">
        <Section title="Actividad reciente" className="lg:col-span-2" actions={<SeeAll to="/movimientos" label="Ver todo" />}>
          {transactions.loading && !transactions.data ? (
            <LoadingRows rows={5} />
          ) : list.length === 0 ? (
            <EmptyState title="Aún no hay movimientos">Apunta el primero con el botón «+».</EmptyState>
          ) : (
            // Con los importes ocultos, las cifras de la lista se difuminan (se sigue viendo que hay y de que es)
            <div className={hidden ? '[&_.tabular-nums]:blur-[7px] [&_.tabular-nums]:select-none' : undefined}>
              <TransactionList transactions={list} limit={8} grouped dayCards categories={categories.data} onEdit={setEditing} highlightId={savedId} />
            </div>
          )}
        </Section>

        <Section title="Cuentas" actions={<SeeAll to="/cuentas" label="Gestionar" />}>
          {accounts.loading && !accounts.data ? (
            <LoadingRows rows={4} />
          ) : accounts.error ? (
            <ErrorMessage error={accounts.error} />
          ) : !accounts.data?.length ? (
            <EmptyState title="Sin cuentas" icon={Wallet} />
          ) : (
            <ul className="rounded-3xl bg-white/[0.03] px-5 py-1 ring-1 ring-white/[0.06]">
              {/* De mayor a menor saldo; las deudas cuentan en negativo y quedan al final */}
              {accounts.data
                .filter((a) => !isOthersAccount(a))
                .sort((a, b) => (b.liability ? -ownedBalance(b) : ownedBalance(b)) - (a.liability ? -ownedBalance(a) : ownedBalance(a)))
                .map((a) => (
                  <li key={a.id} className="flex items-center gap-3 border-b border-white/[0.05] py-3 last:border-0">
                    <AccountAvatar account={a} className="size-9" iconClassName="size-4" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-100">{a.name}</p>
                      <p className="text-xs text-slate-400">
                        {accountTypeLabels[a.type]}
                        {isPartlyOwned(a) && ` · tu ${formatPercent(a.ownershipPercent!)}`}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-white tabular-nums">
                      {hidden ? '•••' : (a.liability ? '−' : '') + formatMoney(ownedBalance(a), a.currency)}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </Section>
      </div>

      <Section title="Evolución del patrimonio" className="mb-12" actions={<SeeAll to="/planificacion" label="Planificar" />}>
        {hidden ? (
          <HiddenAmounts onShow={() => setHidden(false)} />
        ) : evolution.loading && !evolution.data ? (
          <Loading className="h-96" />
        ) : evolution.error ? (
          <ErrorMessage error={evolution.error} />
        ) : evolution.data && evolution.data.history.length > 0 ? (
          <NetWorthSection evolution={evolution.data} />
        ) : (
          <EmptyState title="Aún no hay histórico de patrimonio" icon={LineChart}>
            Se construye con los saldos de tus cuentas. Puedes registrar saldos de meses pasados desde «Cuentas».
          </EmptyState>
        )}
      </Section>

      <div className="grid gap-x-8 gap-y-12 lg:grid-cols-3">
        <Section title="Flujo de caja" subtitle={`Últimos ${MONTHS} meses`} className="lg:col-span-2">
          {hidden ? <HiddenAmounts onShow={() => setHidden(false)} /> : transactions.loading && !transactions.data ? <Loading className="h-72" /> : <CashflowChart data={cashflow} />}
        </Section>

        <Section title="Gastos por categoría" actions={<SeeAll to="/categorias" label="Detalle" />}>
          {hidden ? (
            <HiddenAmounts onShow={() => setHidden(false)} />
          ) : transactions.loading && !transactions.data ? (
            <Loading className="h-72" />
          ) : slices.length === 0 ? (
            <EmptyState title="Sin gastos este mes" icon={ChartPie} />
          ) : (
            <CategoryDonut slices={slices} />
          )}
        </Section>
      </div>

      {editing && (
        <Modal title="Editar movimiento" onClose={() => setEditing(null)}>
          <TransactionForm
            transaction={editing}
            accounts={accounts.data ?? []}
            categories={categories.data ?? []}
            onCancel={() => setEditing(null)}
            onSaved={(id) => {
              setEditing(null)
              markSaved(id)
              transactions.reload()
            }}
          />
        </Modal>
      )}
    </>
  )
}

function NetWorthSection({ evolution }: { evolution: NetWorthEvolution }) {
  const today = evolution.history[evolution.history.length - 1]
  const end = evolution.forecast[evolution.forecast.length - 1]
  const first = evolution.history[0]
  const change = end ? end.netWorth - today.netWorth : null
  const [ey, em] = (end?.date ?? today.date).split('-').map(Number)
  const endLabel = new Date(ey, em - 1, 1).toLocaleDateString('es-ES', { month: 'short', year: 'numeric' }).replace('.', '')

  return (
    <>
      {/* Sin "Patrimonio hoy": ya es la cifra grande de arriba. Mas pequeñas que las del mes, para no competir con ellas */}
      <div className="mb-6 grid grid-cols-2 gap-6 sm:grid-cols-3">
        <div>
          <p className="text-xs text-slate-400">Hace {evolution.history.length > 1 ? `${evolution.history.length - 1} meses` : '—'}</p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-white tabular-nums">{evolution.history.length > 1 ? formatMoney(first.netWorth) : '—'}</p>
        </div>
        <div>
          <p className="text-xs text-slate-400">Previsto en {endLabel}</p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-white tabular-nums">{end ? formatMoney(end.netWorth) : '—'}</p>
          {change !== null && (
            <p className={`mt-0.5 text-xs font-semibold tabular-nums ${change >= 0 ? 'text-gain' : 'text-loss'}`}>
              {change >= 0 ? '+' : '−'}
              {formatMoney(Math.abs(change))}
            </p>
          )}
          {end && end.planned !== 0 && (
            <Link to="/planificacion" className="mt-0.5 block text-xs text-slate-400 tabular-nums transition-colors hover:text-white">
              Con {formatSignedMoney(end.planned)} planificados
            </Link>
          )}
        </div>
        <div>
          <p className="text-xs text-slate-400">Tendencia</p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-white tabular-nums">
            {evolution.monthlyChange === null ? '—' : `${evolution.monthlyChange >= 0 ? '+' : '−'}${formatMoney(Math.abs(evolution.monthlyChange))}`}
            {evolution.monthlyChange !== null && <span className="ml-1 text-sm font-medium text-slate-400">/mes</span>}
          </p>
        </div>
      </div>
      <NetWorthChart evolution={evolution} />
      <ForecastExplanation evolution={evolution} />
    </>
  )
}

/** De donde sale la prevision: el metodo que ha usado la API y con que datos. */
function ForecastExplanation({ evolution }: { evolution: NetWorthEvolution }) {
  const months = evolution.history.length
  const change = evolution.monthlyChange
  const perMonth = change === null ? '' : `${change >= 0 ? '+' : '−'}${formatMoney(Math.abs(change))} al mes`
  const end = evolution.forecast[evolution.forecast.length - 1]
  const planned = end?.planned ?? 0
  const endLabel = end ? formatMonth(end.date.slice(0, 7)).toLowerCase() : ''

  return (
    <details className="group mt-5 rounded-2xl px-4 py-3 text-sm ring-1 ring-white/[0.06] open:bg-white/[0.02]">
      <summary className="cursor-pointer list-none text-xs [&::-webkit-details-marker]:hidden font-medium text-slate-400 select-none hover:text-slate-200">
        <span className="mr-1.5 inline-block transition-transform group-open:rotate-90">›</span>
        ¿En qué se basa la previsión?
      </summary>
      <div className="mt-3 max-w-prose space-y-2 text-sm leading-relaxed text-slate-400">
        {evolution.method === 'TREND' && (
          <p>
            Sigue la <span className="text-slate-200">tendencia de tu patrimonio</span> en los últimos {months} meses: la recta que mejor se ajusta a
            ellos sube o baja <span className="font-semibold text-slate-200 tabular-nums">{perMonth}</span>, y se prolonga desde lo que tienes hoy.
          </p>
        )}
        {evolution.method === 'SAVINGS' && (
          <p>
            Aún hay poco histórico de patrimonio (menos de 3 meses), así que parte de lo que tienes hoy y suma cada mes tu{' '}
            <span className="text-slate-200">ahorro medio</span> (ingresos menos gastos, con los Bizum devueltos ya descontados) de los últimos meses
            completos con movimientos, hasta 6: <span className="font-semibold text-slate-200 tabular-nums">{perMonth}</span>.
          </p>
        )}
        {evolution.method === 'NONE' && (
          <p>Todavía no hay previsión: hace falta al menos un mes completo con movimientos o tres meses de saldos registrados.</p>
        )}
        {evolution.method !== 'NONE' && (
          <p>
            La zona sombreada es el margen en el que debería quedar con un 80 % de probabilidad si sigues al mismo ritmo. Se abre con el tiempo
            porque cuanto más lejos, más incierto, y es más ancha cuanto más irregulares han sido tus meses.
          </p>
        )}
        {planned !== 0 ? (
          <p>
            Además, cuenta lo que has <span className="text-slate-200">planificado</span> (los ingresos suman y los gastos restan):{' '}
            <span className="font-semibold text-slate-200 tabular-nums">{formatSignedMoney(planned)}</span> hasta {endLabel}. La tendencia ya incluye tus ingresos y gastos de
            siempre, así que solo se cuentan aparte los que planificas.
          </p>
        ) : (
          <p>
            Si sabes que tendrás un gasto grande (una compra, un viaje) o un ingreso extra,{' '}
            <Link to="/planificacion" className="font-semibold text-slate-200 underline underline-offset-2 transition-colors hover:text-white">planifícalo</Link> y la previsión lo tendrá en cuenta.
          </p>
        )}
        <p>
          Las inversiones y criptomonedas se valoran a precio de hoy (también en meses
          pasados), y de las cuentas compartidas solo cuenta tu parte.
        </p>
      </div>
    </details>
  )
}
