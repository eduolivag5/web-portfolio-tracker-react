// Utilidades comunes de los paneles flotantes (desplegables, calendario): se pintan en un portal con
// posicion fija, junto a su boton, y se cierran al pulsar fuera.
import { useEffect, type RefObject } from 'react'

export interface PopoverPosition {
  left: number
  width: number
  top?: number
  bottom?: number
  maxHeight: number
  up: boolean
}

const GAP = 6
const MARGIN = 8

/** Debajo del boton, o encima si abajo no cabe y arriba hay mas sitio. Nunca se sale por los lados. */
export function measurePopover(trigger: HTMLElement, { minWidth = 200, maxHeight = 288, minBelow = 180 } = {}): PopoverPosition {
  const r = trigger.getBoundingClientRect()
  const below = window.innerHeight - r.bottom - GAP - MARGIN
  const above = r.top - GAP - MARGIN
  const up = below < Math.min(maxHeight, minBelow) && above > below
  const width = Math.min(Math.max(r.width, minWidth), window.innerWidth - MARGIN * 2)
  const left = Math.max(MARGIN, Math.min(r.left, window.innerWidth - width - MARGIN))
  return up
    ? { left, width, bottom: window.innerHeight - r.top + GAP, maxHeight: Math.min(maxHeight, above), up }
    : { left, width, top: r.bottom + GAP, maxHeight: Math.min(maxHeight, below), up }
}

/** Estilo del panel segun su posicion (la animacion de entrada se desplaza hacia el boton). */
export function popoverStyle(position: PopoverPosition) {
  return {
    left: position.left,
    width: position.width,
    top: position.top,
    bottom: position.bottom,
    maxHeight: position.maxHeight,
    transformOrigin: position.up ? 'bottom' : 'top',
    ['--dropdown-shift' as string]: position.up ? '4px' : '-4px',
  }
}

/** Mientras esta abierto: se cierra al pulsar fuera y se recoloca al desplazar o redimensionar. */
export function usePopoverDismiss(
  open: boolean,
  triggerRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  onDismiss: () => void,
  onReposition: () => void,
) {
  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!triggerRef.current?.contains(target) && !panelRef.current?.contains(target)) onDismiss()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('resize', onReposition)
    window.addEventListener('scroll', onReposition, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('resize', onReposition)
      window.removeEventListener('scroll', onReposition, true)
    }
    // Los callbacks cambian en cada render; solo importa abrir y cerrar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
}
