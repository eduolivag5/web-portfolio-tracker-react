import { ArrowRight, ArrowDownRight, ArrowLeft, ArrowUpRight, CircleAlert, Inbox, Plus, X, type LucideIcon } from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type AnimationEvent,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { ApiError } from '../api/client'
import { Flash } from './Flash'

// ---------- Botones ----------

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'

const variants: Record<Variant, string> = {
  primary: 'bg-primary-400 text-slate-950 hover:bg-primary-300 active:scale-[0.98]',
  secondary: 'bg-white/[0.04] text-slate-200 ring-1 ring-white/10 hover:bg-white/[0.08] active:scale-[0.98]',
  danger: 'bg-rose-500/90 text-white hover:bg-rose-500 active:scale-[0.98]',
  ghost: 'text-slate-400 hover:bg-white/5 hover:text-slate-100',
}

export function Button({
  variant = 'primary',
  icon: Icon,
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: LucideIcon }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-4.5 py-2.5 text-sm font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
    >
      {Icon && <Icon className="size-4" strokeWidth={2.25} />}
      {children}
    </button>
  )
}

/** Boton pequeño solo con icono (editar, borrar...). */
export function IconButton({
  icon: Icon,
  label,
  tone = 'default',
  variant = 'ghost',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: LucideIcon
  label: string
  tone?: 'default' | 'danger'
  /** filled: circulo relleno mas grande, para las acciones de cabecera. */
  variant?: 'ghost' | 'filled'
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={`grid place-items-center rounded-full transition-[background-color,color,transform] ${
        variant === 'filled'
          ? 'size-10 bg-white/[0.06] text-slate-300 ring-1 ring-white/[0.08] hover:bg-white/[0.1] active:scale-95'
          : 'size-8 text-slate-500 hover:bg-white/5'
      } ${tone === 'danger' ? 'hover:text-rose-400' : 'hover:text-slate-100'} ${className}`}
    >
      <Icon className={variant === 'filled' ? 'size-[18px]' : 'size-4'} />
    </button>
  )
}

// ---------- Estructura ----------

/** Alto de la barra fija de arriba (sin contar el area segura del movil). */
const BAR_HEIGHT = 48
/** Tamaño del titulo ya encogido en la barra, en px. */
const COMPACT_TITLE_PX = { mobile: 16, desktop: 17 }

/**
 * Cabecera de pagina. Al bajar, el titulo grande sube con el contenido y se va encogiendo hasta quedarse pequeño
 * en una barra arriba (en movil, ademas, se desplaza al centro, como en iOS). El fondo de la barra aparece poco a
 * poco al final del recorrido. Tocar la barra vuelve arriba.
 * Con `fab`, cuando los botones de la cabecera se van por arriba aparece un boton "+" flotante abajo a la derecha.
 */
