import {
  Baby,
  Beer,
  Banknote,
  Briefcase,
  Building2,
  Car,
  Clapperboard,
  ChartLine,
  Coffee,
  CreditCard,
  Dumbbell,
  Gamepad2,
  Gift,
  GraduationCap,
  HandCoins,
  HeartPulse,
  House,
  Landmark,
  Music,
  PawPrint,
  PiggyBank,
  Plane,
  Receipt,
  Repeat,
  Scissors,
  ShieldCheck,
  Shirt,
  ShoppingCart,
  Smartphone,
  Tag,
  TennisBall,
  Ticket,
  TrendingUp,
  Undo2,
  Users,
  UtensilsCrossed,
  Vault,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { AccountType, Category } from '../api/types'

/** Colores de los graficos (los mismos que --color-income/--color-expense de index.css). */
export const chartColors = {
  income: '#3d7bff',
  expense: '#ff6a1a',
  grid: '#222226', // un paso sobre el fondo
  axis: '#64748b', // slate-500
  reference: '#94a3b8', // slate-400: lineas de referencia (media...)
  surface: '#0a0a0b', // fondo de la pagina: separa porciones y segmentos
  other: '#475569', // slate-600: "Otras"
}

/**
 * Paleta categorica para modo oscuro, en orden fijo (validada para daltonismo por pares adyacentes).
 * Se usa para categorias sin color, para las cuentas y como color por defecto de las categorias nuevas.
 */
export const categoricalPalette = ['#3d7bff', '#ff6a1a', '#00c29a', '#f5a400', '#ff4f9a', '#14c43a', '#a48bff', '#ff5c5c']

/** Color de una categoria: el suyo o, si no tiene, uno fijo segun su id (sigue a la categoria, no a su posicion). */
export function categoryColor(category: Pick<Category, 'id' | 'color'> | undefined | null): string {
  if (!category) return chartColors.other
  return category.color ?? categoricalPalette[(category.id - 1) % categoricalPalette.length]
}

/** Color fijo de una cuenta segun su id. */
export function accountColor(id: number): string {
  return categoricalPalette[(id - 1) % categoricalPalette.length]
}

/** Icono de cada tipo de cuenta. */
export const accountTypeIcon: Record<AccountType, LucideIcon> = {
  CHECKING: Landmark,
  SAVINGS: PiggyBank,
  REMUNERATED: HandCoins,
  DEPOSIT: Vault,
  HOUSING: House,
  SHARED: Users,
  INVESTMENT: ChartLine,
  BROKER: ChartLine,
  PENSION: Briefcase,
  CASH: Banknote,
  LOAN: Building2,
  MORTGAGE: Building2,
  CREDIT_CARD: CreditCard,
  OTHER: Wallet,
}

// La API no guarda iconos de categoria: se deducen del nombre. El primero que coincide gana.
const categoryIconRules: [RegExp, LucideIcon][] = [
  [/cine|pelicula/, Clapperboard],
  [/copa|bebida|cerveza|cubata|mojito|chupito/, Beer],
  [/peluquer|barber/, Scissors],
  [/padel|tenis/, TennisBall],
  [/super|mercado|compra|aliment/, ShoppingCart],
  [/restaur|comida|cena|almuerzo|delivery|bar\b/, UtensilsCrossed],
  [/cafe|desayuno/, Coffee],
  [/transp|gasol|combust|coche|metro|bus|taxi|uber|cabify|parking|peaje/, Car],
  [/ocio|concierto|entreten|evento|teatro/, Ticket],
  [/musica|spotify/, Music],
  [/juego|videojuego|gaming/, Gamepad2],
  [/vivienda|alquiler|hipoteca|casa|hogar|comunidad/, House],
  [/luz|agua|gas\b|suministro|electric/, Zap],
  [/telefon|internet|movil|fibra/, Smartphone],
  [/suscrip|netflix|hbo|disney|amazon prime/, Repeat],
  [/salud|medic|farmac|dentist|hospital/, HeartPulse],
  [/gym|gimnasio|deporte|fitness/, Dumbbell],
  [/ropa|moda|calzado/, Shirt],
  [/viaje|vacacion|vuelo|hotel/, Plane],
  [/educa|curso|libro|formacion|universidad|colegio/, GraduationCap],
  [/regalo/, Gift],
  [/mascota|perro|gato|veterin/, PawPrint],
  [/bebe|hijo|niño|nino|guarderia/, Baby],
  [/seguro/, ShieldCheck],
  [/impuesto|hacienda|tasa|irpf/, Landmark],
  [/factura|recibo/, Receipt],
  [/nomina|salario|sueldo|trabajo|freelance/, Briefcase],
  [/inver|dividend|interes|bolsa|cripto/, TrendingUp],
  [/devol|reembolso|bizum/, Undo2],
  [/ahorro/, PiggyBank],
]

export function categoryIcon(name: string | null | undefined): LucideIcon {
  if (!name) return Tag
  const normalized = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  return categoryIconRules.find(([re]) => re.test(normalized))?.[1] ?? Tag
}

/** '#RRGGBB' + opacidad -> 'rgb(r g b / a)', para fondos tintados con el color de una categoria. */
export function tint(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${alpha})`
}

/** Texto legible sobre un relleno de color: casi negro sobre colores claros, blanco sobre oscuros. */
export function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return luminance > 0.25 ? '#111113' : '#ffffff'
}
