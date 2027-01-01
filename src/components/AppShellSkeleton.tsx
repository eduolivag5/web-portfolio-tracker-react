import { AppLogo } from './AppLogo'
import { Skeleton } from './ui'

/**
 * La web entera mientras llega su codigo justo despues de entrar: barra lateral (PC) y barra inferior (movil). La
 * pagina se deja vacia, con la barra fina de carga arriba: aparece entera cuando esta lista (ver PageGate).
 * Usa las mismas medidas que Layout para que el cambio a la web real no se note.
 */
export function AppShellSkeleton() {
  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-white/[0.07] bg-[#0a0a0b]/85 lg:block">
        <div className="flex items-center gap-3 px-6 pt-8 pb-10">
          <AppLogo className="size-9" />
          <div className="leading-tight">
            <p className="font-semibold tracking-tight text-white">Mis finanzas</p>
            <p className="text-[11px] text-slate-500">Control de presupuesto</p>
          </div>
        </div>
        <div className="px-3 pb-5">
          <Skeleton className="h-10 w-full rounded-full" />
        </div>
        <div className="flex flex-col gap-3 px-6">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 py-1.5">
              <Skeleton className="size-[18px] rounded-md" />
              <Skeleton className="h-3.5 w-24" />
            </div>
          ))}
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-5 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-8 lg:px-12 lg:py-10">
        <div className="page-progress" role="progressbar" aria-label="Cargando" />
      </main>
      <div className="fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex justify-center lg:hidden">
        <Skeleton className="h-16 w-[min(22rem,calc(100%-2.5rem))] rounded-full" />
      </div>
    </div>
  )
}
