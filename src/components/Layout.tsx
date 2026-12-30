import { ArrowLeftRight, Bitcoin, LayoutDashboard, LogOut, ShieldCheck, Wallet } from 'lucide-react'
import { Suspense, useLayoutEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { useLiveSync } from '../hooks/useLiveSync'
import { clearSession } from '../lib/auth'
import { AppLogo } from './AppLogo'
import { Loading } from './ui'

const links = [
  { to: '/', label: 'Resumen', icon: LayoutDashboard },
  { to: '/movimientos', label: 'Movimientos', icon: ArrowLeftRight },
  { to: '/cuentas', label: 'Cuentas', icon: Wallet },
  { to: '/cripto', label: 'Cripto', icon: Bitcoin },
]

/** Paginas que no estan en el menu y cuelgan de Movimientos: con ellas abiertas, se marca Movimientos. */
const underTransactions = ['/recurrentes', '/categorias']

export default function Layout() {
  const { pathname } = useLocation()
  // Con la web abierta, los datos se actualizan solos si cambian en la API (cada 30 s)
  useLiveSync()

  // Al cambiar de pagina se empieza arriba, sin animar el scroll (el smooth del CSS es para lo demas)
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname])

  return (
    <div className="min-h-screen lg:flex">
      {/* PC: barra lateral. En movil no hay barra superior: la navegacion va abajo (MobileNav) */}
      <aside className="sticky top-0 z-40 hidden h-screen w-60 shrink-0 border-r border-white/[0.07] bg-[#0a0a0b]/85 backdrop-blur-xl lg:block">
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-3 px-6 pt-8 pb-10">
            <AppLogo className="size-9 drop-shadow-[0_4px_16px_rgba(76,116,255,0.45)]" />
            <div className="leading-tight">
              <p className="font-semibold tracking-tight text-white">Mis finanzas</p>
              <p className="text-[11px] text-slate-500">Control de presupuesto</p>
            </div>
          </div>

          <nav className="flex flex-col gap-1 px-3">
            {links.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive: active }) =>
                  `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm whitespace-nowrap transition-colors ${
                    active || (to === '/movimientos' && underTransactions.some((p) => pathname.startsWith(p))) ? 'bg-white/[0.06] font-semibold text-white' : 'font-medium text-slate-400 hover:text-slate-100'
                  }`
                }
              >
                {({ isActive: active }) => {
                  const isActive = active || (to === '/movimientos' && underTransactions.some((p) => pathname.startsWith(p)))
                  return (
                  <>
                    <Icon className={`size-[18px] ${isActive ? 'text-primary-300' : 'text-slate-500 group-hover:text-slate-300'}`} strokeWidth={isActive ? 2.25 : 2} />
                    {label}
                  </>
                  )
                }}
              </NavLink>
            ))}
          </nav>

          <div className="mt-auto flex flex-col gap-1 px-3 pb-6">
            <NavLink
              to="/seguridad"
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                  isActive ? 'bg-white/[0.06] font-semibold text-white' : 'font-medium text-slate-400 hover:text-slate-100'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <ShieldCheck className={`size-[18px] ${isActive ? 'text-primary-300' : 'text-slate-500 group-hover:text-slate-300'}`} />
                  Seguridad
                </>
              )}
            </NavLink>
            <button
              type="button"
              onClick={clearSession}
              className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:text-slate-100"
            >
              <LogOut className="size-[18px] text-slate-500 group-hover:text-slate-300" />
              Cerrar sesión
            </button>
          </div>
        </div>
      </aside>

      {/* En movil: arriba se respeta el area segura (notch) y abajo queda hueco para la barra de navegacion */}
      <main className="min-w-0 flex-1 px-5 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-8 lg:px-12 lg:py-10">
        <div key={pathname} className="mx-auto max-w-7xl animate-page-in">
          {/* Mientras llega el codigo de la pagina (solo la primera vez que se abre) */}
          <Suspense fallback={<Loading className="h-64" />}>
            <Outlet />
          </Suspense>
        </div>
      </main>

      <MobileNav />
    </div>
  )
}

/** Navegacion inferior en movil: los mismos menus que en PC; el de Resumen lleva el logo de la web. */
function MobileNav() {
  const { pathname } = useLocation()
  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-[#0a0a0b]/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
    >
      <div className="mx-auto grid max-w-lg px-2" style={{ gridTemplateColumns: `repeat(${links.length}, minmax(0, 1fr))` }}>
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className="group flex flex-col items-center gap-1 pt-2.5 pb-2 text-[10.5px] font-medium">
            {({ isActive: active }) => {
              const isActive = active || (to === '/movimientos' && underTransactions.some((p) => pathname.startsWith(p)))
              return (
              <>
                <span
                  className={`grid h-8 w-14 place-items-center rounded-full transition-colors duration-300 ${isActive ? 'bg-primary-500/15' : 'group-active:bg-white/[0.06]'}`}
                >
                  {to === '/' ? (
                    <AppLogo className={`size-[22px] transition-[filter,opacity] duration-300 ${isActive ? '' : 'opacity-60 grayscale'}`} />
                  ) : (
                    <Icon className={`size-[21px] transition-colors duration-300 ${isActive ? 'text-primary-300' : 'text-slate-500'}`} strokeWidth={isActive ? 2.25 : 1.9} />
                  )}
                </span>
                <span className={`transition-colors duration-300 ${isActive ? 'font-semibold text-white' : 'text-slate-500'}`}>{label}</span>
              </>
              )
            }}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
