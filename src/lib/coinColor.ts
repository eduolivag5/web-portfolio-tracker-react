import { hslToHex, rgbToHsl } from './color'
import { env } from './env'

/** Logo de CoinMarketCap segun su id (patron fijo de su CDN). Null si el id no es de CoinMarketCap. */
export function cmcLogoUrl(cmcId: string | null | undefined): string | null {
  return cmcId && /^\d+$/.test(cmcId) ? `${env.cmcLogoBaseUrl}/${cmcId}.png` : null
}

/** Monedas con logo en gris o en blanco y negro pero con un color de marca conocido (por id de CoinMarketCap). */
const BRAND_COLORS: Record<string, string> = {
  1027: '#627eea', // Ethereum
}

const STORAGE_PREFIX = 'coin-color:'
const SIZE = 32 // el logo se reduce a 32x32 px: suficiente para el color y muy rapido
const BUCKETS = 24 // tonos de 15 grados

/** Color guardado de un logo ya analizado ('' si el logo no tiene un color claro). */
export function storedLogoColor(cmcId: string): string | null | undefined {
  if (BRAND_COLORS[cmcId]) return BRAND_COLORS[cmcId]
  try {
    const value = localStorage.getItem(STORAGE_PREFIX + cmcId)
    return value == null ? undefined : value || null
  } catch {
    return undefined
  }
}

/**
 * Color principal del logo de una moneda (naranja en Bitcoin, azul en Ethereum...): el tono mas repetido entre los
 * pixeles con color, ignorando el blanco, el negro y los grises. Null si el logo es en blanco y negro.
 * Se guarda en localStorage para no analizarlo de nuevo.
 */
export async function logoColor(cmcId: string): Promise<string | null> {
  if (BRAND_COLORS[cmcId]) return BRAND_COLORS[cmcId]
  const url = cmcLogoUrl(cmcId)
  if (!url) return null
  const image = new Image()
  image.crossOrigin = 'anonymous' // el CDN permite CORS: sin esto el canvas no deja leer los pixeles
  image.src = url
  await image.decode()

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(image, 0, 0, SIZE, SIZE)
  const { data } = ctx.getImageData(0, 0, SIZE, SIZE)

  const buckets = Array.from({ length: BUCKETS }, () => ({ weight: 0, r: 0, g: 0, b: 0 }))
  let opaque = 0
  let colored = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue
    opaque++
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
    const [h, s, l] = rgbToHsl(r, g, b)
    if (s < 0.3 || l < 0.15 || l > 0.9) continue
    colored++
    const bucket = buckets[Math.floor(h * BUCKETS) % BUCKETS]
    bucket.weight += s // los pixeles mas saturados pesan mas
    bucket.r += r * s
    bucket.g += g * s
    bucket.b += b * s
  }

  let color: string | null = null
  // Si casi no hay pixeles con color, el logo es en blanco y negro (o gris): mejor el color de respaldo
  if (opaque > 0 && colored / opaque >= 0.06) {
    const best = buckets.reduce((a, b) => (b.weight > a.weight ? b : a))
    const [h, s, l] = rgbToHsl(best.r / best.weight, best.g / best.weight, best.b / best.weight)
    // Que se vea sobre el fondo oscuro: ni muy oscuro ni casi blanco
    color = hslToHex(h, Math.max(s, 0.45), Math.min(Math.max(l, 0.5), 0.72))
  }
  try {
    localStorage.setItem(STORAGE_PREFIX + cmcId, color ?? '')
  } catch {
    // Sin localStorage: se volvera a calcular en la proxima visita
  }
  return color
}