export function PageHeader({
  title,
  description,
  actions,
  fab,
}: {
  title: string
  description?: ReactNode
  actions?: ReactNode
  /** Accion principal de la pagina (p. ej. "Nuevo movimiento"), para el boton flotante. */
  fab?: { label: string; onClick: () => void; disabled?: boolean }
}) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const stickyRef = useRef<HTMLDivElement>(null)
  const floatRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLElement>(null)
  const actionsRef = useRef<HTMLDivElement>(null)
  const [actionsHidden, setActionsHidden] = useState(false)

  useCollapsingTitle({ titleRef, headerRef, stickyRef, floatRef, barRef }, title)

  // Los botones de la cabecera (o la cabecera entera) ya no se ven porque se han quedado arriba
  // (depende de si hay boton, no del objeto, que es nuevo en cada render)
  const hasFab = fab !== undefined
  useEffect(() => {
    if (!hasFab) return
    const target = actionsRef.current ?? headerRef.current
    if (!target) return
    const observer = new IntersectionObserver(
      ([entry]) => setActionsHidden(!entry.isIntersecting && entry.boundingClientRect.top < BAR_HEIGHT),
      { rootMargin: `-${BAR_HEIGHT}px 0px 0px 0px` },
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [hasFab])

  return (
    <>
      {/*
        Titulo visible: va en una capa "sticky" de alto 0 justo encima de la cabecera, hija de la pagina. Asi sube con
        el contenido de forma nativa (tambien en el rebote elastico de Safari) y se queda pegada arriba al llegar a la
        barra; la posicion exacta la calcula useCollapsingTitle. Solo el encogido va ligado al scroll.
      */}
      <div ref={stickyRef} aria-hidden="true" className="pointer-events-none sticky top-0 z-[31] h-0">
        <div
          ref={floatRef}
          onClick={scrollToTop}
          className="collapsing-title-shrink absolute top-0 left-0 origin-top-left text-3xl font-semibold tracking-tight whitespace-nowrap text-white sm:text-4xl"
          style={{ pointerEvents: 'none' }}
        >
          {title}
        </div>
      </div>
    <header ref={headerRef} className="mb-8 flex flex-wrap items-end justify-between gap-6">
      <div>
        {/* Reserva el sitio y lo leen los lectores de pantalla; lo que se ve es la copia de la capa sticky, que es la que se anima */}
        <h1 ref={titleRef} className="text-3xl font-semibold tracking-tight text-white opacity-0 sm:text-4xl">
          {title}
        </h1>
        {description && <p className="mt-3 max-w-xl text-sm text-slate-400">{description}</p>}
      </div>
      {actions && (
        <div ref={actionsRef} className="flex flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
      {fab && <FloatingAddButton {...fab} visible={actionsHidden} />}
      {/* Fondo de la barra, en un portal: dentro de la pagina, su animacion de entrada (transform) haria que "fixed" no fuera respecto a la ventana */}
      {createPortal(
        <div
          ref={barRef}
          aria-hidden="true"
          onClick={scrollToTop}
          className="collapsing-bar fixed inset-x-0 top-0 z-30 border-b border-white/[0.07] bg-[#0a0a0b]/90 pt-[env(safe-area-inset-top)] opacity-0 backdrop-blur-xl lg:left-60"
          style={{ boxSizing: 'content-box', height: BAR_HEIGHT, pointerEvents: 'none' }}
        />,
        document.body,
      )}
    </header>
    </>
  )
}

/**
 * Boton "+" flotante abajo a la derecha (en movil, encima de la barra de navegacion). Entra subiendo y creciendo con un
 * rebote suave (el "+" gira a la vez) y sale encogiendo, mas rapido. Ver index.css: .fab.
 */
function FloatingAddButton({ label, onClick, disabled, visible }: { label: string; onClick: () => void; disabled?: boolean; visible: boolean }) {
  return createPortal(
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      disabled={disabled}
      onClick={onClick}
      data-visible={visible}
      className="fab fixed right-5 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 rounded-full sm:right-8 lg:right-10 lg:bottom-10"
    >
      <span className="fab-body grid size-14 place-items-center rounded-full bg-primary-400 text-slate-950 shadow-[0_10px_30px_-8px_rgba(0,0,0,0.6)]">
        <Plus className="fab-icon size-6" strokeWidth={2.5} />
      </span>
    </button>,
    document.body,
  )
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

/** El navegador anima con el scroll por si mismo (animation-timeline), sin pasar por JavaScript en cada frame. */
const scrollTimelineSupported = typeof CSS !== 'undefined' && CSS.supports?.('animation-timeline: scroll()')

/** Posicion de un elemento respecto al documento, sin contar transformaciones (p. ej. la animacion de entrada). */
function documentOffset(el: HTMLElement): { top: number; left: number } {
  let top = 0
  let left = 0
  for (let node: HTMLElement | null = el; node; node = node.offsetParent as HTMLElement | null) {
    top += node.offsetTop
    left += node.offsetLeft
  }
  return { top, left }
}

interface CollapsingTitleRefs {
  /** Titulo real (invisible): marca donde va el titulo con la pagina arriba. */
  titleRef: RefObject<HTMLHeadingElement | null>
  headerRef: RefObject<HTMLElement | null>
  /** Capa sticky de alto 0 justo antes de la cabecera. */
  stickyRef: RefObject<HTMLDivElement | null>
  /** Titulo visible, dentro de la capa sticky. */
  floatRef: RefObject<HTMLDivElement | null>
  barRef: RefObject<HTMLDivElement | null>
}

/**
 * Titulo que se encoge al bajar.
 * - Vertical: nativo. El titulo visible esta dentro de una capa sticky colocada para que se pegue justo cuando el
 *   titulo llega a la barra; hasta entonces sube con el contenido (y rebota con el en Safari).
 * - Encogido y centrado: animacion ligada al scroll (index.css: .collapsing-title-shrink), que el navegador hace
 *   en el mismo hilo del scroll. Aqui solo se miden posiciones (al cargar y al cambiar el tamaño) y se pasan como
 *   variables. Sin ese soporte (navegadores antiguos), el encogido se calcula con JavaScript en cada frame.
 */
function useCollapsingTitle({ titleRef, headerRef, stickyRef, floatRef, barRef }: CollapsingTitleRefs, title: string) {
  useLayoutEffect(() => {
    const heading = titleRef.current
    const header = headerRef.current
    const sticky = stickyRef.current
    const float = floatRef.current
    const bar = barRef.current
    if (!heading || !header || !sticky || !float || !bar) return
    const desktop = window.matchMedia('(min-width: 1024px)')
    let range = 1
    let shiftX = 0
    let scale = 1
    let frame = 0
    let compact: boolean | null = null

    function measure() {
      const headerPos = documentOffset(header!)
      const rest = documentOffset(heading!)
      // Sitio del titulo dentro de la capa sticky (que empieza donde la cabecera)
      const offsetTop = rest.top - headerPos.top
      const offsetLeft = rest.left - headerPos.left
      const safeTop = bar!.clientHeight - BAR_HEIGHT
      scale = (desktop.matches ? COMPACT_TITLE_PX.desktop : COMPACT_TITLE_PX.mobile) / parseFloat(getComputedStyle(heading!).fontSize)
      const width = float!.offsetWidth
      const height = float!.offsetHeight
      // Ya encogido: centrado en vertical en la barra; en movil tambien en horizontal
      const targetTop = safeTop + (BAR_HEIGHT - height * scale) / 2
      const targetLeft = desktop.matches ? rest.left : (window.innerWidth - width * scale) / 2
      range = Math.max(1, rest.top - targetTop)
      shiftX = targetLeft - rest.left

      float!.style.top = `${offsetTop}px`
      float!.style.left = `${offsetLeft}px`
      // Se pega cuando el titulo llega a su sitio en la barra
      sticky!.style.top = `${targetTop - offsetTop}px`
      float!.style.setProperty('--title-shift-x', `${shiftX}px`)
      float!.style.setProperty('--title-scale', String(scale))
      float!.style.setProperty('--title-range', `${range}px`)
      bar!.style.setProperty('--title-range', `${range}px`)
    }

    // Sin soporte de animaciones ligadas al scroll: el mismo encogido, calculado en cada frame
    function applyFrame() {
      frame = 0
      const progress = Math.min(1, Math.max(0, window.scrollY / range))
      const eased = progress * progress * (3 - 2 * progress)
      float!.style.transform = `translate3d(${shiftX * eased}px, 0, 0) scale(${1 + (scale - 1) * eased})`
      bar!.style.opacity = String(Math.min(1, Math.max(0, (progress - 0.4) / 0.6)))
    }

    // Al hacer scroll solo se activa el clic (volver arriba) cuando el titulo ya esta en la barra
    function onScroll() {
      if (!scrollTimelineSupported && !frame) frame = requestAnimationFrame(applyFrame)
      const nowCompact = window.scrollY >= range
      if (nowCompact !== compact) {
        compact = nowCompact
        const pointer = nowCompact ? 'auto' : 'none'
        bar!.style.pointerEvents = pointer
        float!.style.pointerEvents = pointer
        float!.style.cursor = nowCompact ? 'pointer' : ''
      }
    }

    function refresh() {
      measure()
      if (!scrollTimelineSupported) applyFrame()
      compact = null
      onScroll()
    }

    refresh()
    // Las fuentes web pueden cambiar el ancho del titulo al terminar de cargar
    void document.fonts?.ready.then(refresh)
    const resize = new ResizeObserver(refresh)
    resize.observe(heading)
    resize.observe(header)
    resize.observe(document.documentElement)
    window.addEventListener('scroll', onScroll, { passive: true })
    desktop.addEventListener('change', refresh)
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      window.removeEventListener('scroll', onScroll)
      desktop.removeEventListener('change', refresh)
    }
  }, [titleRef, headerRef, stickyRef, floatRef, barRef, title])
}

/** Bloque de contenido sin caja: titulo pequeño en versalitas sobre una linea fina. */
export function Section({
  title,
  subtitle,
  actions,
  children,
  className = '',
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`animate-rise border-t border-white/[0.07] pt-5 ${className}`}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2 className="text-xs font-semibold tracking-[0.16em] text-slate-300 uppercase">{title}</h2>
          {subtitle && <span className="text-xs text-slate-500">{subtitle}</span>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  )
}

// ---------- Cifras ----------

/**
 * Variacion respecto a un periodo anterior, con flecha y signo (no solo color).
 * `upIsGood`: si subir es bueno (ingresos, ahorro) o malo (gastos).
 */
export function Delta({ current, previous, upIsGood, label }: { current: number; previous: number; upIsGood: boolean; label: string }) {
  if (!previous) return <span className="text-xs text-slate-500">Sin datos de {label}</span>
  const change = ((current - previous) / Math.abs(previous)) * 100
  const flat = Math.abs(change) < 0.5
  const up = change > 0
  const good = up === upIsGood
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      {flat ? (
        <span className="text-slate-400">= igual que {label}</span>
      ) : (
        <>
          <span className={`inline-flex items-center gap-0.5 font-semibold ${good ? 'text-gain' : 'text-loss'}`}>
            <Icon className="size-3.5" strokeWidth={2.5} />
            {Math.abs(change).toLocaleString('es-ES', { maximumFractionDigits: 0 })}%
          </span>
          <span className="text-slate-500">vs {label}</span>
        </>
      )}
    </span>
  )
}

/** Franja de indicadores separados por lineas verticales. */
export function KpiStrip({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`grid animate-rise grid-cols-2 gap-y-6 border-t border-white/[0.07] pt-6 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none lg:divide-x lg:divide-white/[0.07] ${className}`}
    >
      {children}
    </div>
  )
}

export function Kpi({
  label,
  value,
  marker,
  footer,
  icon,
  flash,
}: {
  label: string
  /** Sin valor (undefined), el indicador esta cargando: se muestran huecos en lugar de cifras. */
  value: string | undefined
  /** Numero que se vigila: si sube, el valor se resalta en verde un momento; si baja, en rojo. */
  flash?: number | null
  /** Algo delante del valor (p. ej. el logo de una moneda). */
  icon?: ReactNode
  /** Color de la marca que acompaña a la etiqueta (identifica la serie en los graficos). */
  marker?: string
  footer?: ReactNode
}) {
  const loading = value === undefined
  return (
    <div className="px-0 lg:px-6 lg:first:pl-0">
      <p className="flex items-center gap-2 text-xs font-medium text-slate-400">
        {marker && <span className="size-2 rounded-full" style={{ backgroundColor: marker }} />}
        {label}
      </p>
      {loading ? (
        <>
          {/* Mismas alturas que la cifra y el pie, para que nada se mueva al cargar */}
          <span className="mt-1.5 flex h-7 items-center sm:h-8">
            <Skeleton className="h-6 w-28 sm:h-7" />
          </span>
          {footer && <Skeleton className="mt-2.5 h-3 w-24" />}
        </>
      ) : (
        <>
          <p className="mt-1.5 flex min-w-0 animate-fade-in items-center gap-2 text-xl font-semibold tracking-tight text-white tabular-nums sm:text-2xl">
            {icon}
            <span className="-mx-1 truncate px-1">{flash !== undefined ? <Flash value={flash}>{value}</Flash> : value}</span>
          </p>
          {footer && <div className="mt-1.5 animate-fade-in">{footer}</div>}
        </>
      )}
    </div>
  )
}

/** Cifra grande de cabecera (saldo total...): un hueco mientras carga. */
export function BigNumber({ value }: { value: string | undefined }) {
  return value === undefined ? (
    <span className="mt-2 flex h-10 items-center sm:h-12">
      <Skeleton className="h-9 w-56 rounded-lg sm:h-11" />
    </span>
  ) : (
    <p className="mt-2 animate-fade-in text-4xl font-semibold tracking-tighter text-white tabular-nums sm:text-5xl">{value}</p>
  )
}

// ---------- Selectores ----------

/**
 * Indicador que se desliza hasta la opcion activa (la que lleva data-active="true").
 * Se coloca midiendo el DOM, sin estado de React: la primera vez aparece en su sitio y,
 * a partir de ahi, cada cambio se anima (clase is-ready, ver .slide-indicator en index.css).
 */
function useSlidingIndicator(active: unknown) {
  const containerRef = useRef<HTMLDivElement>(null)
  const indicatorRef = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const container = containerRef.current
    const indicator = indicatorRef.current
    if (!container || !indicator) return
    const place = () => {
      const el = container.querySelector<HTMLElement>(':scope > [data-active="true"]')
      if (!el) {
        indicator.style.opacity = '0'
        return
      }
      indicator.style.opacity = '1'
      indicator.style.width = `${el.offsetWidth}px`
      indicator.style.transform = `translateX(${el.offsetLeft}px)`
    }
    place()
    const frame = requestAnimationFrame(() => indicator.classList.add('is-ready'))
    // Recoloca si cambia el tamaño (fuente cargada, ventana, contadores...)
    const observer = new ResizeObserver(place)
    observer.observe(container)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [active])

  return { containerRef, indicatorRef }
}

