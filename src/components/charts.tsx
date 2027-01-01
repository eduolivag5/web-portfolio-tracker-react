import { useState } from 'react'
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { AccountEvolution, CryptoEvolutionPoint, NetWorthEvolution, NetWorthPoint } from '../api/types'
import { formatCompact, formatMoney, formatSignedMoney } from '../lib/format'
import { chartColors } from '../lib/theme'
import { Segmented } from './ui'

// Especificaciones comunes: barras finas con 4px redondeados arriba y rectas en la base,
// 2px de hueco entre marcas contiguas, rejilla horizontal de 1px recesiva y tooltip al pasar el raton.
// Sin animacion de entrada: asi el grafico siempre se dibuja completo.

const axisTick = { fill: chartColors.axis, fontSize: 11, fontFamily: 'inherit' }

function TooltipBox({ title, rows }: { title?: string; rows: { color?: string; label: string; value: string }[] }) {
  return (
    <div className="min-w-44 rounded-xl bg-[#131315]/95 px-3.5 py-2.5 text-xs shadow-2xl ring-1 ring-white/10 backdrop-blur">
      {title && <p className="mb-1.5 font-semibold text-slate-100">{title}</p>}
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between gap-5 py-0.5">
          <span className="flex items-center gap-2 text-slate-400">
            {r.color && <span className="size-2 rounded-full" style={{ backgroundColor: r.color }} />}
            {r.label}
          </span>
          <span className="font-semibold text-slate-100 tabular-nums">{r.value}</span>
        </div>
      ))}
    </div>
  )
}

export function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-2 text-xs text-slate-400">
      <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </span>
  )
}

/** Ticks redondos (0, 500, 1.000...) para un maximo dado: pasos de 1, 2, 2,5 o 5 x 10^n. */
function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 25, 50, 75, 100]
  const raw = max / count
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? raw
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}

// ---------- Ingresos vs gastos por mes ----------

export interface CashflowPoint {
  label: string
  income: number
  expense: number
}

