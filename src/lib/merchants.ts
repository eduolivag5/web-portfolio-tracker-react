import logoFiles from 'virtual:public-logos'
import { merchantLogos, type MerchantLogo } from './merchantLogos'

export type { MerchantLogo }

/** "COMPRA McDonald's Gran Vía" → " compra mcdonald s gran via " (con espacios en los extremos para buscar palabras). */
function normalize(text: string): string {
  return ` ${text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `
}

/**
 * Si la palabra aparece en el texto: como palabra completa, o al principio de una palabra si es larga ("netflixcom"
 * contiene netflix; "mangos" no es Mango).
 */
function contains(text: string, word: string): boolean {
  const w = normalize(word).trim()
  if (text.includes(` ${w} `)) return true
  return w.length >= 6 && !w.includes(' ') && text.includes(` ${w}`)
}

/** Imagenes de public/logos por nombre de archivo sin extension: "mercadona" -> "/logos/mercadona.png". */
const logoImages = new Map(logoFiles.map((file) => [file.replace(/\.[^.]+$/, '').toLowerCase(), `/logos/${file}`]))

/** "El Corte Inglés" -> "el-corte-ingles" (como se llaman los archivos de public/logos). */
function slug(text: string): string {
  return normalize(text).trim().replace(/ /g, '-')
}

/**
 * Imagen de public/logos para una descripcion: la que se llama como la marca reconocida o, si no, como alguna de sus
 * palabras o grupos de palabras ("Compra El Corte Inglés" -> el-corte-ingles.png). Gana el grupo mas largo.
 */
function findImage(text: string, brand: string | undefined): { src: string; name: string } | undefined {
  if (brand) {
    const src = logoImages.get(slug(brand))
    if (src) return { src, name: brand }
  }
  const words = text.trim().split(' ').filter(Boolean)
  for (let size = Math.min(3, words.length); size >= 1; size--) {
    for (let i = 0; i + size <= words.length; i++) {
      const key = words.slice(i, i + size).join('-')
      if (key.replace(/-/g, '').length < 3) continue
      const src = logoImages.get(key)
      if (src) return { src, name: words.slice(i, i + size).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') }
    }
  }
  return undefined
}

const cache = new Map<string, MerchantLogo | null>()

/**
 * Marca reconocida en una descripcion ("Netflix", "MCDONALDS GRAN VIA", "PAYPAL *SPOTIFY"...). Si coinciden varias,
 * gana la palabra mas larga: "YouTube Music" antes que "YouTube" y "Spotify" antes que "PayPal".
 */
export function merchantLogo(...texts: (string | null | undefined)[]): MerchantLogo | undefined {
  const key = texts.filter(Boolean).join(' | ')
  if (!key) return undefined
  if (!cache.has(key)) {
    const text = normalize(key)
    let best: { logo: MerchantLogo; length: number } | undefined
    for (const logo of merchantLogos) {
      for (const word of logo.words) {
        if ((!best || word.length > best.length) && contains(text, word)) best = { logo, length: word.length }
      }
    }
    // Si la marca tiene logo dibujado, ese; si no (solo iniciales, o ninguna marca), una imagen de public/logos si la hay
    const drawn = best && (best.logo.path || best.logo.parts)
    const image = drawn ? undefined : findImage(text, best?.logo.name)
    if (image) {
      const base: MerchantLogo = best?.logo ?? { name: image.name, words: [], bg: '#ffffff', text: image.name.charAt(0).toUpperCase() }
      cache.set(key, { ...base, image: image.src })
    } else {
      cache.set(key, best?.logo ?? null)
    }
  }
  return cache.get(key) ?? undefined
}

/** Blanco sobre fondos oscuros y casi negro sobre los claros (amarillos, blancos...). */
export function logoForeground(logo: MerchantLogo): string {
  if (logo.fg) return logo.fg
  const hex = logo.bg.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return luminance > 0.6 ? '#141414' : '#ffffff'
}
