import type { Category } from '../api/types'

/** Minusculas, sin tildes ni signos: "Peluquería" -> "peluqueria". */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/**
 * Palabras que delatan la categoria, por nombre de categoria (normalizado). Valen en singular o plural
 * ("vuelo" vale para "Vuelos") y, las de 5 letras o mas, tambien como principio de palabra ("restaura" -> "restaurante").
 * Pueden ser de varias palabras ("corte de pelo").
 */
const keywords: Record<string, string[]> = {
  // Gastos
  viajes: [
    'vuelo', 'avion', 'tren', 'renfe', 'ave', 'ouigo', 'iryo', 'alsa', 'autobus', 'hotel', 'hostal', 'airbnb', 'booking',
    'alojamiento', 'ryanair', 'vueling', 'iberia', 'easyjet', 'volotea', 'binter', 'aeropuerto', 'ferry', 'crucero',
    'viaje', 'vacaciones', 'maleta', 'escapada', 'apartamento', 'rent a car', 'alquiler de coche',
  ],
  restaurantes: [
    'comida', 'cena', 'almuerzo', 'desayuno', 'merienda', 'brunch', 'restaurante', 'restaurant', 'menu', 'tapa', 'tapeo',
    'pizza', 'pizzeria', 'burger', 'hamburguesa', 'sushi', 'ramen', 'kebab', 'shawarma', 'taco', 'telepizza', 'dominos',
    'mcdonald', 'mcdonalds', 'burger king', 'kfc', 'vips', 'foster', 'goiko', 'tgb', 'five guys', 'starbucks', 'cafe',
    'cafeteria', 'churros', 'glovo', 'just eat', 'uber eats', 'deliveroo', 'chino', 'japones', 'italiano', 'mexicano',
    'asador', 'marisqueria', 'bocadillo', 'helado', 'heladeria',
  ],
  copas: [
    'copa', 'cerveza', 'birra', 'cana', 'tercio', 'cubata', 'mojito', 'chupito', 'gin', 'gintonic', 'ron', 'vodka', 'whisky',
    'vino', 'vermut', 'tinto de verano', 'sangria', 'cocktail', 'coctel', 'discoteca', 'disco', 'pub', 'botellon',
    'fiesta', 'afterwork',
  ],
  supermercado: [
    'supermercado', 'super', 'mercadona', 'carrefour', 'lidl', 'aldi', 'alcampo', 'eroski', 'hipercor', 'consum',
    'bonarea', 'ahorramas', 'caprabo', 'froiz', 'gadis', 'condis', 'bm', 'spar', 'coviran', 'fruteria',
    'carniceria', 'panaderia', 'pescaderia', 'mercado',
  ],
  ropa: [
    'ropa', 'zara', 'primark', 'pull and bear', 'bershka', 'stradivarius', 'mango', 'lefties', 'uniqlo', 'shein',
    'zalando', 'vinted', 'massimo dutti', 'springfield', 'cortefiel', 'nike', 'adidas', 'zapatillas', 'zapatos',
    'botas', 'camiseta', 'camisa', 'pantalon', 'vaqueros', 'vestido', 'chaqueta', 'abrigo', 'jersey', 'sudadera',
    'calcetines', 'sneakers', 'foot locker',
  ],
  salud: [
    'farmacia', 'medico', 'medica', 'dentista', 'clinica', 'hospital', 'urgencias', 'fisio', 'fisioterapia',
    'fisioterapeuta', 'osteopata', 'optica', 'gafas', 'lentillas', 'analisis', 'psicologo', 'psicologa', 'medicamento',
    'medicina', 'ibuprofeno', 'paracetamol', 'sanitas', 'adeslas', 'asisa', 'dkv', 'gimnasio', 'gym', 'crossfit',
    'basic fit', 'yoga', 'pilates',
  ],
  peluqueria: ['peluqueria', 'pelu', 'barberia', 'barbero', 'corte de pelo', 'corte pelo', 'tinte', 'mechas'],
  suministros: [
    'luz', 'agua', 'gas', 'electricidad', 'internet', 'fibra', 'movil', 'telefono', 'iberdrola', 'endesa', 'naturgy',
    'holaluz', 'totalenergies', 'octopus', 'canal de isabel', 'digi', 'movistar', 'vodafone', 'orange', 'yoigo',
    'pepephone', 'lowi', 'simyo', 'masmovil', 'jazztel', 'o2', 'butano',
  ],
  suscripciones: [
    'suscripcion', 'netflix', 'spotify', 'hbo', 'disney', 'prime video', 'amazon prime', 'youtube premium', 'icloud',
    'apple music', 'apple tv', 'apple one', 'chatgpt', 'openai', 'claude', 'dazn', 'filmin', 'skyshowtime', 'crunchyroll',
    'patreon', 'google one', 'xbox', 'game pass', 'playstation plus', 'ps plus', 'nintendo online', 'audible', 'kindle unlimited',
    'twitch', 'tidal', 'deezer',
  ],
  vivienda: [
    'alquiler', 'hipoteca', 'comunidad', 'ibi', 'ikea', 'leroy merlin', 'leroy', 'bricomart', 'bricodepot', 'muebles',
    'mueble', 'reforma', 'fontanero', 'electricista', 'cerrajero', 'pintor', 'limpieza', 'seguro hogar', 'seguro de hogar',
    'electrodomestico', 'colchon',
  ],
  regalos: ['regalo', 'cumpleanos', 'cumple', 'boda', 'bautizo', 'comunion', 'detalle', 'amigo invisible', 'flores', 'floristeria', 'donacion'],
  cine: ['cine', 'pelicula', 'peli', 'cinesa', 'yelmo', 'kinepolis', 'ocine', 'cines', 'palomitas', 'imax'],
  padel: ['padel', 'pista', 'playtomic', 'raqueta', 'pala', 'bolas', 'clase de padel', 'torneo', 'tenis'],

  // Ingresos
  nomina: ['nomina', 'sueldo', 'salario', 'paga', 'paga extra'],
  'trabajos extra': ['freelance', 'factura', 'proyecto', 'trabajo', 'encargo', 'clases particulares', 'clase particular'],
  'intereses y dividendos': ['interes', 'intereses', 'dividendo', 'cupon', 'rendimiento', 'remuneracion'],
  ventas: ['venta', 'vendido', 'wallapop', 'vinted', 'milanuncios', 'segunda mano'],
  'regalos recibidos': ['regalo', 'cumpleanos', 'cumple', 'aguinaldo', 'reyes'],
}