export function CashflowChart({ data, height = 'h-72' }: { data: CashflowPoint[]; height?: string }) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const ticks = niceTicks(Math.max(...data.map((d) => Math.max(d.income, d.expense))))

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-5">
          <LegendItem color={chartColors.income} label="Ingresos" />
          <LegendItem color={chartColors.expense} label="Gastos" />
        </div>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'chart', label: 'Gráfico' },
            { value: 'table', label: 'Tabla' },
          ]}
        />
      </div>

      {view === 'chart' ? (
        <div className={`${height} -ml-2`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} barGap={2} barCategoryGap="32%" margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={chartColors.grid} strokeWidth={1} />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={axisTick} dy={8} />
              <YAxis
                ticks={ticks}
                domain={[0, ticks[ticks.length - 1]]}
                axisLine={false}
                tickLine={false}
                tick={axisTick}
                tickFormatter={(v: number) => formatCompact(v)}
                width={52}
              />
              <Tooltip
                cursor={{ fill: 'rgb(255 255 255 / 0.03)', radius: 8 }}
                content={({ active, payload, label }) => {
                  const p = payload?.[0]?.payload as CashflowPoint | undefined
                  return active && p ? (
                    <TooltipBox
                      title={String(label)}
                      rows={[
                        { color: chartColors.income, label: 'Ingresos', value: formatMoney(p.income) },
                        { color: chartColors.expense, label: 'Gastos', value: formatMoney(p.expense) },
                        { label: 'Ahorro', value: formatMoney(p.income - p.expense) },
                      ]}
                    />
                  ) : null
                }}
              />
              <Bar dataKey="income" fill={chartColors.income} maxBarSize={22} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="expense" fill={chartColors.expense} maxBarSize={22} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] tracking-[0.12em] text-slate-500 uppercase">
              <th className="py-2 font-semibold">Mes</th>
              <th className="py-2 text-right font-semibold">Ingresos</th>
              <th className="py-2 text-right font-semibold">Gastos</th>
              <th className="py-2 text-right font-semibold">Ahorro</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05] tabular-nums">
            {data.map((d) => (
              <tr key={d.label}>
                <td className="py-2.5 text-slate-300 capitalize">{d.label}</td>
                <td className="py-2.5 text-right text-slate-200">{formatMoney(d.income)}</td>
                <td className="py-2.5 text-right text-slate-200">{formatMoney(d.expense)}</td>
                <td className="py-2.5 text-right font-semibold text-white">{formatMoney(d.income - d.expense)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

// ---------- Gasto por dia del mes ----------

export interface DailyPoint {
  day: number
  label: string
  value: number
}

/** Una sola serie (gastos de cada dia) con la media diaria como linea de referencia. */
export function DailyBars({
  data,
  average: givenAverage,
  className = 'h-44',
  tickLabel = (d: number) => (d === 1 || d % 5 === 0 ? String(d) : ''),
  averageLabel = 'día',
  seriesLabel = 'Gastos',
}: {
  data: DailyPoint[]
  /** Media a marcar; por defecto, la de todos los dias. */
  average?: number
  className?: string
  /** Texto del eje para cada punto (por defecto, el dia 1 y cada 5). */
  tickLabel?: (day: number) => string
  /** Unidad de la media ("Media 30 €/día"). */
  averageLabel?: string
  seriesLabel?: string
}) {
  const average = givenAverage ?? (data.length ? data.reduce((s, d) => s + d.value, 0) / data.length : 0)
  const ticks = niceTicks(Math.max(...data.map((d) => d.value)), 3)

  return (
    <div className={`-ml-2 ${className}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barCategoryGap={2} margin={{ top: 18, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={chartColors.grid} strokeWidth={1} />
          <XAxis
            dataKey="day"
            axisLine={false}
            tickLine={false}
            tick={axisTick}
            interval={0}
            tickFormatter={tickLabel}
            dy={6}
          />
          <YAxis
            ticks={ticks}
            domain={[0, ticks[ticks.length - 1]]}
            axisLine={false}
            tickLine={false}
            tick={axisTick}
            tickFormatter={(v: number) => formatCompact(v)}
            width={52}
          />
          <Tooltip
            cursor={{ fill: 'rgb(255 255 255 / 0.03)', radius: 4 }}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as DailyPoint | undefined
              return active && p ? <TooltipBox title={p.label} rows={[{ color: chartColors.expense, label: seriesLabel, value: formatMoney(p.value) }]} /> : null
            }}
          />
          <Bar dataKey="value" fill={chartColors.expense} maxBarSize={14} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          {average > 0 && (
            <ReferenceLine
              y={average}
              stroke={chartColors.reference}
              strokeWidth={1.5}
              strokeDasharray="6 4"
              label={{ value: `Media ${formatMoney(average)}/${averageLabel}`, position: 'insideTopRight', fill: chartColors.reference, fontSize: 11, dy: -16 }}
            />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// ---------- Reparto por categoria ----------

export type Slice = {
  key: string
  name: string
  value: number
  color: string
}

/** Las mayores y el resto agrupado en "Otras" (nunca se generan colores nuevos). */
function topWithOther(slices: Slice[], max = 5): Slice[] {
  const sorted = [...slices].sort((a, b) => b.value - a.value)
  const rest = sorted.slice(max).reduce((sum, s) => sum + s.value, 0)
  return rest > 0 ? [...sorted.slice(0, max), { key: 'other', name: 'Otras', value: rest, color: chartColors.other }] : sorted.slice(0, max)
}

/** Donut con leyenda-tabla al lado. */
export function CategoryDonut({ slices }: { slices: Slice[] }) {
  const data = topWithOther(slices)
  const total = data.reduce((sum, s) => sum + s.value, 0)

  return (
    <div className="flex flex-col items-center gap-8 sm:flex-row lg:flex-col">
      <div className="relative size-48 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="76%"
              outerRadius="100%"
              stroke={chartColors.surface}
              strokeWidth={2}
              cornerRadius={4}
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
            >
              {data.map((s) => (
                <Cell key={s.key} fill={s.color} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                const s = payload?.[0]?.payload as Slice | undefined
                return active && s ? (
                  <TooltipBox rows={[{ color: s.color, label: s.name, value: `${formatMoney(s.value)} · ${Math.round((s.value / total) * 100)}%` }]} />
                ) : null
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-500 uppercase">Total</p>
          <p className="mt-0.5 text-xl font-semibold tracking-tight text-white tabular-nums">{formatMoney(total)}</p>
        </div>
      </div>

      <ul className="w-full min-w-0 divide-y divide-white/[0.05] text-sm">
        {data.map((s) => (
          <li key={s.key} className="flex items-center gap-3 py-2">
            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
            <span className="min-w-0 flex-1 truncate text-slate-300">{s.name}</span>
            <span className="text-xs text-slate-500 tabular-nums">{Math.round((s.value / total) * 100)}%</span>
            <span className="w-24 text-right font-medium text-slate-100 tabular-nums">{formatMoney(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------- Barra de reparto (cuentas) ----------

/** Barra horizontal apilada con hueco de 2px entre segmentos. Al pasar el raton muestra el segmento. */
export function AllocationBar({ items, noun = 'cuenta' }: { items: Slice[]; /** Que es cada segmento, para la ayuda. */ noun?: string }) {
  const [hovered, setHovered] = useState<string | null>(null)
  const total = items.reduce((sum, s) => sum + s.value, 0)
  const active = items.find((s) => s.key === hovered)

  return (
    <div>
      <div className="mb-3 flex h-5 items-center justify-end text-xs text-slate-500">
        {active ? (
          <span className="flex items-center gap-2">
            <span className="size-2 rounded-full" style={{ backgroundColor: active.color }} />
            <span className="text-slate-200">{active.name}</span>
            <span className="font-semibold text-white tabular-nums">{formatMoney(active.value)}</span>
            <span className="tabular-nums">{Math.round((active.value / total) * 100)}%</span>
          </span>
        ) : (
          <span>Pasa el ratón por la barra para ver cada {noun}</span>
        )}
      </div>
      <div className="flex h-3.5 gap-[2px]" onMouseLeave={() => setHovered(null)}>
        {items.map((s, i) => (
          <div
            key={s.key}
            onMouseEnter={() => setHovered(s.key)}
            className={`h-full transition-opacity ${i === 0 ? 'rounded-l-full' : 'rounded-l-[2px]'} ${i === items.length - 1 ? 'rounded-r-full' : 'rounded-r-[2px]'} ${
              hovered && hovered !== s.key ? 'opacity-35' : ''
            }`}
            style={{ width: `${(s.value / total) * 100}%`, backgroundColor: s.color, minWidth: 4 }}
          />
        ))}
      </div>
    </div>
  )
}

// ---------- Evolucion del patrimonio con prevision ----------

const NET_WORTH_COLOR = '#3fd67c' // primary-400: una sola serie, distinguida por el trazo (continuo / discontinuo)

interface NetWorthDatum {
  label: string
  date: string
  kind: 'actual' | 'forecast'
  actual?: number
  forecast?: number
  band?: [number, number]
  point: NetWorthPoint | null
  low?: number
  high?: number
  /** Ingresos menos gastos planificados acumulados hasta ese mes (ya sumados a la prevision). */
  planned?: number
}

/** Ticks redondos que cubren [min, max] sin empezar necesariamente en 0 (es una linea, no barras). */
function niceRange(min: number, max: number, count = 4): number[] {
  if (min === max) {
    const pad = Math.max(Math.abs(min) * 0.1, 100)
    min -= pad
    max += pad
  }
  const raw = (max - min) / count
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? raw
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  return Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step)
}

function monthLabel(iso: string): string {
  const [y, m] = iso.split('-').map(Number)
  return `${new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')} ${String(y).slice(2)}`
}

function LineKey({ dashed, label, color = NET_WORTH_COLOR, faint }: { dashed?: boolean; label: string; color?: string; faint?: boolean }) {
  return (
    <span className="flex items-center gap-2 text-xs text-slate-400">
      <svg width="22" height="8" aria-hidden>
        <line x1="1" y1="4" x2="21" y2="4" stroke={color} strokeOpacity={faint ? 0.45 : 1} strokeWidth="2" strokeLinecap="round" strokeDasharray={dashed ? '4 4' : undefined} />
      </svg>
      {label}
    </span>
  )
}

export function NetWorthChart({ evolution }: { evolution: NetWorthEvolution }) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const { history, forecast } = evolution
  const last = history[history.length - 1]

  const data: NetWorthDatum[] = history.map((p, i) => {
    const isLast = i === history.length - 1
    return {
      label: isLast ? 'Hoy' : monthLabel(p.date),
      date: p.date,
      kind: 'actual',
      actual: p.netWorth,
      // El ultimo punto real tambien abre la prevision, para que la linea discontinua salga de el
      ...(isLast && forecast.length > 0 ? { forecast: p.netWorth, band: [p.netWorth, p.netWorth] as [number, number] } : {}),
      point: p,
    }
  })
  for (const f of forecast) {
    data.push({ label: monthLabel(f.date), date: f.date, kind: 'forecast', forecast: f.netWorth, band: [f.low, f.high], point: null, low: f.low, high: f.high, planned: f.planned })
  }

  const values = [...history.map((p) => p.netWorth), ...forecast.flatMap((f) => [f.low, f.high])]
  const ticks = niceRange(Math.min(...values), Math.max(...values))

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-5">
          <LineKey label="Real" />
          {forecast.length > 0 && (
            <>
              <LineKey dashed label="Previsión" />
              <span className="flex items-center gap-2 text-xs text-slate-400">
                <span className="h-2.5 w-5 rounded-sm" style={{ backgroundColor: NET_WORTH_COLOR, opacity: 0.18 }} />
                Intervalo 80%
              </span>
            </>
          )}
        </div>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'chart', label: 'Gráfico' },
            { value: 'table', label: 'Tabla' },
          ]}
        />
      </div>

      {view === 'chart' ? (
        <div className="-ml-2 h-80">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 20, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={chartColors.grid} strokeWidth={1} />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={axisTick} dy={8} interval="preserveStartEnd" minTickGap={18} />
              <YAxis
                ticks={ticks}
                domain={[ticks[0], ticks[ticks.length - 1]]}
                axisLine={false}
                tickLine={false}
                tick={axisTick}
                tickFormatter={(v: number) => formatCompact(v)}
                width={56}
              />
              <Tooltip
                cursor={{ stroke: chartColors.reference, strokeWidth: 1, strokeOpacity: 0.5 }}
                content={({ active, payload }) => {
                  const d = payload?.[0]?.payload as NetWorthDatum | undefined
                  if (!active || !d) return null
                  const [yy, mm] = d.date.split('-').map(Number)
                  const title = d.label === 'Hoy' ? 'Hoy' : new Date(yy, mm - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }).replace(' de ', ' ')
                  if (d.kind === 'actual' && d.point) {
                    const p = d.point
                    return (
                      <TooltipBox
                        title={title}
                        rows={[
                          { color: NET_WORTH_COLOR, label: 'Patrimonio', value: formatMoney(p.netWorth) },
                          { label: 'Cuentas', value: formatMoney(p.accounts) },
                          ...(p.investments + p.crypto !== 0 ? [{ label: 'Inversiones y cripto', value: formatMoney(p.investments + p.crypto) }] : []),
                          ...(p.debts !== 0 ? [{ label: 'Deudas', value: `−${formatMoney(p.debts)}` }] : []),
                        ]}
                      />
                    )
                  }
                  return (
                    <TooltipBox
                      title={`${title} · previsión`}
                      rows={[
                        { color: NET_WORTH_COLOR, label: 'Previsto', value: formatMoney(d.forecast ?? 0) },
                        { label: 'Intervalo 80%', value: `${formatCompact(d.low ?? 0)} – ${formatCompact(d.high ?? 0)}` },
                        ...(d.planned ? [{ label: 'Planificado', value: formatSignedMoney(d.planned) }] : []),
                      ]}
                    />
                  )
                }}
              />
              {/* Banda de incertidumbre y relleno suave bajo la linea real (lavado al ~10%, sin degradado) */}
              <Area dataKey="band" stroke="none" fill={NET_WORTH_COLOR} fillOpacity={0.1} isAnimationActive={false} activeDot={false} />
              <Area dataKey="actual" baseValue={ticks[0]} stroke="none" fill={NET_WORTH_COLOR} fillOpacity={0.08} isAnimationActive={false} activeDot={false} />
              {forecast.length > 0 && last && (
                <ReferenceLine
                  x="Hoy"
                  stroke={chartColors.reference}
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                  label={{ value: 'Hoy', position: 'top', fill: chartColors.reference, fontSize: 11 }}
                />
              )}
              <Line
                dataKey="forecast"
                stroke={NET_WORTH_COLOR}
                strokeWidth={2}
                strokeDasharray="6 5"
                strokeLinecap="round"
                dot={false}
                activeDot={{ r: 5, fill: NET_WORTH_COLOR, stroke: chartColors.surface, strokeWidth: 2 }}
                isAnimationActive={false}
              />
              <Line
                dataKey="actual"
                stroke={NET_WORTH_COLOR}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                dot={(props: { cx?: number; cy?: number; index?: number }) =>
                  props.index === history.length - 1 && props.cx !== undefined && props.cy !== undefined ? (
                    <circle key="last" cx={props.cx} cy={props.cy} r={5} fill={NET_WORTH_COLOR} stroke={chartColors.surface} strokeWidth={2} />
                  ) : (
                    <g key={`dot-${props.index}`} />
                  )
                }
                activeDot={{ r: 5, fill: NET_WORTH_COLOR, stroke: chartColors.surface, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] tracking-[0.12em] text-slate-500 uppercase">
              <th className="py-2 font-semibold">Mes</th>
              <th className="py-2 font-semibold">Tipo</th>
              <th className="py-2 text-right font-semibold">Patrimonio</th>
              <th className="py-2 text-right font-semibold">Intervalo 80%</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05] tabular-nums">
            {history.map((p, i) => (
              <tr key={p.date}>
                <td className="py-2.5 text-slate-300 capitalize">{i === history.length - 1 ? 'Hoy' : monthLabel(p.date)}</td>
                <td className="py-2.5 text-slate-400">Real</td>
                <td className="py-2.5 text-right font-semibold text-white">{formatMoney(p.netWorth)}</td>
                <td className="py-2.5 text-right text-slate-500">—</td>
              </tr>
            ))}
            {forecast.map((f) => (
              <tr key={f.date}>
                <td className="py-2.5 text-slate-300 capitalize">{monthLabel(f.date)}</td>
                <td className="py-2.5 text-slate-400">Previsión</td>
                <td className="py-2.5 text-right text-slate-200">{formatMoney(f.netWorth)}</td>
                <td className="py-2.5 text-right text-slate-400">
                  {formatMoney(f.low)} – {formatMoney(f.high)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

// ---------- Saldo de una cuenta, con intereses y prevision ----------

interface AccountDatum {
  label: string
  date: string
  kind: 'actual' | 'forecast'
  actual?: number
  forecast?: number
  without?: number
  interest: number
  /** Recurrentes y traspasos fijos previstos ese mes. */
  recurring?: number
}

/**
 * Saldo real de una cuenta (linea continua) y previsto (discontinua) con sus intereses. Si da intereses, una segunda
 * linea tenue muestra como quedaria sin ellos: la distancia entre las dos es lo que aportan los intereses.
 */
export function AccountEvolutionChart({ evolution, color = NET_WORTH_COLOR }: { evolution: AccountEvolution; color?: string }) {
  const { history, forecast, currency } = evolution
  const earns = evolution.annualInterestRate != null
  const data: AccountDatum[] = history.map((p, i) => {
    const isLast = i === history.length - 1
    return {
      label: isLast ? 'Hoy' : monthLabel(p.date),
      date: p.date,
      kind: 'actual',
      actual: p.balance,
      interest: p.interest,
      // El ultimo punto real abre tambien las lineas de la prevision
      ...(isLast ? { forecast: p.balance, without: p.balance } : {}),
    }
  })
  for (const f of forecast) {
    data.push({ label: monthLabel(f.date), date: f.date, kind: 'forecast', forecast: f.balance, without: f.withoutInterest, interest: f.interest, recurring: f.recurring })
  }
  const values = [...history.map((p) => p.balance), ...forecast.flatMap((f) => [f.balance, f.withoutInterest])]
  const ticks = niceRange(Math.min(...values), Math.max(...values))

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-5 gap-y-2">
        <LineKey label="Real" color={color} />
        <LineKey dashed label={earns ? 'Previsión con intereses' : 'Previsión'} color={color} />
        {earns && <LineKey dashed faint label="Sin intereses" color={color} />}
      </div>
      <div className="-ml-2 h-64 sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 20, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={chartColors.grid} strokeWidth={1} />
            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={axisTick} dy={8} interval="preserveStartEnd" minTickGap={18} />
            <YAxis
              ticks={ticks}
              domain={[ticks[0], ticks[ticks.length - 1]]}
              axisLine={false}
              tickLine={false}
              tick={axisTick}
              tickFormatter={(v: number) => formatCompact(v)}
              width={56}
            />
            <Tooltip
              cursor={{ stroke: chartColors.reference, strokeWidth: 1, strokeOpacity: 0.5 }}
              content={({ active, payload }) => {
                const d = payload?.[0]?.payload as AccountDatum | undefined
                if (!active || !d) return null
                const [yy, mm] = d.date.split('-').map(Number)
                const month = new Date(yy, mm - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }).replace(' de ', ' ')
                if (d.kind === 'actual') {
                  return (
                    <TooltipBox
                      title={d.label === 'Hoy' ? 'Hoy' : month}
                      rows={[
                        { color, label: 'Saldo', value: formatMoney(d.actual ?? 0, currency) },
                        ...(d.interest ? [{ label: 'Intereses del mes', value: formatSignedMoney(d.interest, currency) }] : []),
                      ]}
                    />
                  )
                }
                return (
                  <TooltipBox
                    title={`${month} · previsión`}
                    rows={[
                      { color, label: 'Saldo previsto', value: formatMoney(d.forecast ?? 0, currency) },
                      ...(d.recurring ? [{ label: 'Recurrentes del mes', value: formatSignedMoney(d.recurring, currency) }] : []),
                      ...(earns
                        ? [
                            { label: 'Intereses del mes', value: formatSignedMoney(d.interest, currency) },
                            { label: 'Sin intereses', value: formatMoney(d.without ?? 0, currency) },
                          ]
                        : []),
                    ]}
                  />
                )
              }}
            />
            <Area dataKey="actual" baseValue={ticks[0]} stroke="none" fill={color} fillOpacity={0.08} isAnimationActive={false} activeDot={false} />
            <ReferenceLine x="Hoy" stroke={chartColors.reference} strokeWidth={1.5} strokeDasharray="6 4" label={{ value: 'Hoy', position: 'top', fill: chartColors.reference, fontSize: 11 }} />
            {earns && (
              <Line dataKey="without" stroke={color} strokeOpacity={0.45} strokeWidth={1.5} strokeDasharray="3 4" dot={false} activeDot={false} isAnimationActive={false} />
            )}
            <Line
              dataKey="forecast"
              stroke={color}
              strokeWidth={2}
              strokeDasharray="6 5"
              strokeLinecap="round"
              dot={false}
              activeDot={{ r: 5, fill: color, stroke: chartColors.surface, strokeWidth: 2 }}
              isAnimationActive={false}
            />
            <Line
              dataKey="actual"
              stroke={color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              dot={false}
              activeDot={{ r: 5, fill: color, stroke: chartColors.surface, strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

// ---------- Evolucion de la cartera de cripto ----------

/** Periodos de la grafica de cripto, en dias. */
const CRYPTO_RANGES = [
  { value: '30', label: '1M' },
  { value: '90', label: '3M' },
  { value: '180', label: '6M' },
  { value: '365', label: '1A' },
] as const
type CryptoRange = (typeof CRYPTO_RANGES)[number]['value']

const INVESTED_COLOR = '#94a3b8'

/**
 * Valor de la cartera de cripto cada dia (area) frente a todo lo aportado (linea discontinua). Arriba, la ganancia del
 * periodo sin contar lo que se ha metido en el (y sumando lo que se ha sacado vendiendo), y lo aportado y retirado.
 */
export function CryptoEvolutionChart({ points, currency }: { points: CryptoEvolutionPoint[]; currency: string }) {
  const [range, setRange] = useState<CryptoRange>('90')
  const shown = points.slice(-Number(range))
  if (shown.length < 2) return null
  const first = shown[0]
  const last = shown[shown.length - 1]
  // Todo lo aportado (compras) y lo retirado (ventas) dentro del periodo
  const contributed = last.contributed - first.contributed
  const withdrawn = last.withdrawn - first.withdrawn
  // Lo ganado: lo que ha cambiado el valor, sin contar lo aportado y sumando lo retirado
  const gain = last.value - first.value - contributed + withdrawn
  const base = first.value + contributed
  const gainPct = base > 0 ? (gain / base) * 100 : null

  const data = shown.map((p) => ({ ...p, label: shortDay(p.date) }))
  const ticks = niceRange(
    Math.min(...shown.flatMap((p) => [p.value, p.contributed])),
    Math.max(...shown.flatMap((p) => [p.value, p.contributed])),
  )
  const gainClass = gain > 0 ? 'text-gain' : gain < 0 ? 'text-loss' : 'text-slate-300'

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">Ganancia en el periodo</p>
          <p className={`text-xl font-semibold tracking-tight tabular-nums ${gainClass}`}>
            {gain > 0 ? '+' : gain < 0 ? '−' : ''}
            {formatMoney(Math.abs(gain), currency)}
            {gainPct != null && <span className="ml-2 text-sm font-medium">{`${gainPct > 0 ? '+' : gainPct < 0 ? '−' : ''}${Math.abs(gainPct).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`}</span>}
          </p>
        </div>
        <div className="flex gap-5 text-right">
          <div>
            <p className="text-xs text-slate-500">Aportado en el periodo</p>
            <p className="text-sm font-semibold tabular-nums text-slate-200">{formatMoney(contributed, currency)}</p>
          </div>
          {withdrawn > 0 && (
            <div>
              <p className="text-xs text-slate-500">Retirado en ventas</p>
              <p className="text-sm font-semibold tabular-nums text-slate-200">{formatMoney(withdrawn, currency)}</p>
            </div>
          )}
        </div>
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-5">
          <LineKey label="Valor" />
          <span className="flex items-center gap-2 text-xs text-slate-400">
            <svg width="22" height="8" aria-hidden>
              <line x1="1" y1="4" x2="21" y2="4" stroke={INVESTED_COLOR} strokeWidth="2" strokeDasharray="4 3" strokeLinecap="round" />
            </svg>
            Aportado
          </span>
        </div>
        <Segmented value={range} onChange={setRange} options={CRYPTO_RANGES.map((r) => ({ value: r.value, label: r.label }))} />
      </div>
      <div className="-ml-2 h-64">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={chartColors.grid} strokeWidth={1} />
            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={axisTick} dy={8} interval="preserveStartEnd" minTickGap={28} />
            <YAxis
              ticks={ticks}
              domain={[ticks[0], ticks[ticks.length - 1]]}
              axisLine={false}
              tickLine={false}
              tick={axisTick}
              tickFormatter={(v: number) => formatCompact(v)}
              width={56}
            />
            <Tooltip
              cursor={{ stroke: chartColors.reference, strokeWidth: 1, strokeOpacity: 0.5 }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as CryptoEvolutionPoint | undefined
                if (!active || !p) return null
                // Beneficio hasta ese dia: lo que vale mas lo cobrado en ventas, menos todo lo aportado
                const profit = p.value + p.withdrawn - p.contributed
                return (
                  <TooltipBox
                    title={longDay(p.date)}
                    rows={[
                      { color: NET_WORTH_COLOR, label: 'Valor', value: formatMoney(p.value, currency) },
                      { color: INVESTED_COLOR, label: 'Aportado', value: formatMoney(p.contributed, currency) },
                      ...(p.withdrawn > 0 ? [{ label: 'Retirado', value: formatMoney(p.withdrawn, currency) }] : []),
                      { label: 'Beneficio', value: `${profit > 0 ? '+' : profit < 0 ? '−' : ''}${formatMoney(Math.abs(profit), currency)}` },
                    ]}
                  />
                )
              }}
            />
            <Area dataKey="value" baseValue={ticks[0]} stroke={NET_WORTH_COLOR} strokeWidth={2} fill={NET_WORTH_COLOR} fillOpacity={0.1} isAnimationActive={false} dot={false} />
            <Line dataKey="contributed" stroke={INVESTED_COLOR} strokeWidth={1.5} strokeDasharray="5 4" dot={false} isAnimationActive={false} type="stepAfter" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function shortDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')
}

function longDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })
}
