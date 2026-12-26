// Variables de entorno de la app (definidas en .env; ver .env.example).

const trimSlash = (url: string) => url.replace(/\/+$/, '')

export const env = {
  /** URL base de la API. Vacia = rutas relativas, servidas por el proxy de Vite en desarrollo. */
  apiBaseUrl: trimSlash(import.meta.env.VITE_API_BASE_URL ?? ''),
  /** CDN de logos de CoinMarketCap. */
  cmcLogoBaseUrl: trimSlash(import.meta.env.VITE_CMC_LOGO_BASE_URL || 'https://s2.coinmarketcap.com/static/img/coins/64x64'),
}