/** Pestañas subrayadas (navegacion de nivel de pagina): la linea se desliza a la pestaña activa. */
export function Tabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { value: T; label: string; count?: number }[]
  onChange: (value: T) => void
}) {
  const { containerRef, indicatorRef } = useSlidingIndicator(value)
  return (
    <div ref={containerRef} className="relative flex gap-6 border-b border-white/[0.07]" role="tablist">
      <span ref={indicatorRef} aria-hidden className="slide-indicator absolute -bottom-px left-0 h-0.5 rounded-full bg-primary-400" />
      {options.map((o) => {
        const active = value === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            data-active={active}
            onClick={() => onChange(o.value)}
            className={`relative flex items-center gap-2 pb-3 text-sm font-medium transition-colors duration-300 ${
              active ? 'text-white' : 'text-slate-500 hover:text-slate-200'
            }`}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${active ? 'bg-primary-400/15 text-primary-200' : 'bg-white/5 text-slate-500'}`}>
                {o.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export interface SegmentedOption<T> {
  value: T
  label: string
  icon?: LucideIcon
  /** Clases del fondo deslizante cuando esta opcion esta activa (por defecto, blanco translucido). */
  indicatorClassName?: string
  /** Clases del texto cuando esta opcion esta activa (por defecto, blanco). */
  activeClassName?: string
}

/** Selector en forma de pastillas: el fondo se desliza (y cambia de color) a la opcion elegida. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  fullWidth = false,
  size = 'sm',
}: {
  value: T
  options: SegmentedOption<T>[]
  onChange: (value: T) => void
  /** Ocupa todo el ancho, con las opciones repartidas a partes iguales. */
  fullWidth?: boolean
  size?: 'sm' | 'md'
}) {
  const { containerRef, indicatorRef } = useSlidingIndicator(value)
  const current = options.find((o) => o.value === value)
  return (
    <div
      ref={containerRef}
      role="radiogroup"
      className={`relative rounded-full bg-white/[0.04] p-1 ring-1 ring-white/[0.07] ${fullWidth ? 'grid gap-1' : 'inline-flex'}`}
      style={fullWidth ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
    >
      <span ref={indicatorRef} aria-hidden className={`slide-indicator absolute inset-y-1 left-0 rounded-full ${current?.indicatorClassName ?? 'bg-white/10'}`} />
      {options.map((o) => {
        const active = o.value === value
        const Icon = o.icon
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            data-active={active}
            onClick={() => onChange(o.value)}
            className={`relative flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-colors duration-300 ${
              size === 'md' ? 'px-4 py-2 text-sm' : 'px-3.5 py-1 text-xs'
            } ${active ? (o.activeClassName ?? 'text-white') : 'text-slate-400 hover:text-slate-200'}`}
          >
            {Icon && <Icon className={size === 'md' ? 'size-4' : 'size-3.5'} />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

// ---------- Estados ----------

/**
 * Hueco de carga. Ocupa su sitio desde el principio (nada salta al llegar los datos), pero solo se
 * ve si la carga pasa de 250 ms: si la API responde antes, el contenido aparece sin destello.
 */
export function Skeleton({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden className={`skeleton block rounded-md ${className}`} style={style} />
}

/** Bloque de carga del tamaño de un grafico o seccion. */
export function Loading({ className = 'h-40' }: { className?: string }) {
  return <Skeleton className={`rounded-2xl ${className}`} />
}

/** Filas de carga con la forma de una lista (icono, dos lineas e importe). */
export function LoadingRows({ rows = 5, avatar = 'size-9' }: { rows?: number; avatar?: string }) {
  return (
    <ul aria-busy>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-3 border-b border-white/[0.05] py-3 last:border-0">
          <Skeleton className={`shrink-0 rounded-full ${avatar}`} />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5" style={{ width: `${55 - ((i * 13) % 25)}%` }} />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-4 w-20" />
        </li>
      ))}
    </ul>
  )
}

export function EmptyState({ title, children, icon: Icon = Inbox }: { title: string; children?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-4 grid size-12 place-items-center rounded-full bg-white/[0.04] text-slate-500 ring-1 ring-white/[0.07]">
        <Icon className="size-5" />
      </span>
      <p className="font-medium text-slate-200">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-slate-500">{children}</div>}
    </div>
  )
}

export function ErrorMessage({ error }: { error: unknown }) {
  if (!error) return null
  return <ErrorBox error={error} />
}

/**
 * El aviso de error: lo anuncian los lectores de pantalla (role=alert), entra con un fundido corto y, si ha quedado
 * fuera de la vista (al final de un formulario largo), se trae a ella. Un error nuevo (key) repite la entrada.
 */
function ErrorBox({ error }: { error: unknown }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ref.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
  }, [error])
  const message = error instanceof Error ? error.message : String(error)
  const fieldErrors = error instanceof ApiError ? Object.entries(error.fieldErrors) : []
  return (
    <div ref={ref} key={message} role="alert" className="flex animate-fade-in gap-3 rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-200 ring-1 ring-rose-500/20">
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-rose-400" />
      <div>
        <p>{message}</p>
        {fieldErrors.length > 0 && (
          <ul className="mt-1 list-inside list-disc text-rose-300/90">
            {fieldErrors.map(([field, msg]) => (
              <li key={field}>
                <span className="font-medium">{field}</span>: {msg}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

// ---------- Formularios ----------

export function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">{label}</span>
      {children}
    </label>
  )
}

// ---------- Modal ----------

/**
 * Bloquea el scroll de la pagina y devuelve como desbloquearlo.
 * En movil (panel a pantalla completa) ademas fija el body en su sitio: si la pagina de detras se puede desplazar,
 * Safari en iOS la mueve al abrirse el teclado y todo el panel sube un poco. Con el body fijo no hay nada que mover.
 * En PC no: la pagina se ve detras del panel y el titulo fijo depende del scroll.
 */
function lockPageScroll(): () => void {
  const root = document.documentElement
  const body = document.body
  const previous = { overflow: root.style.overflow, position: body.style.position, top: body.style.top, width: body.style.width }
  root.style.overflow = 'hidden'
  const mobile = !window.matchMedia('(min-width: 640px)').matches
  const scrollY = window.scrollY
  if (mobile) {
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.width = '100%'
  }
  return () => {
    root.style.overflow = previous.overflow
    if (!mobile) return
    body.style.position = previous.position
    body.style.top = previous.top
    body.style.width = previous.width
    // Al instante: con scroll suave se veria la pagina desplazarse al cerrar
    window.scrollTo({ top: scrollY, behavior: 'instant' })
  }
}

/** Cierre animado del panel abierto: recibe lo que hay que hacer cuando termine de salir. */
const ModalCloseContext = createContext<((after?: () => void) => void) | null>(null)

/**
 * Panel de formularios y detalles.
 * - PC: entra desde la derecha y ocupa todo el alto, con el fondo oscurecido.
 * - Movil: ocupa toda la pantalla, como una pagina normal (sin animacion), con flecha para volver.
 * En PC, al cerrarlo (X, Escape, clic fuera o Cancelar) sale con la misma animacion antes de desmontarse.
 */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const [closing, setClosing] = useState(false)
  const afterClose = useRef<(() => void) | undefined>(undefined)

  const requestClose = useCallback(
    (after?: () => void) => {
      // En movil el panel es una pagina normal, sin animacion: se cierra al momento
      if (!window.matchMedia('(min-width: 640px)').matches) {
        ;(after ?? onClose)()
        return
      }
      afterClose.current = after
      setClosing(true)
    },
    [onClose],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && requestClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [requestClose])

  // La pagina de detras no se desplaza mientras el panel esta abierto (solo al abrir y cerrar, nunca entre medias)
  useEffect(() => lockPageScroll(), [])

  // En movil, al abrirse el teclado (p. ej. el importe enfocado al abrir) el navegador sube la pagina y la cabecera,
  // con la flecha para cerrar, quedaba fuera de la pantalla. El panel se ajusta a la parte visible, encima del teclado.
  const viewportRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const vv = window.visualViewport
    const el = viewportRef.current
    if (!vv || !el || window.matchMedia('(min-width: 640px)').matches) return
    const fit = () => {
      el.style.top = `${vv.offsetTop}px`
      el.style.height = `${vv.height}px`
      el.style.bottom = 'auto'
    }
    fit()
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => {
      vv.removeEventListener('resize', fit)
      vv.removeEventListener('scroll', fit)
    }
  }, [])

  function handleAnimationEnd(e: AnimationEvent<HTMLDivElement>) {
    if (!closing || e.target !== e.currentTarget) return
    ;(afterClose.current ?? onClose)()
  }

  return (
    <ModalCloseContext.Provider value={requestClose}>
      <div ref={viewportRef} className="fixed inset-0 z-50" onMouseDown={() => requestClose()}>
        <div aria-hidden className={`absolute inset-0 hidden bg-black/60 backdrop-blur-[2px] sm:block ${closing ? 'animate-fade-out' : 'animate-fade-in'}`} />
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className={`absolute inset-0 flex flex-col bg-(--panel) [--panel:#0a0a0b] sm:left-auto sm:w-full sm:max-w-xl sm:border-l sm:border-white/10 sm:shadow-2xl sm:shadow-black/60 sm:[--panel:#131315] ${
            closing ? 'sm:animate-drawer-out' : 'sm:animate-drawer-in'
          }`}
          onMouseDown={(e) => e.stopPropagation()}
          onAnimationEnd={handleAnimationEnd}
        >
          <header className="flex shrink-0 items-center gap-2 border-b border-white/[0.07] px-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 sm:px-7 sm:py-5">
            <span className="sm:hidden">
              <IconButton icon={ArrowLeft} label="Cerrar" onClick={() => requestClose()} />
            </span>
            <h2 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight text-white">{title}</h2>
            <span className="hidden sm:block">
              <IconButton icon={X} label="Cerrar" onClick={() => requestClose()} />
            </span>
          </header>
          <div className="flex-1 overflow-y-auto overscroll-contain">
            <div className="px-5 pt-4 pb-[calc(1.75rem+env(safe-area-inset-bottom))] sm:px-7 sm:pt-6">{children}</div>
          </div>
        </div>
      </div>
    </ModalCloseContext.Provider>
  )
}

/** Pie estandar de los formularios en panel: queda fijo abajo mientras se desplaza el formulario. */
export function FormActions({
  onCancel,
  saving,
  submitLabel = 'Guardar',
  wide = false,
}: {
  onCancel: () => void
  saving: boolean
  submitLabel?: string
  /** Un solo boton de guardar a todo lo ancho (para cerrar ya esta la X del modal). */
  wide?: boolean
}) {
  const requestClose = useContext(ModalCloseContext)
  if (wide) {
    return (
      <div className="sticky bottom-0 z-10 -mx-5 mt-4 -mb-[calc(1.75rem+env(safe-area-inset-bottom))] bg-(--panel)/90 px-5 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur sm:-mx-7 sm:mt-7 sm:px-7 sm:pt-4 sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <button
          type="submit"
          disabled={saving}
          className="group flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary-400 text-[15px] font-semibold text-slate-950 transition-[background-color,transform] hover:bg-primary-300 active:scale-[0.98] disabled:opacity-60"
        >
          {saving ? 'Guardando…' : submitLabel}
          {!saving && <ArrowRight className="size-4 transition-transform duration-300 ease-smooth group-hover:translate-x-0.5" strokeWidth={2.5} />}
        </button>
      </div>
    )
  }
  return (
    <div className="sticky bottom-0 z-10 -mx-5 mt-5 -mb-[calc(1.75rem+env(safe-area-inset-bottom))] flex justify-end gap-2 border-t border-white/[0.07] bg-(--panel)/90 px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur sm:-mx-7 sm:mt-7 sm:px-7 sm:pt-4 sm:pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <Button variant="ghost" onClick={() => (requestClose ? requestClose(onCancel) : onCancel())}>
        Cancelar
      </Button>
      <Button type="submit" disabled={saving}>
        {saving ? 'Guardando…' : submitLabel}
      </Button>
    </div>
  )
}