/** Palabras muy genericas: solo deciden si no hay ninguna mas concreta ("Compra zapatillas" es Ropa, no Supermercado). */
const weakKeywords: Record<string, string[]> = {
  supermercado: ['compra'],
}

function wordMatches(token: string, kw: string): boolean {
  return token === kw || token === `${kw}s` || token === `${kw}es` || (kw.length >= 5 && token.startsWith(kw))
}

/** Posicion de la primera aparicion de la palabra clave en las palabras de la descripcion, o -1. */
function findKeyword(tokens: string[], keyword: string): number {
  const words = keyword.split(' ')
  for (let i = 0; i + words.length <= tokens.length; i++) {
    if (words.every((w, j) => wordMatches(tokens[i + j], w))) return i
  }
  return -1
}

function bestMatch(tokens: string[], dictionary: Record<string, string[]>, categories: Category[]): Category | null {
  let best: { category: Category; position: number; length: number } | null = null
  for (const category of categories) {
    for (const kw of dictionary[normalizeText(category.name)] ?? []) {
      const position = findKeyword(tokens, kw)
      if (position < 0) continue
      // Gana la que aparece antes en la descripcion; a igualdad, la palabra clave mas larga (mas concreta)
      if (!best || position < best.position || (position === best.position && kw.length > best.length)) {
        best = { category, position, length: kw.length }
      }
    }
  }
  return best?.category ?? null
}

/**
 * Categoria que sugiere una descripcion ("Vuelos a Roma" -> Viajes, "Cena" -> Restaurantes), entre las dadas
 * (las del tipo del movimiento). Se busca por el nombre de la categoria: si no existe una con ese nombre, no sugiere nada.
 */
export function guessCategoryFromText(description: string, categories: Category[]): Category | null {
  const tokens = normalizeText(description)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  if (tokens.length === 0) return null
  return bestMatch(tokens, keywords, categories) ?? bestMatch(tokens, weakKeywords, categories)
}
