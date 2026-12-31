// Tipos, constantes y utilidades compartidas por las paginas de cripto (resumen y operaciones).
import { ArrowDownToLine, ArrowUpFromLine, Gift, LogIn, LogOut, Sprout, type LucideIcon } from 'lucide-react'
import type { CryptoAsset, CryptoHolding, CryptoPriceRefresh, CryptoTransaction, CryptoTransactionType, ExchangeRate } from '../api/types'

/** Icono de cada tipo de operacion. */
export const typeIcon: Record<CryptoTransactionType, LucideIcon> = {
  BUY: ArrowDownToLine,
  SELL: ArrowUpFromLine,
  TRANSFER_IN: LogIn,
  TRANSFER_OUT: LogOut,
  STAKING_REWARD: Sprout,
  AIRDROP: Gift,
}

/** Tipos que suman cantidad. */
export const inflows: CryptoTransactionType[] = ['BUY', 'TRANSFER_IN', 'STAKING_REWARD', 'AIRDROP']
/** Tipos que restan cantidad. */
export const outflows: CryptoTransactionType[] = ['SELL', 'TRANSFER_OUT']
/** Tipos con precio obligatorio. */
export const priced: CryptoTransactionType[] = ['BUY', 'SELL']
/** Tipos que se pueden elegir al registrar una operacion (el resto solo se muestran si ya existen). */
export const selectableTypes: CryptoTransactionType[] = ['BUY', 'SELL']

export function parseDecimal(value: string): number {
  return Number(value.trim().replace(/\s/g, '').replace(',', '.'))
}

export function toInput(value: number | null | undefined): string {
  return value == null ? '' : String(value).replace('.', ',')
}

/** Color de beneficios y perdidas (con signo en el texto, no solo color). */
export function plClass(value: number | null | undefined): string {
  if (value == null || Math.abs(value) < 0.005) return 'text-slate-400'
  return value > 0 ? 'text-gain' : 'text-loss'
}

/** Divisas en las que se pueden registrar las operaciones y ver los importes. */
export type Fiat = 'EUR' | 'USD'
export const fiatOptions: { value: Fiat; label: string }[] = [
  { value: 'EUR', label: 'EUR €' },
  { value: 'USD', label: 'USD $' },
]

/** Divisa guardada en el navegador (la ultima elegida). */
export function readFiat(key: string): Fiat {
  return localStorage.getItem(key) === 'USD' ? 'USD' : 'EUR'
}

export function currencySymbol(currency: string): string {
  return currency === 'EUR' ? '€' : currency === 'USD' ? '$' : currency
}

/**
 * Pasa un precio entre EUR y USD con el ultimo tipo de cambio (1 USD = `usdRate` EUR).
 * `null` si hace falta el tipo y no se conoce.
 */
export function convertPrice(price: number, from: string, to: string, usdRate: number | null): number | null {
  if (from === to) return price
  if (usdRate == null) return null
  if (from === 'USD' && to === 'EUR') return price * usdRate
  if (from === 'EUR' && to === 'USD') return price / usdRate
  return null
}

/** Precio para un campo del formulario: 6 cifras significativas, sin ceros sobrantes. */
export function priceInput(price: number | null): string {
  return price == null ? '' : toInput(Number(price.toPrecision(6)))
}

/** Beneficio total de una posicion: el de la API o, sin precio, solo lo realizado. */
export function totalPl(h: CryptoHolding): number {
  return h.totalProfitLoss ?? h.realizedProfitLoss
}

/**
 * Precio objetivo de venta pasado a la moneda de `price` (el precio actual tal como se muestra) y cuanto tiene que
 * multiplicarse el precio actual para llegar a el. null sin objetivo, sin precio o sin tipo de cambio.
 */
export function targetProgress(
  asset: Pick<CryptoAsset, 'targetPrice' | 'targetPriceCurrency'> | undefined,
  price: { value: number | null; currency: string },
  usdRate: number | null,
): { target: number; multiplier: number } | null {
  if (!asset || asset.targetPrice == null || price.value == null || price.value <= 0) return null
  const target = convertPrice(asset.targetPrice, asset.targetPriceCurrency ?? price.currency, price.currency, usdRate)
  return target == null ? null : { target, multiplier: target / price.value }
}

export function operationsLabel(n: number): string {
  return `${n} ${n === 1 ? 'operación' : 'operaciones'}`
}

/** Moneda sobre la que se registra una operacion: una que ya tienes o una nueva de CoinMarketCap. */
export interface CoinTarget {
  assetId?: number
  symbol: string
  name: string
  cmcId: string | null
  currentPrice: number | null
  priceCurrency: string
}

export function targetFromAsset(asset: CryptoAsset): CoinTarget {
  return { assetId: asset.id, symbol: asset.symbol, name: asset.name, cmcId: asset.externalId, currentPrice: asset.currentPrice, priceCurrency: asset.priceCurrency }
}

export interface PageData {
  holdings: CryptoHolding[]
  assets: CryptoAsset[]
  transactions: CryptoTransaction[]
  refresh: CryptoPriceRefresh | null
  priceError: unknown
  usdRate: ExchangeRate | null
}

/** Panel abierto: eligiendo moneda (picking) o rellenando una operacion (nueva o editando). */
export interface OperationState {
  picking: boolean
  operating: { target: CoinTarget; transaction?: CryptoTransaction } | null
}

export const closedOperation: OperationState = { picking: false, operating: null }
