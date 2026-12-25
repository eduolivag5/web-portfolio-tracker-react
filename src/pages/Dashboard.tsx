import { ArrowRight, ChartPie, LineChart, Plus, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { accountsApi, categoriesApi, netWorthApi, transactionsApi } from '../api/endpoints'
import type { NetWorthEvolution } from '../api/types'
import { CashflowChart, CategoryDonut, NetWorthChart, type CashflowPoint, type Slice } from '../components/charts'
import TransactionList from '../components/TransactionList'
import { Button, Delta, EmptyState, ErrorMessage, Kpi, KpiStrip, Loading, Modal, PageHeader, Section } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { accountTypeLabels, currentMonth, formatMoney, formatMonth, formatMonthShort, monthRange, shiftMonth } from '../lib/format'
import { accountColor, accountTypeIcon, categoryColor, chartColors, tint } from '../lib/theme'
import TransactionForm from './TransactionForm'

const MONTHS = 6

function SeeAll({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-xs font-semibold text-primary-300 hover:text-primary-200">
      {label} <ArrowRight className="size-3.5" />
    </Link>
  )
}

export default function Dashboard() {
  const month = currentMonth()
  const from = monthRange(shiftMonth(month, -(MONTHS - 1))).from
  const to = monthRange(month).to
  const [creating, setCreating] = useState(false)

  // Cada bloque carga por separado: si uno falla, el resto se sigue mostrando
  const total = useApi(() => accountsApi.totalBalance())
  const accounts = useApi(() => accountsApi.list(true))
  const transactions = useApi(() => transactionsApi.list({ from, to }), [from, to])
  const categories = useApi(() => categoriesApi.list())
  const evolution = useApi(() => netWorthApi.evolution(12, 12))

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
  const current = cashflow[MONTHS - 1]
  const previous = cashflow[MONTHS - 2]
  const prevLabel = previous.label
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

  return (
    <>
      <PageHeader
        eyebrow={formatMonth(month)}
        title="Resumen"
        actions={
          <Button icon={Plus} onClick={() => setCreating(true)}>
            Nuevo movimiento
          </Button>
        }
      />

      {/* Cifra principal */}
      <div className="mb-10 animate-rise">
        <p className="text-xs font-semibold tracking-[0.16em] text-slate-500 uppercase">Saldo total</p>
        <p className="mt-3 text-5xl font-semibold tracking-tighter text-white tabular-nums sm:text-7xl">
          {total.data ? formatMoney(total.data.totalBalance) : total.error ? '—' : '…'}
        </p>
        {total.error != null && <p className="mt-2 text-sm text-rose-300">No se ha podido cargar el saldo.</p>}
      </div>

      <KpiStrip className="mb-14">
        <Kpi
          label="Ingresos del mes"
          marker={chartColors.income}
          value={formatMoney(current.income)}
          footer={<Delta current={current.income} previous={previous.income} upIsGood label={prevLabel} />}
        />
        <Kpi
          label="Gastos del mes"
          marker={chartColors.expense}
          value={formatMoney(current.expense)}
          footer={<Delta current={current.expense} previous={previous.expense} upIsGood={false} label={prevLabel} />}
        />
        <Kpi label="Ahorro del mes" value={formatMoney(savings)} footer={<Delta current={savings} previous={prevSavings} upIsGood label={prevLabel} />} />
        <Kpi
          label="Tasa de ahorro"
          value={rate === null ? '—' : `${Math.round(rate)}%`}
          footer={
            <div className="flex items-center gap-3">
              <div className="h-1 w-20 overflow-hidden rounded-full bg-white/[0.07]">
                <div className="h-full rounded-full bg-primary-400" style={{ width: `${Math.max(0, Math.min(100, rate ?? 0))}%` }} />
              </div>
              <span className="text-xs text-slate-500">{prevRate === null ? '' : `${Math.round(prevRate)}% en ${prevLabel}`}</span>
            </div>
          }
        />
      </KpiStrip>

      {transactions.error != null && (
        <div className="mb-8">
          <ErrorMessage error={transactions.error} />
        </div>
      )}

      <Section title="Evolución del patrimonio" subtitle="Último año y previsión a 12 meses" className="mb-14">
        {evolution.loading && !evolution.data ? (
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

      <div className="grid gap-x-14 gap-y-14 lg:grid-cols-3">
        <Section title="Flujo de caja" subtitle={`Últimos ${MONTHS} meses`} className="lg:col-span-2">
          {transactions.loading && !transactions.data ? <Loading className="h-72" /> : <CashflowChart data={cashflow} />}
        </Section>

        <Section title="Gastos por categoría" actions={<SeeAll to="/categorias" label="Detalle" />}>
          {transactions.loading && !transactions.data ? (
            <Loading className="h-72" />
          ) : slices.length === 0 ? (
            <EmptyState title="Sin gastos este mes" icon={ChartPie} />
          ) : (
            <CategoryDonut slices={slices} />
          )}
        </Section>

        <Section title="Últimos movimientos" actions={<SeeAll to="/movimientos" label="Ver todos" />} className="lg:col-span-2">
          {transactions.loading && !transactions.data ? (
            <Loading />
          ) : list.length === 0 ? (
            <EmptyState title="Aún no hay movimientos">Registra el primero con «Nuevo movimiento».</EmptyState>
          ) : (
            <TransactionList transactions={list.slice(0, 6)} categories={categories.data} />
          )}
        </Section>

        <Section title="Cuentas" actions={<SeeAll to="/cuentas" label="Gestionar" />}>
          {accounts.loading && !accounts.data ? (
            <Loading />
          ) : accounts.error ? (
            <ErrorMessage error={accounts.error} />
          ) : !accounts.data?.length ? (
            <EmptyState title="Sin cuentas" icon={Wallet} />
          ) : (
            <ul>
              {accounts.data.map((a) => {
                const Icon = accountTypeIcon[a.type]
                const color = accountColor(a.id)
                return (
                  <li key={a.id} className="flex items-center gap-3 border-b border-white/[0.05] py-3 last:border-0">
                    <span className="grid size-9 place-items-center rounded-full" style={{ backgroundColor: tint(color, 0.14), color }}>
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-100">{a.name}</p>
                      <p className="text-xs text-slate-500">{accountTypeLabels[a.type]}</p>
                    </div>
                    <span className="text-sm font-semibold text-white tabular-nums">
                      {a.liability && '−'}
                      {formatMoney(a.currentBalance, a.currency)}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </Section>
      </div>

      {creating && (
        <Modal title="Nuevo movimiento" onClose={() => setCreating(false)}>
          <TransactionForm
            accounts={accounts.data ?? []}
            categories={categories.data ?? []}
            onCancel={() => setCreating(false)}
            onSaved={() => {
              setCreating(false)
              transactions.reload()
              total.reload()
              evolution.reload()
            }}
          />
        </Modal>
      )}
    </>
  )
}

const methodNote: Record<NetWorthEvolution['method'], string> = {
  TREND: 'La previsión sigue la tendencia de tu patrimonio en los meses registrados.',
  SAVINGS: 'Todavía hay poco histórico: la previsión usa tu ahorro medio mensual de los últimos meses.',
  NONE: 'No hay datos suficientes para hacer una previsión.',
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
      <div className="mb-8 grid grid-cols-2 gap-6 sm:grid-cols-4">
        <div>
          <p className="text-xs text-slate-500">Patrimonio hoy</p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-white tabular-nums">{formatMoney(today.netWorth)}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Hace {evolution.history.length > 1 ? `${evolution.history.length - 1} meses` : '—'}</p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-white tabular-nums">{evolution.history.length > 1 ? formatMoney(first.netWorth) : '—'}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Previsto en {endLabel}</p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-white tabular-nums">{end ? formatMoney(end.netWorth) : '—'}</p>
          {change !== null && (
            <p className={`mt-0.5 text-xs font-semibold tabular-nums ${change >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
              {change >= 0 ? '+' : '−'}
              {formatMoney(Math.abs(change))}
            </p>
          )}
        </div>
        <div>
          <p className="text-xs text-slate-500">Tendencia</p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-white tabular-nums">
            {evolution.monthlyChange === null ? '—' : `${evolution.monthlyChange >= 0 ? '+' : '−'}${formatMoney(Math.abs(evolution.monthlyChange))}`}
            {evolution.monthlyChange !== null && <span className="ml-1 text-sm font-medium text-slate-500">/mes</span>}
          </p>
        </div>
      </div>
      <NetWorthChart evolution={evolution} />
      <p className="mt-4 text-xs text-slate-500">
        {methodNote[evolution.method]} Las inversiones y criptomonedas se valoran al precio actual.
      </p>
    </>
  )
}
