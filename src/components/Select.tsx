import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { inputBaseClass, inputClass } from '../lib/styles'
import { measurePopover, popoverStyle, usePopoverDismiss, type PopoverPosition } from './popover'

export interface SelectOption<T> {
  value: T
  label: string
  /** Icono, logo o marca de color delante del texto (en la lista y en el boton). */
  icon?: ReactNode
  /** Texto secundario debajo de la etiqueta, solo en la lista. */
  hint?: string
}


/**
 * Desplegable con el estilo de la web (sustituye al <select> nativo).
 * La lista se pinta en un portal con posicion fija: no la recortan los paneles con scroll.
 * Teclado: flechas, Inicio/Fin, Enter o Espacio para elegir, Escape para cerrar y una letra para saltar.
 */
export function Select<T extends string | number>({
  value,
  options,
  onChange,
  placeholder = 'Elegir…',
  size = 'md',
  className = '',
  'aria-label': ariaLabel,
}: {
  value: T
  options: SelectOption<T>[]
  onChange: (value: T) => void
  placeholder?: string
  /** sm: compacto, para barras de filtros. */
  size?: 'sm' | 'md'
  className?: string
  'aria-label'?: string
}) {
  const id = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [position, setPosition] = useState<PopoverPosition | null>(null)
  const [activeIndex, setActiveIndex] = useState(-1)
  const open = position !== null
  const selectedIndex = options.findIndex((o) => o.value === value)
  const selected = options[selectedIndex]

  function openList(index = selectedIndex) {
    if (!triggerRef.current) return
    setPosition(measurePopover(triggerRef.current))
    setActiveIndex(index >= 0 ? index : 0)
  }

  function close(focusTrigger = true) {
    setPosition(null)
    if (focusTrigger) triggerRef.current?.focus()
  }

  function choose(index: number) {
    const option = options[index]
    if (option) onChange(option.value)
    close()
  }

  function moveTo(index: number) {
    const next = Math.max(0, Math.min(options.length - 1, index))
    setActiveIndex(next)
    requestAnimationFrame(() => document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' }))
  }

  // Mientras esta abierta: se cierra al pulsar fuera y se recoloca al desplazar o redimensionar
  usePopoverDismiss(open, triggerRef, listRef, () => close(false), () => triggerRef.current && setPosition(measurePopover(triggerRef.current)))

  // Al abrir, la opcion elegida a la vista
  useEffect(() => {
    if (open && selectedIndex >= 0) document.getElementById(`${id}-${selectedIndex}`)?.scrollIntoView({ block: 'nearest' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()
        openList()
      }
      return
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        moveTo(activeIndex + 1)
        break
      case 'ArrowUp':
        e.preventDefault()
        moveTo(activeIndex - 1)
        break
      case 'Home':
        e.preventDefault()
        moveTo(0)
        break
      case 'End':
        e.preventDefault()
        moveTo(options.length - 1)
        break
      case 'Enter':
      case ' ':
        e.preventDefault()
        choose(activeIndex)
        break
      case 'Escape':
        // Que no cierre tambien el panel en el que esta el desplegable
        e.preventDefault()
        e.stopPropagation()
        close()
        break
      case 'Tab':
        close(false)
        break
      default:
        // Una letra salta a la siguiente opcion que empieza por ella
        if (e.key.length === 1 && /\S/.test(e.key)) {
          const key = e.key.toLowerCase()
          const start = activeIndex + 1
          const order = [...options.slice(start), ...options.slice(0, start)]
          const match = order.findIndex((o) => o.label.toLowerCase().startsWith(key))
          if (match >= 0) moveTo((start + match) % options.length)
        }
    }
  }

  const sizeClass = size === 'sm' ? `${inputBaseClass} py-1.5 text-xs` : inputClass

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? `${id}-${activeIndex}` : undefined}
        aria-label={ariaLabel}
        onClick={() => (open ? close() : openList())}
        onKeyDown={handleKeyDown}
        className={`${sizeClass} flex items-center gap-2 text-left ${open ? 'bg-zinc-950/80 ring-primary-400/50' : ''} ${className}`}
      >
        {selected?.icon && <span className="flex shrink-0 items-center">{selected.icon}</span>}
        <span className={`min-w-0 flex-1 truncate ${selected ? '' : 'text-slate-500'}`}>{selected?.label ?? placeholder}</span>
        <ChevronDown className={`size-4 shrink-0 text-slate-500 transition-transform duration-200 ${open ? 'rotate-180 text-slate-300' : ''}`} />
      </button>

      {open &&
        createPortal(
          <ul
            ref={listRef}
            id={`${id}-list`}
            role="listbox"
            aria-label={ariaLabel}
            className="fixed z-[70] animate-dropdown overflow-y-auto overscroll-contain rounded-xl bg-[#161618]/95 p-1 shadow-2xl ring-1 shadow-black/50 ring-white/10 backdrop-blur-xl"
            style={popoverStyle(position)}
          >
            {options.map((o, i) => {
              const isSelected = i === selectedIndex
              const isActive = i === activeIndex
              return (
                <li
                  key={String(o.value)}
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={isSelected}
                  // Sin perder el foco del boton (asi el teclado sigue funcionando)
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActiveIndex(i)}
                  onClick={() => choose(i)}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                    isActive ? 'bg-white/[0.07] text-white' : 'text-slate-300'
                  }`}
                >
                  {o.icon && <span className="flex shrink-0 items-center">{o.icon}</span>}
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate ${isSelected ? 'font-semibold text-white' : ''}`}>{o.label}</span>
                    {o.hint && <span className="block truncate text-xs text-slate-500">{o.hint}</span>}
                  </span>
                  {isSelected && <Check className="size-4 shrink-0 text-primary-300" />}
                </li>
              )
            })}
          </ul>,
          document.body,
        )}
    </>
  )
}
