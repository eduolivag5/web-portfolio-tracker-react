// Tipos, constantes y utilidades de las inversiones (acciones, ETF y fondos) compartidas por sus paginas.
import type { CryptoEvolution, InvestmentAsset, InvestmentAssetType, InvestmentHolding, InvestmentPriceRefresh, InvestmentTransaction } from '../api/types'
import { convertPrice } from './crypto'

export const investmentTypeLabels: Record<InvestmentAssetType, string> = {
  STOCK: 'Acción',
  ETF: 'ETF',
  MUTUAL_FUND: 'Fondo',
  BOND: 'Bono',
  OTHER: 'Otro',
}

/** Nombre de cada tipo en plural (reparto de la cartera). */
export const investmentTypePlural: Record<InvestmentAssetType | 'CRYPTO', string> = {
  CRYPTO: 'Criptomonedas',
  STOCK: 'Acciones',
  ETF: 'ETF',
  MUTUAL_FUND: 'Fondos',
  BOND: 'Bonos',
  OTHER: 'Otros',
}

/** Color de cada tipo en el reparto. */
export const investmentTypeColor: Record<InvestmentAssetType | 'CRYPTO', string> = {
  CRYPTO: '#f5a400',
  STOCK: '#3d7bff',
  ETF: '#00c29a',
  MUTUAL_FUND: '#a48bff',
  BOND: '#ff4f9a',
  OTHER: '#94a3b8',
}

/** Beneficio total de una posicion: el de la API o, sin precio, lo realizado mas los dividendos. */
export function investmentPl(h: InvestmentHolding): number {
  return h.totalProfitLoss ?? h.realizedProfitLoss + h.netDividends
}

/** Datos de la pagina de inversiones (acciones, ETF y fondos). */
export interface InvestmentsData {
  holdings: InvestmentHolding[]
  assets: InvestmentAsset[]
  transactions: InvestmentTransaction[]
  refresh: InvestmentPriceRefresh | null
  priceError: unknown
}

export type InvestmentEvolution = CryptoEvolution

/**
 * Precio actual en la divisa de la pagina. Con titulos, sale de su valor ya convertido; sin ellos, con el ultimo tipo
 * de cambio (solo EUR/USD). Si no se puede convertir, se deja en su moneda.
 */
export function investmentPriceIn(h: InvestmentHolding, currency: string, usdRate: number | null): { value: number | null; currency: string } {
  if (h.currentPrice == null || h.priceCurrency === currency) return { value: h.currentPrice, currency: h.priceCurrency }
  if (h.quantity > 0 && h.currentValue != null && h.currency === currency) return { value: h.currentValue / h.quantity, currency }
  const converted = convertPrice(h.currentPrice, h.priceCurrency, currency, usdRate)
  return converted == null ? { value: h.currentPrice, currency: h.priceCurrency } : { value: converted, currency }
}

/** Precio medio en la divisa de la pagina: lo que costo lo que queda entre los titulos (cada compra al cambio de su dia). */
export function investmentAverageIn(h: InvestmentHolding, currency: string, usdRate: number | null): { value: number | null; currency: string } {
  if (h.averageCost == null || h.priceCurrency === currency) return { value: h.averageCost, currency: h.priceCurrency }
  if (h.quantity > 0 && h.currency === currency) return { value: h.costBasis / h.quantity, currency }
  const converted = convertPrice(h.averageCost, h.priceCurrency, currency, usdRate)
  return converted == null ? { value: h.averageCost, currency: h.priceCurrency } : { value: converted, currency }
}

/**
 * Objetivo de venta de una accion o fondo: cuanto tiene que multiplicarse su precio (en su moneda de cotizacion) y el
 * objetivo en la divisa de \`shown\` (el precio tal como se muestra). null sin objetivo o sin poder convertir.
 */
export function investmentTarget(
  asset: InvestmentAsset | undefined,
  h: InvestmentHolding,
  shown: { value: number | null; currency: string },
  usdRate: number | null,
): { target: number; targetCurrency: string; multiplier: number } | null {
  if (!asset || asset.targetPrice == null || h.currentPrice == null || h.currentPrice <= 0) return null
  const inPriceCurrency = convertPrice(asset.targetPrice, asset.targetPriceCurrency ?? h.priceCurrency, h.priceCurrency, usdRate)
  if (inPriceCurrency == null) return null
  const multiplier = inPriceCurrency / h.currentPrice
  // El objetivo, en la divisa en la que se muestra el precio (si no se puede, en la del objetivo)
  if (shown.value != null && shown.value > 0) return { target: shown.value * multiplier, targetCurrency: shown.currency, multiplier }
  return { target: asset.targetPrice, targetCurrency: asset.targetPriceCurrency ?? h.priceCurrency, multiplier }
}

/** Panel abierto: eligiendo el valor (picking) o rellenando una operacion (nueva o editando). */
export interface InvestmentOperationState {
  picking: boolean
  operating: { asset: InvestmentAsset; transaction?: InvestmentTransaction } | null
}

export const closedInvestmentOperation: InvestmentOperationState = { picking: false, operating: null }
