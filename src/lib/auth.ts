// Sesion del usuario: el JWT que devuelve POST /api/auth/login y cuando caduca.
// Se guarda en sessionStorage: sobrevive a recargar la pagina, pero se borra al cerrar la pestaña.
import { useSyncExternalStore } from 'react'

export interface Session {
  token: string
  /** Momento de caducidad (ms desde 1970). */
  expiresAt: number
}

const STORAGE_KEY = 'portfolio.session'

let session: Session | null = readStored()
let expiryTimer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function readStored(): Session | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Session
    return parsed.expiresAt > Date.now() ? parsed : null
  } catch {
    return null
  }
}

function emit() {
  for (const listener of listeners) listener()
}

/** Cierra la sesion sola cuando caduca el token, sin esperar a que la API devuelva 401. */
function scheduleExpiry() {
  clearTimeout(expiryTimer)
  if (!session) return
  // setTimeout no admite mas de ~24,8 dias; los tokens duran horas
  const delay = Math.min(session.expiresAt - Date.now(), 2 ** 31 - 1)
  expiryTimer = setTimeout(clearSession, Math.max(0, delay))
}
scheduleExpiry()

export function setSession(token: string, expiresAt: string) {
  session = { token, expiresAt: new Date(expiresAt).getTime() }
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  scheduleExpiry()
  emit()
}

export function clearSession() {
  if (!session) return
  session = null
  sessionStorage.removeItem(STORAGE_KEY)
  clearTimeout(expiryTimer)
  emit()
}

/** Token vigente, o null si no hay sesion o ha caducado. */
export function getToken(): string | null {
  if (session && session.expiresAt <= Date.now()) clearSession()
  return session?.token ?? null
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** true mientras haya una sesion iniciada. */
export function useIsAuthenticated(): boolean {
  return useSyncExternalStore(subscribe, () => session !== null)
}
