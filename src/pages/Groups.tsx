import { ChevronRight, ListChecks, Tag } from 'lucide-react'
import { Link } from 'react-router'
import { groupsApi } from '../api/endpoints'
import { EmptyState, ErrorMessage, LoadingRows, PageHeader } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { formatMoney } from '../lib/format'
import { groupDates } from '../lib/groups'

export default function Groups() {
  const groups = useApi(['transaction-groups'], () => groupsApi.list())

  return (
    <>
      <PageHeader title="Grupos" />

      {groups.loading && !groups.data ? (
        <LoadingRows rows={4} />
      ) : groups.error ? (
        <ErrorMessage error={groups.error} />
      ) : !groups.data?.length ? (
        <EmptyState title="Aún no tienes grupos" icon={Tag}>
          En «Movimientos», pulsa <ListChecks className="inline size-4 align-[-3px]" /> Seleccionar, marca los que quieras (por ejemplo, los de un
          viaje) y pulsa «Agrupar». Aquí verás cuánto suman.
        </EmptyState>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {groups.data.map((g) => (
            <li key={g.id}>
              <Link
                to={`/grupos/${g.id}`}
                className="group flex h-full flex-col gap-4 rounded-3xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06] transition-colors hover:bg-white/[0.05]"
              >
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-400/12 text-primary-300">
                    <Tag className="size-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-white">{g.name}</span>
                    <span className="block truncate text-xs text-slate-500">{groupDates(g)}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-400" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Gastado</p>
                  <p className="text-2xl font-semibold tracking-tight text-white tabular-nums">{formatMoney(g.expenseTotal)}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {g.transactionCount} {g.transactionCount === 1 ? 'movimiento' : 'movimientos'}
                    {g.incomeTotal > 0 && <span className="text-income-text"> · +{formatMoney(g.incomeTotal)} de ingresos</span>}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
