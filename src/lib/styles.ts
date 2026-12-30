/** Aspecto comun de inputs y selects, sin relleno ni tamaño de letra (cada tamaño pone los suyos). */
export const inputBaseClass =
  'block w-full rounded-xl border-0 bg-zinc-950/60 px-3.5 text-slate-100 ring-1 ring-white/10 transition placeholder:text-slate-500 hover:ring-white/20 focus:bg-zinc-950/80 focus:ring-white/20 focus:outline-none'

/**
 * Estilo comun de inputs y selects. En movil la letra es de 16px: con menos, Safari en iOS hace zoom al escribir
 * y parece que la pagina se sube. Mismo alto (40px) en movil y en PC.
 */
export const inputClass = `${inputBaseClass} py-2 text-base sm:py-2.5 sm:text-sm`
