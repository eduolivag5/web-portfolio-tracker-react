import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import VacationCalendar from '../components/planning/VacationCalendar'
import { IconButton, PageHeader } from '../components/ui'
import { currentMonth } from '../lib/format'
import { HOLIDAY_PLACE } from '../lib/holidays'

/** Vacaciones (dentro de Planificacion): calendario laboral de Albacete del año para elegir los dias. */
export default function Vacations() {
  const [params, setParams] = useSearchParams()
  // El año va en la direccion: se conserva al recargar y se puede volver con "atras"
  const year = Number(params.get('año')) || Number(currentMonth().slice(0, 4))
  const setYear = (y: number) => setParams({ año: String(y) }, { replace: true })

  return (
    <>
      <Link
        to="/planificacion"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 transition-colors hover:text-white"
      >
        <ArrowLeft className="size-4" /> Planificación
      </Link>
      <PageHeader
        title="Vacaciones"
        description={`Calendario laboral de ${HOLIDAY_PLACE}. Toca los días laborables que te vas a coger.`}
        actions={
          <div className="flex items-center gap-1 rounded-full px-1 ring-1 ring-white/10">
            <IconButton icon={ChevronLeft} label="Año anterior" onClick={() => setYear(year - 1)} />
            <span className="min-w-12 text-center text-sm font-semibold text-white tabular-nums">{year}</span>
            <IconButton icon={ChevronRight} label="Año siguiente" onClick={() => setYear(year + 1)} />
          </div>
        }
      />
      <VacationCalendar year={year} />
    </>
  )
}
