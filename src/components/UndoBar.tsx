import { Undo2 } from 'lucide-react'
import { createPortal } from 'react-dom'

/**
 * Aviso flotante tras borrar: "Movimiento borrado · Deshacer". Va en el mismo sitio que la barra de seleccion
 * (encima de la barra de navegacion en movil; abajo en el centro en PC).
 */
export function UndoBar({ message, onUndo }: { message: string; onUndo: () => void }) {
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex animate-rise justify-center px-4 lg:bottom-6 lg:left-60">
      <div
        role="status"
        className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-full bg-[#1c1c1f]/95 py-2 pr-2 pl-5 shadow-[0_16px_40px_-10px_rgba(0,0,0,0.85)] ring-1 ring-white/[0.1] backdrop-blur-xl"
      >
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-white">{message}</p>
        <button
          type="button"
          onClick={onUndo}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary-400 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-primary-300"
        >
          <Undo2 className="size-4" strokeWidth={2.5} />
          Deshacer
        </button>
      </div>
    </div>,
    document.body,
  )
}
