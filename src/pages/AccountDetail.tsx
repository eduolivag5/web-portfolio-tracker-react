import { ArrowLeft, ArrowRight, History, Pencil } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { queries } from '../api/queries'
import { transactionsApi, transfersApi } from '../api/endpoints'
import type { AccountEvolution, Transaction, Transfer } from '../api/types'
import { AccountAvatar } from '../components/AccountAvatar'
import { AccountEvolutionChart } from '../components/charts'
import TransactionList from '../components/TransactionList'
import { EmptyState, ErrorMessage, IconButton, LoadingRows, Modal, PageHeader, Section, Segmented, Skeleton } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { accountBrandColors } from '../lib/banks'
import { accountTypeLabels, formatMoney, formatRate, formatSignedMoney, isPartlyOwned, ownedBalance } from '../lib/format'
import { isRefund } from '../lib/refunds'
import { useSavedHighlight } from '../lib/useSavedHighlight'
import { AccountForm, BalanceForm } from './Accounts'
import TransactionForm from './TransactionForm'

/**
 * Pagina de una cuenta: saldo, grafica con la prevision del proximo año y el desglose mes a mes de lo que entra
 * (recurrentes y el resto de movimientos) y de los intereses.
 */
export default function AccountDetail() {
  const id = Number(useParams().id)
  const accounts = useApi(...queries.accounts())
  const [years, setYears] = useState<Years>('1')
  const [net, setNet] = useState(false)
  const evolution = useApi(...queries.accountEvolution(id, Number(years) * 12, net))
  const [editing, setEditing] = useState(false)
  const [recording, setRecording] = useState(false)
  // Sus movimientos y traspasos (las claves empiezan como las demas, asi se recargan al guardar en cualquier sitio)
  const transactions = useApi(['transactions', 'account', id], () => transactionsApi.list({ accountId: id }))
  const transfers = useApi(['transfers', 'account', id], () => transfersApi.list({ accountId: id }))
  const categories = useApi(...queries.categories())
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null)
  const [savedId, markSaved] = useSavedHighlight()
  const a = accounts.data?.find((x) => x.id === id)
  const color = accounts.data ? accountBrandColors(accounts.data).get(id) : undefined
  const e = evolution.data
  const end = e?.forecast[e.forecast.length - 1]
  const earns = e?.annualInterestRate != null
  const horizon = years === '1' ? 'un año' : `${years} años`

  function reload() {
    accounts.reload()
    evolution.reload()
  }

  if (accounts.data && !a) {
    return (
      <>
        <BackLink />
        <ErrorMessage error={new Error('Esta cuenta no existe o se ha borrado.')} />
      </>
    )
  }

  return (
    <>
      <BackLink />
      <PageHeader
        title={a?.name ?? 'Cuenta'}
        actions={
          a && (
            <>
              <IconButton variant="filled" icon={History} label="Registrar saldo" onClick={() => setRecording(true)} />
              <IconButton variant="filled" icon={Pencil} label="Editar" onClick={() => setEditing(true)} />
            </>
          )
        }
      />

      {/* Saldo de hoy y lo que se espera dentro de un año */}
      <section className="mb-12 animate-rise">
        {a ? (
          <>
            <div className="flex items-center gap-3">
              <AccountAvatar account={a} />
              <p className="text-sm text-slate-400">
                {accountTypeLabels[a.type]}
                {a.institution && ` · ${a.institution}`}
                {a.annualInterestRate != null && a.annualInterestRate > 0 && <span className="text-primary-300"> · {formatRate(a.annualInterestRate)} anual</span>}
              </p>
            </div>
            <p className="mt-5 text-sm font-medium text-slate-400">{a.liability ? 'Pendiente hoy' : 'Saldo hoy'}</p>
            <p className="mt-1 text-4xl font-semibold tracking-tighter text-white tabular-nums sm:text-5xl">{formatMoney(a.currentBalance, a.currency)}</p>
            {isPartlyOwned(a) && <p className="mt-2 text-sm text-slate-400 tabular-nums">Tu parte: {formatMoney(ownedBalance(a), a.currency)}</p>}
          </>
        ) : (
          <Skeleton className="h-28 w-64 rounded-xl" />
        )}

        {e && end && (
          <>
            {/* Horizonte de la prevision y, si da intereses, brutos o netos (lo cambia todo: cifras, grafica y desglose) */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Segmented value={years} onChange={setYears} options={YEARS.map((y) => ({ value: y, label: y === '1' ? '1 año' : `${y} años` }))} />
              {earns && (
                <Segmented
                  value={net ? 'net' : 'gross'}
                  onChange={(v) => setNet(v === 'net')}
                  options={[
                    { value: 'gross', label: 'Bruto' },
                    { value: 'net', label: 'Neto' },
                  ]}
                />
              )}
            </div>
            <dl className={`mt-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4 transition-opacity ${evolution.loading ? 'opacity-50' : ''}`}>
              <Stat label={`Saldo en ${horizon}`} value={formatMoney(end.balance, e.currency)} />
              <Stat label={`Ingresos recurrentes en ${horizon}`} value={formatSignedMoney(e.forecastRecurring, e.currency)} />
              <Stat label={`Otros ingresos en ${horizon}`} value={formatSignedMoney(sum(e.forecast.map((f) => f.other)), e.currency)} />
              <Stat
                label={`Intereses en ${horizon}${earns ? (net ? ' (netos)' : ' (brutos)') : ''}`}
                value={earns ? formatSignedMoney(e.forecastInterest, e.currency) : 'Sin interés'}
                tone={earns ? 'text-income-text' : undefined}
              />
            </dl>
            {earns && net && (
              <p className="mt-3 max-w-prose text-xs leading-relaxed text-slate-400">
                Neto: descontado el 19 % que retiene Hacienda, y lo que se reinvierte cada mes es lo neto. Si en un año tus rendimientos del
                ahorro pasan de 6.000 €, la parte que sobra tributa algo más en la renta (21 % y siguientes tramos).
              </p>
            )}
          </>
        )}
      </section>

      {evolution.error ? (
        <ErrorMessage error={evolution.error} />
      ) : !e ? (
        <Skeleton className="h-80 rounded-3xl" />
      ) : (
        <>
          <Section title="Evolución">
            <AccountEvolutionChart evolution={e} color={color} />
            <p className="mt-4 max-w-prose text-sm leading-relaxed text-slate-400">
              La previsión suma cada mes los recurrentes y traspasos fijos de esta cuenta en sus fechas
              {e.contributionMonths > 0
                ? `, y el resto de lo que entra o sale en un mes normal (${formatSignedMoney(e.monthlyContribution, e.currency)}: la mediana de los últimos ${e.contributionMonths} meses completos, sin recurrentes ni intereses). `
                : '. Los demás movimientos no se estiman hasta que la cuenta tenga 3 meses completos de datos: así, un ingreso suelto (como el dinero con el que la abriste o un traspaso extraordinario) no se repite en la previsión. '}
              {earns
                ? a?.type === 'DEPOSIT'
                  ? `A fin de mes, los intereses en bruto: capital × ${formatRate(e.annualInterestRate!)} ÷ 12, con interés simple (lo cobrado no genera más intereses).`
                  : `A fin de mes, los intereses en bruto: saldo × ${formatRate(e.annualInterestRate!)} ÷ 12, con interés compuesto (los de cada mes se suman al saldo y generan intereses los siguientes).`
                : 'Esta cuenta no tiene interés anual: si lo tiene, añádelo al editarla y la previsión contará sus intereses.'}
              {earns && net && ' Con «Neto», los intereses previstos van descontado el 19 % de retención; los de meses pasados se ven tal como los apuntaste.'}
            </p>
          </Section>

          <div className="mt-12">
            <Section
              title="Últimos movimientos"
              actions={
                <Link
                  to={`/movimientos?cuenta=${id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-300 transition-colors hover:text-white"
                >
                  Ver todos <ArrowRight className="size-3.5" />
                </Link>
              }
            >
              <Recent
                transactions={transactions.data}
                transfers={transfers.data}
                loading={transactions.loading || transfers.loading}
                error={transactions.error ?? transfers.error}
                list={(recent) => (
                  <TransactionList
                    transactions={recent.transactions}
                    transfers={recent.transfers}
                    grouped
                    dayCards
                    categories={categories.data}
                    onEdit={setEditingTransaction}
                    highlightId={savedId}
                  />
                )}
              />
            </Section>
          </div>

          <div className="mt-12">
            <Section title="Desglose mes a mes">
              <Breakdown evolution={e} earns={earns} byYear={Number(years) > 2} />
            </Section>
          </div>
        </>
      )}

      {editing && a && (
        <Modal title="Editar cuenta" onClose={() => setEditing(false)}>
          <AccountForm
            account={a}
            onCancel={() => setEditing(false)}
            onSaved={() => {
              setEditing(false)
              reload()
            }}
          />
        </Modal>
      )}
      {editingTransaction && (
        <Modal title="Editar movimiento" onClose={() => setEditingTransaction(null)}>
          <TransactionForm
            transaction={editingTransaction}
            accounts={accounts.data ?? []}
            categories={categories.data ?? []}
            onCancel={() => setEditingTransaction(null)}
            onSaved={(savedTransactionId) => {
              setEditingTransaction(null)
              markSaved(savedTransactionId)
              transactions.reload()
              reload()
            }}
          />
        </Modal>
      )}
      {recording && a && (
        <Modal title={`Registrar saldo · ${a.name}`} onClose={() => setRecording(false)}>
          <BalanceForm
            account={a}
            onCancel={() => setRecording(false)}
            onSaved={() => {
              setRecording(false)
              reload()
            }}
          />
        </Modal>
      )}
    </>
  )
}

interface Row {
  key: string
  label: string
  forecast: boolean
  recurring: number | null
  other: number | null
  interest: number
  balance: number
}

/**
 * Tabla con cada mes: lo que movieron (o moveran) los recurrentes, el resto de movimientos, los intereses y el saldo
 * al acabar. Primero los meses pasados (reales) y despues la prevision, con su total.
 */
function Breakdown({ evolution: e, earns, byYear }: { evolution: AccountEvolution; earns: boolean; /** Prevision por años (horizontes largos). */ byYear: boolean }) {
  const rows: Row[] = e.history.map((p, i) => {
    const isLast = i === e.history.length - 1
    const previous = i > 0 ? e.history[i - 1].balance : null
    return {
      key: `h-${p.date}`,
      label: isLast ? `${capitalize(monthName(p.date))}, hasta hoy` : capitalize(monthName(p.date, true)),
      forecast: false,
      recurring: previous == null ? null : p.recurring,
      // Lo que no explican los recurrentes ni los intereses (movimientos sueltos, saldos registrados...)
      other: previous == null ? null : p.balance - previous - p.recurring - p.interest,
      interest: p.interest,
      balance: p.balance,
    }
  })
  const monthly: Row[] = e.forecast.map((f, i) => ({
    key: `f-${f.date}`,
    label: i === 0 ? `Resto de ${monthName(f.date)}` : capitalize(monthName(f.date, true)),
    forecast: true,
    recurring: f.recurring,
    other: f.other,
    interest: f.interest,
    balance: f.balance,
  }))
  const forecastRows = byYear ? groupByYear(e) : monthly
  const money = (v: number | null) => (v == null ? '—' : v === 0 ? '0' : formatSignedMoney(v, e.currency))

  return (
    <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
      <table className="w-full min-w-[34rem] text-sm tabular-nums">
        <thead>
          <tr className="text-left text-[11px] tracking-[0.12em] text-slate-400 uppercase">
            <th className="py-2 pr-3 font-semibold">Mes</th>
            <th className="py-2 pr-3 text-right font-semibold">Recurrentes</th>
            <th className="py-2 pr-3 text-right font-semibold">Otros</th>
            {earns && <th className="py-2 pr-3 text-right font-semibold">Intereses</th>}
            <th className="py-2 text-right font-semibold">Saldo</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.05]">
          {rows.map((r) => (
            <BreakdownRow key={r.key} row={r} earns={earns} money={money} currency={e.currency} />
          ))}
          <tr>
            <td colSpan={earns ? 5 : 4} className="pt-6 pb-2 text-[11px] font-semibold tracking-[0.12em] text-primary-300 uppercase">
              Previsión
            </td>
          </tr>
          {forecastRows.map((r) => (
            <BreakdownRow key={r.key} row={r} earns={earns} money={money} currency={e.currency} />
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-white/15 font-semibold text-white">
            <td className="py-3 pr-3">Total previsto</td>
            <td className="py-3 pr-3 text-right">{money(e.forecastRecurring)}</td>
            <td className="py-3 pr-3 text-right">{money(sum(e.forecast.map((f) => f.other)))}</td>
            {earns && <td className="py-3 pr-3 text-right text-income-text">{money(e.forecastInterest)}</td>}
            <td className="py-3 text-right">{formatMoney(e.forecast[e.forecast.length - 1]?.balance ?? 0, e.currency)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function BreakdownRow({ row: r, earns, money, currency }: { row: Row; earns: boolean; money: (v: number | null) => string; currency: string }) {
  return (
    <tr className={r.forecast ? 'text-slate-300' : 'text-slate-200'}>
      <td className="py-2.5 pr-3 whitespace-nowrap">{r.label}</td>
      <td className="py-2.5 pr-3 text-right whitespace-nowrap">{money(r.recurring)}</td>
      <td className="py-2.5 pr-3 text-right whitespace-nowrap">{money(r.other)}</td>
      {earns && <td className={`py-2.5 pr-3 text-right whitespace-nowrap ${r.interest > 0 ? 'text-income-text' : ''}`}>{money(r.interest)}</td>}
      <td className="py-2.5 text-right font-semibold whitespace-nowrap text-white">{formatMoney(r.balance, currency)}</td>
    </tr>
  )
}

/** La prevision sumada por años naturales; el saldo es el de fin de cada año. */
function groupByYear(e: AccountEvolution): Row[] {
  const rows = new Map<string, Row>()
  for (const f of e.forecast) {
    const year = f.date.slice(0, 4)
    const row = rows.get(year) ?? { key: `y-${year}`, label: year, forecast: true, recurring: 0, other: 0, interest: 0, balance: 0 }
    row.recurring = (row.recurring ?? 0) + f.recurring
    row.other = (row.other ?? 0) + f.other
    row.interest += f.interest
    row.balance = f.balance
    rows.set(year, row)
  }
  return [...rows.values()]
}

type Years = (typeof YEARS)[number]
const YEARS = ['1', '2', '5', '10', '20'] as const

function Stat({ label, value, tone = 'text-white' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-xs text-slate-400">{label}</dt>
      <dd className={`mt-1 truncate text-lg font-semibold tracking-tight tabular-nums ${tone}`}>{value}</dd>
    </div>
  )
}

function BackLink() {
  return (
    <Link to="/cuentas" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 transition-colors hover:text-white">
      <ArrowLeft className="size-4" /> Cuentas
    </Link>
  )
}

/** "enero" o, con el año, "enero 2027". */
function monthName(iso: string, withYear = false): string {
  const [y, m] = iso.split('-').map(Number)
  const month = new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'long' })
  return withYear ? `${month} ${y}` : month
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function sum(values: number[]): number {
  return values.reduce((total, v) => total + v, 0)
}

/** Cuantos movimientos y traspasos se ven: los mas recientes, contando los dos juntos. */
const RECENT = 10

/** Los ultimos movimientos y traspasos de la cuenta, mezclados por fecha; los del dia del ultimo se ven todos. */
function Recent({
  transactions,
  transfers,
  loading,
  error,
  list,
}: {
  transactions?: Transaction[]
  transfers?: Transfer[]
  loading: boolean
  error: unknown
  list: (recent: { transactions: Transaction[]; transfers: Transfer[] }) => ReactNode
}) {
  if (error) return <ErrorMessage error={error} />
  if (!transactions || !transfers) return loading ? <LoadingRows rows={4} /> : null
  // Las devoluciones van dentro de su gasto: no cuentan para el limite
  const dates = [
    ...transactions.filter((t) => !isRefund(t)).map((t) => t.transactionDate),
    ...transfers.map((t) => t.transferDate),
  ].sort((x, y) => y.localeCompare(x))
  if (dates.length === 0) return <EmptyState title="Esta cuenta aún no tiene movimientos">Los que apuntes en ella aparecerán aquí.</EmptyState>
  const since = dates[Math.min(RECENT, dates.length) - 1]
  return list({
    transactions: transactions.filter((t) => t.transactionDate >= since),
    transfers: transfers.filter((t) => t.transferDate >= since),
  })
}
