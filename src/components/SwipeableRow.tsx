import type { LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'

export interface SwipeAction {
  key: string
  label: string
  icon: LucideIcon
  /** Colores del boton (fondo y texto). */
  className: string
  onClick: () => void
}

const ACTION_WIDTH = 72 // ancho de cada boton de accion (px)
const AXIS_THRESHOLD = 8 // px antes de decidir si el gesto es horizontal o vertical
const OPEN_EVENT = 'swipe-row:open' // al abrirse una fila, las demas se cierran

/**
 * Fila que se desliza hacia la izquierda con el dedo para mostrar acciones rapidas de colores (como en las apps nativas).
 * - Deslizar, solo con pantalla tactil: con raton siguen los botones que aparecen al pasar por encima.
 * - Tocar o hacer click en cualquier parte de la fila (fuera de sus botones) llama a onTap.
 * - El scroll vertical sigue funcionando: solo los gestos horizontales mueven la fila.
 * - Al soltar se queda abierta si se ha deslizado mas de la mitad o con un gesto rapido; si no, vuelve a su sitio.
 * - Solo una abierta a la vez. Tocar la fila abierta, o fuera de ella, la cierra.
 * - Las acciones se descubren por la derecha a medida que se desliza (nunca quedan debajo del contenido).
 * - Cerrada, las acciones no estan en el DOM: asi nunca puede quedar asomando una franja de color.
 */
export function SwipeableRow({
  actions,
  onTap,
  className = '',
  children,
}: {
  actions: SwipeAction[]
  /** Toque sobre la fila (con las acciones cerradas y fuera de sus botones), con el dedo o con el raton. */
  onTap?: () => void
  className?: string
  children: ReactNode
}) {
  const id = useId()
  const width = actions.length * ACTION_WIDTH
  const [open, setOpen] = useState(false)
  // Acciones montadas: desde que empieza a deslizarse hasta que termina de cerrarse
  const [revealed, setRevealed] = useState(false)
  // Cambia al soltar una fila cerrada, para volver a programar el desmontaje de las acciones
  const [closeNonce, setCloseNonce] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const frontRef = useRef<HTMLDivElement>(null)
  const actionsRef = useRef<HTMLDivElement>(null)
  /*
   * El arrastre no pasa por el estado de React: se escribe directamente en el DOM para que la fila siga
   * al dedo sin retraso (React agrupa y retrasa los renders de eventos continuos como pointermove).
   */
  const gesture = useRef<{
    x: number
    y: number
    base: number
    axis: 'h' | 'v' | null
  } | null>(null)
  const dragging = useRef(false)
  const dragOffset = useRef(0)
  const justSwiped = useRef(false)
  // Ultimas posiciones del dedo, para detectar un gesto rapido
  const samples = useRef<{ x: number; t: number }[]>([])

  function changeOpen(next: boolean) {
    setOpen(next)
    if (next) window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }))
  }

  // Abierta: se cierra si se abre otra fila o si se toca fuera
  useEffect(() => {
    if (!open) return
    const onOtherOpened = (e: Event) => (e as CustomEvent<string>).detail !== id && setOpen(false)
    const onPointerOutside = (e: globalThis.PointerEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener(OPEN_EVENT, onOtherOpened)
    document.addEventListener('pointerdown', onPointerOutside, true)
    return () => {
      window.removeEventListener(OPEN_EVENT, onOtherOpened)
      document.removeEventListener('pointerdown', onPointerOutside, true)
    }
  }, [open, id])

  // Cerrada: cuando termina la animacion de vuelta (300 ms) se desmontan las acciones
  useEffect(() => {
    if (open || !revealed) return
    const timer = setTimeout(() => {
      if (!dragging.current) setRevealed(false)
    }, 350)
    return () => clearTimeout(timer)
  }, [open, revealed, closeNonce])

  function paint(x: number) {
    if (frontRef.current) frontRef.current.style.transform = `translate3d(${x}px, 0, 0)`
    const actionsEl = actionsRef.current
    if (actionsEl) {
      // Las acciones pueden montarse ya empezado el arrastre: tambien sin transicion mientras se arrastra
      if (dragging.current) actionsEl.style.transition = 'none'
      actionsEl.style.width = `${Math.max(0, -x)}px`
    }
  }

  function setTransition(enabled: boolean) {
    for (const el of [frontRef.current, actionsRef.current]) if (el) el.style.transition = enabled ? '' : 'none'
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse') return
    gesture.current = {
      x: e.clientX,
      y: e.clientY,
      base: open ? -width : 0,
      axis: null,
    }
    samples.current = [{ x: e.clientX, t: e.timeStamp }]
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current
    if (!g) return
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (!g.axis) {
      if (Math.abs(dx) < AXIS_THRESHOLD && Math.abs(dy) < AXIS_THRESHOLD) return
      g.axis = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v'
      if (g.axis !== 'h') return
      // Empieza el arrastre: sin transicion desde ya, para seguir al dedo al instante
      e.currentTarget.setPointerCapture(e.pointerId)
      dragging.current = true
      setRevealed(true)
      setTransition(false)
    }
    if (g.axis !== 'h') return
    // Fuera de los limites, resistencia elastica
    let next = g.base + dx
    if (next > 0) next *= 0.25
    if (next < -width) next = -width + (next + width) * 0.25
    dragOffset.current = next
    paint(next)
    samples.current.push({ x: e.clientX, t: e.timeStamp })
    if (samples.current.length > 4) samples.current.shift()
  }

  function finish() {
    const g = gesture.current
    gesture.current = null
    if (!g || g.axis !== 'h' || !dragging.current) return
    dragging.current = false
    // Evita que el click que llega al soltar cuente como toque
    justSwiped.current = true
    setTimeout(() => (justSwiped.current = false), 80)
    // Velocidad final (px/ms): un gesto rapido abre o cierra aunque no se llegue a la mitad
    const s = samples.current
    const first = s[0]
    const last = s[s.length - 1]
    const velocity = s.length > 1 && last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0
    const shouldOpen = velocity < -0.4 ? true : velocity > 0.4 ? false : dragOffset.current < -width / 2
    setTransition(true)
    paint(shouldOpen ? -width : 0)
    changeOpen(shouldOpen)
    if (!shouldOpen) setCloseNonce((n) => n + 1)
  }

  // En fase de captura: tras deslizar, o con la fila abierta, el toque no llega al contenido
  function onClickCapture(e: MouseEvent<HTMLDivElement>) {
    if (justSwiped.current || open) {
      e.preventDefault()
      e.stopPropagation()
      if (open && !justSwiped.current) changeOpen(false)
      return
    }
    const interactive = (e.target as HTMLElement).closest('button, a, input, select, textarea, [role="button"]')
    if (onTap && (!interactive || interactive === e.currentTarget)) onTap()
  }

  const offset = open ? -width : 0

  return (
    <div ref={rootRef} className={`relative overflow-hidden ${className}`}>
      {/* Acciones: detras, a la derecha; su ancho crece con el desplazamiento */}
      {(revealed || open) && (
        <div
          ref={actionsRef}
          aria-hidden={!open}
          className="absolute inset-y-0 right-0 overflow-hidden transition-[width] duration-300 ease-smooth"
          style={{ width: Math.max(0, -offset) }}
        >
          <div className="absolute inset-y-0 right-0 flex" style={{ width }}>
            {actions.map(({ key, label, icon: Icon, className: colors, onClick }) => (
              <button
                key={key}
                type="button"
                tabIndex={open ? 0 : -1}
                onClick={() => {
                  changeOpen(false)
                  onClick()
                }}
                className={`flex h-full flex-col items-center justify-center gap-1 text-[11px] font-semibold active:brightness-110 ${colors}`}
                style={{ width: ACTION_WIDTH }}
              >
                <Icon className="size-5" />
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Contenido deslizable: solo scroll vertical nativo y sin seleccionar texto al arrastrar */}
      <div
        ref={frontRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={finish}
        // Solo cuando la pierde la propia fila (no un hijo al cederle la captura)
        onLostPointerCapture={(e) => e.target === e.currentTarget && finish()}
        onClickCapture={onClickCapture}
        className={`relative transition-transform duration-300 ease-smooth will-change-transform select-none [touch-action:pan-y] ${onTap ? 'cursor-pointer' : ''}`}
        style={{ transform: `translate3d(${offset}px, 0, 0)` }}
      >
        {children}
      </div>
    </div>
  )
}
