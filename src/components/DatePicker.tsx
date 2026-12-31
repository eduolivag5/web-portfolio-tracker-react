import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { formatDate, toIsoDate, today } from '../lib/format'
import { inputClass } from '../lib/styles'
import { measurePopover, popoverStyle, usePopoverDismiss, type PopoverPosition } from './popover'

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const PANEL_WIDTH = 300

function parse(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function addDays(iso: string, days: number): string {
  const date = parse(iso)
  date.setDate(date.getDate() + days)
  return toIsoDate(date)
}

/** Mismo dia en otro mes (o el ultimo del mes si no existe: 31 → 30). */
function addMonths(iso: string, months: number): string {
  const date = parse(iso)
  const day = date.getDate()
  date.setDate(1)
  date.setMonth(date.getMonth() + months)
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  date.setDate(Math.min(day, last))
  return toIsoDate(date)
}

/** 'yyyy-MM-dd' → 'dd/MM/yyyy' ('' sin fecha). */
function toDisplay(iso: string): string {
  if (!iso) return ''
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

/** Texto 'dd/MM/yyyy' → 'yyyy-MM-dd', o null si no es una fecha completa y real (31/02 no vale). */
function parseDisplay(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text)
  if (!match) return null
  const [, dd, mm, yyyy] = match
  const date = new Date(Number(yyyy), Number(mm) - 1, Number(dd))
  const real = date.getFullYear() === Number(yyyy) && date.getMonth() === Number(mm) - 1 && date.getDate() === Number(dd)
  return real && Number(yyyy) >= 1900 && Number(yyyy) <= 2100 ? `${yyyy}-${mm}-${dd}` : null
}

/**
 * Mascara DD/MM/AAAA mientras se escribe: solo cifras y barras automaticas.
 * "1/" se completa a "01/", y tambien se acepta pegar "15/12/2026", "15-12-2026" o "2026-12-15".
 */
function maskTyping(raw: string, previous: string): string {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim())
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`
  const segments = raw.replace(/[^\d/.-]/g, '').split(/[/.-]/)
  let digits = segments
    .map((s, i) => (i < 2 && i < segments.length - 1 && s.length === 1 ? `0${s}` : s))
    .join('')
    .slice(0, 8)
  const growing = raw.length > previous.length
  // Al borrar una barra automatica se borra tambien la cifra anterior (si no, la barra volveria a salir)
  if (!growing && raw.length < previous.length && digits === previous.replace(/\D/g, '')) digits = digits.slice(0, -1)
  let out = digits.slice(0, 2)
  if (digits.length > 2 || (digits.length === 2 && growing)) out += `/${digits.slice(2, 4)}`
  if (digits.length > 4 || (digits.length === 4 && growing)) out += `/${digits.slice(4)}`
  return out
}

function monthLabel(iso: string, options: Intl.DateTimeFormatOptions): string {
  const label = parse(iso).toLocaleDateString('es-ES', options).replace(' de ', ' ')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/**
 * Calendario con el estilo de la web (sustituye al <input type="date"> nativo).
 * Valor en formato 'yyyy-MM-dd' ('' sin fecha). Semana de lunes a domingo.
 * Se puede escribir la fecha (DD/MM/AAAA, con barras automaticas) o elegirla en el calendario del icono.
 * Con el calendario abierto: flechas (dias y semanas), RePag/AvPag (meses), Enter para elegir, Escape para cerrar.
 * Pulsando el mes de la cabecera se elige mes y año rapidamente.
 */
export function DatePicker({
  value,
  onChange,
  min,
  max,
  required = false,
  placeholder = 'DD/MM/AAAA',
  'aria-label': ariaLabel,
}: {
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
  required?: boolean
  placeholder?: string
  'aria-label'?: string
}) {
  const id = useId()
  // El panel se coloca junto al campo entero; el foco se queda siempre en el texto
  const anchorRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<PopoverPosition | null>(null)
  const [view, setView] = useState<'days' | 'months'>('days')
  // Dia con el foco del teclado; tambien decide el mes que se ve
  const [cursor, setCursor] = useState(() => value || today())
  const open = position !== null

  // Texto del campo. Si la fecha cambia desde fuera (calendario, "Hoy", el formulario), se reescribe.
  const [text, setText] = useState(() => toDisplay(value))
  const [shownValue, setShownValue] = useState(value)
  if (value !== shownValue) {
    setShownValue(value)
    setText(toDisplay(value))
  }

  const isDisabled = (iso: string) => (min !== undefined && iso < min) || (max !== undefined && iso > max)
  const clamp = (iso: string) => (min && iso < min ? min : max && iso > max ? max : iso)

  // Fecha completa pero que no existe o esta fuera del rango permitido
  const typed = parseDisplay(text)
  const invalid = text.length === 10 && (!typed || isDisabled(typed))
  const invalidReason = !invalid ? undefined : !typed ? 'Esa fecha no existe' : min && typed < min ? `Debe ser a partir del ${toDisplay(min)}` : `Debe ser como tarde el ${toDisplay(max ?? '')}`

  const measure = () => anchorRef.current && setPosition(measurePopover(anchorRef.current, { minWidth: PANEL_WIDTH, maxHeight: 420, minBelow: 380 }))

  function openPanel() {
    setCursor(clamp(value || today()))
    setView('days')
    measure()
  }

  function close(focusInput = true) {
    setPosition(null)
    if (focusInput) inputRef.current?.focus()
  }

  function choose(iso: string) {
    if (isDisabled(iso)) return
    onChange(iso)
    close()
  }

  usePopoverDismiss(open, anchorRef, panelRef, () => close(false), measure)

  function handleType(raw: string) {
    const next = maskTyping(raw, text)
    setText(next)
    const iso = parseDisplay(next)
    if (iso && !isDisabled(iso)) {
      onChange(iso)
      setCursor(iso)
    } else if (next === '' && !required) {
      onChange('')
    }
  }

  // Al salir del campo, un texto a medias o no valido vuelve a la ultima fecha buena
  function handleBlur() {
    if (text === '' && !required) return
    if (!typed || isDisabled(typed)) setText(toDisplay(value))
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!open) {
      // Flecha abajo abre el calendario; el resto de teclas escriben la fecha
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        openPanel()
      }
      return
    }
    // Inicio, Fin y Espacio se dejan para editar el texto
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      PageUp: () => addMonths(cursor, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(cursor, e.shiftKey ? 12 : 1),
    }
    if (moves[e.key]) {
      e.preventDefault()
      setView('days')
      setCursor(moves[e.key]())
    } else if (e.key === 'Enter') {
      e.preventDefault()
      choose(cursor)
    } else if (e.key === 'Escape') {
      // Que no cierre tambien el panel en el que esta el calendario
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'Tab') {
      close(false)
    }
  }

  // Cuadricula de 6 semanas que empieza el lunes anterior (o igual) al dia 1 del mes
  const first = parse(cursor)
  first.setDate(1)
  const start = addDays(toIsoDate(first), -((first.getDay() + 6) % 7))
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  const cursorMonth = cursor.slice(0, 7)
  const todayIso = today()
  const year = parse(cursor).getFullYear()

  return (
    <div ref={anchorRef} className="relative">
      {/* Boton del calendario dentro del campo, a la izquierda */}
      <button
        type="button"
        tabIndex={-1}
        aria-label={open ? 'Cerrar calendario' : 'Abrir calendario'}
        aria-haspopup="dialog"
        aria-expanded={open}
        // Sin quitar el foco al texto
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          inputRef.current?.focus()
          if (open) close()
          else openPanel()
        }}
        className={`absolute top-1/2 left-1.5 z-10 grid size-7 -translate-y-1/2 place-items-center rounded-lg transition-colors hover:bg-white/[0.07] ${
          open ? 'text-primary-300' : 'text-slate-500 hover:text-slate-200'
        }`}
      >
        <CalendarDays className="size-4" />
      </button>
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-invalid={invalid}
        title={invalidReason}
        value={text}
        onChange={(e) => handleType(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        className={`${inputClass} pl-10 tabular-nums ${invalid ? 'ring-rose-400/60 hover:ring-rose-400/60 focus:ring-rose-400/60' : open ? 'bg-zinc-950/80 ring-primary-400/50' : ''}`}
      />
      {/* Para que el formulario siga exigiendo la fecha si es obligatoria (validacion nativa) */}
      {required && (
        <input
          tabIndex={-1}
          aria-hidden
          required
          value={value}
          onChange={() => {}}
          onFocus={() => inputRef.current?.focus()}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0"
        />
      )}

      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={ariaLabel ?? 'Calendario'}
            className="fixed z-[70] animate-dropdown overflow-y-auto overscroll-contain rounded-2xl bg-[#161618]/95 p-3 shadow-2xl ring-1 shadow-black/50 ring-white/10 backdrop-blur-xl select-none"
            style={{ ...popoverStyle(position), width: PANEL_WIDTH }}
            // Sin quitar el foco al boton: el teclado sigue funcionando
            onMouseDown={(e) => e.preventDefault()}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setCursor(addMonths(cursor, view === 'days' ? -1 : -12))}
                className="grid size-8 place-items-center rounded-full text-slate-400 transition-colors hover:bg-white/[0.07] hover:text-white"
                aria-label={view === 'days' ? 'Mes anterior' : 'Año anterior'}
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setView(view === 'days' ? 'months' : 'days')}
                className="rounded-full px-3 py-1 text-sm font-semibold text-white transition-colors hover:bg-white/[0.07]"
                aria-label={view === 'days' ? 'Elegir mes y año' : 'Volver a los días'}
              >
                {view === 'days' ? monthLabel(cursor, { month: 'long', year: 'numeric' }) : year}
              </button>
              <button
                type="button"
                onClick={() => setCursor(addMonths(cursor, view === 'days' ? 1 : 12))}
                className="grid size-8 place-items-center rounded-full text-slate-400 transition-colors hover:bg-white/[0.07] hover:text-white"
                aria-label={view === 'days' ? 'Mes siguiente' : 'Año siguiente'}
              >
                <ChevronRight className="size-4" />
              </button>
            </div>

            {view === 'days' ? (
              <div key={cursorMonth} className="animate-fade-in">
                <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold text-slate-500">
                  {WEEKDAYS.map((d) => (
                    <span key={d} className="py-1">
                      {d}
                    </span>
                  ))}
                </div>
                <div role="grid" className="grid grid-cols-7 gap-0.5">
                  {days.map((iso) => {
                    const outside = !iso.startsWith(cursorMonth)
                    const selected = iso === value
                    const focused = iso === cursor
                    const disabled = isDisabled(iso)
                    const isToday = iso === todayIso
                    return (
                      <button
                        key={iso}
                        id={`${id}-${iso}`}
                        type="button"
                        tabIndex={-1}
                        disabled={disabled}
                        aria-selected={selected}
                        aria-label={formatDate(iso)}
                        onClick={() => choose(iso)}
                        className={`relative grid aspect-square place-items-center rounded-full text-sm tabular-nums transition-colors ${
                          selected
                            ? 'bg-primary-500 font-semibold text-white shadow-[0_4px_14px_rgba(34,192,99,0.4)]'
                            : disabled
                              ? 'cursor-not-allowed text-slate-700'
                              : focused
                                ? `bg-white/[0.08] ${outside ? 'text-slate-400' : 'text-white'}`
                                : outside
                                  ? 'text-slate-600 hover:bg-white/[0.05]'
                                  : 'text-slate-200 hover:bg-white/[0.05]'
                        }`}
                      >
                        {parse(iso).getDate()}
                        {isToday && !selected && <span className="absolute bottom-1 size-1 rounded-full bg-primary-400" />}
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : (
              <div key={year} className="grid animate-fade-in grid-cols-3 gap-1.5 py-1">
                {Array.from({ length: 12 }, (_, i) => {
                  const iso = addMonths(`${year}-01-01`, i)
                  const month = iso.slice(0, 7)
                  const lastDay = toIsoDate(new Date(year, i + 1, 0))
                  const disabled = (min !== undefined && lastDay < min) || (max !== undefined && iso > max)
                  const active = month === cursorMonth
                  return (
                    <button
                      key={month}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        // El año de la vista es el del cursor: basta con moverse al mes elegido
                        setCursor(clamp(addMonths(cursor, i - parse(cursor).getMonth())))
                        setView('days')
                      }}
                      className={`rounded-xl py-3 text-sm font-medium capitalize transition-colors ${
                        active ? 'bg-primary-500/20 text-primary-200 ring-1 ring-primary-400/50' : disabled ? 'cursor-not-allowed text-slate-700' : 'text-slate-300 hover:bg-white/[0.06]'
                      }`}
                    >
                      {parse(iso).toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}
                    </button>
                  )
                })}
              </div>
            )}

            <div className="mt-2 flex items-center justify-between border-t border-white/[0.07] pt-2">
              <button
                type="button"
                disabled={isDisabled(todayIso)}
                onClick={() => choose(todayIso)}
                className="rounded-full px-3 py-1.5 text-xs font-semibold text-primary-300 transition-colors hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:text-slate-600"
              >
                Hoy
              </button>
              {!required && value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange('')
                    close()
                  }}
                  className="rounded-full px-3 py-1.5 text-xs font-semibold text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
                >
                  Borrar
                </button>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
