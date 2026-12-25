import { ArrowLeftRight, LayoutDashboard, Tags, Wallet } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'

const links = [
  { to: '/', label: 'Resumen', icon: LayoutDashboard },
  { to: '/movimientos', label: 'Movimientos', icon: ArrowLeftRight },
  { to: '/cuentas', label: 'Cuentas', icon: Wallet },
  { to: '/categorias', label: 'Categorías', icon: Tags },
]

export default function Layout() {
  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#060912]/85 backdrop-blur-xl lg:h-screen lg:w-60 lg:shrink-0 lg:border-r lg:border-b-0">
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-3 px-5 py-4 lg:px-6 lg:pt-8 lg:pb-10">
            <span className="grid size-9 place-items-center rounded-xl bg-primary-400 text-sm font-bold text-slate-950">€</span>
            <div className="leading-tight">
              <p className="font-semibold tracking-tight text-white">Mis finanzas</p>
              <p className="text-[11px] text-slate-500">Control de presupuesto</p>
            </div>
          </div>

          <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-3 lg:pb-0">
            {links.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm whitespace-nowrap transition-colors ${
                    isActive ? 'bg-white/[0.06] font-semibold text-white' : 'font-medium text-slate-400 hover:text-slate-100'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className={`size-[18px] ${isActive ? 'text-primary-300' : 'text-slate-500 group-hover:text-slate-300'}`} strokeWidth={isActive ? 2.25 : 2} />
                    {label}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-5 py-10 sm:px-8 lg:px-14 lg:py-14">
        <div className="mx-auto max-w-7xl">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
