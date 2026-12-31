import { AppLogo } from './AppLogo'
import { Skeleton } from './ui'

/**
 * Contenido de una pagina mientras se descarga su codigo: titulo, fila de indicadores y bloques. Tiene la misma
 * forma que casi todas las paginas, asi que al llegar no salta nada.
 */
export function PageSkeleton() {
  return (
    <div aria-busy aria-label="Cargando">
      <Skeleton className="mb-8 h-9 w-48 rounded-xl sm:h-10" />
      <div className="mb-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="rounded-3xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06]">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="mt-3 h-7 w-28 rounded-lg" />
            <Skeleton className="mt-3 h-3 w-20" />
          </div>
        ))}
      </div>
      <Skeleton className="mb-10 h-64 w-full rounded-3xl" />
      <div className="space-y-3">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5" style={{ width: `${55 - ((i * 13) % 25)}%` }} />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-4 w-20" />
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * La web entera mientras llega su codigo justo despues de entrar: barra lateral (PC), pagina y barra inferior (movil).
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
        <div className="mx-auto max-w-7xl">
          <PageSkeleton />
        </div>
      </main>
      <div className="fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex justify-center lg:hidden">
        <Skeleton className="h-16 w-[min(22rem,calc(100%-2.5rem))] rounded-full" />
      </div>
    </div>
  )
}
