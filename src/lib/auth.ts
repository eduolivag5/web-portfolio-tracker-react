// Sesion del usuario: el JWT que devuelve POST /api/auth/login y cuando caduca.
// Se guarda en sessionStorage: sobrevive a recargar la pagina, pero se borra al cerrar la pestaña.
// Ademas se cierra sola tras un rato sin usar la app (movil o PC olvidados desbloqueados).
import { useSyncExternalStore } from 'react'

export interface Session {
  token: string
  /** Momento de caducidad (ms desde 1970). */
  expiresAt: number
}

/** Por que se cerro la sesion sin pulsar "Cerrar sesión" (se muestra en la pantalla de login). */
export type LogoutReason = 'idle' | 'expired'

/** Tiempo sin tocar la app tras el que se cierra la sesion. */
export const IDLE_LIMIT_MINUTES = 15
const IDLE_LIMIT_MS = IDLE_LIMIT_MINUTES * 60 * 1000
/** Como mucho se anota la actividad cada pocos segundos (cada toque o tecla no reescribe el almacenamiento). */
const ACTIVITY_THROTTLE_MS = 5000

const STORAGE_KEY = 'portfolio.session'
const ACTIVITY_KEY = 'portfolio.lastActivity'
const LOGOUT_REASON_KEY = 'portfolio.logoutReason'

let lastActivity = Number(sessionStorage.getItem(ACTIVITY_KEY)) || 0
let session: Session | null = readStored()
let expiryTimer: ReturnType<typeof setTimeout> | undefined
let idleTimer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function readStored(): Session | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Session
    if (parsed.expiresAt <= Date.now()) return null
    // Pestaña recuperada (o recargada) despues de mucho rato sin uso
    if (lastActivity && Date.now() - lastActivity >= IDLE_LIMIT_MS) {
      sessionStorage.setItem(LOGOUT_REASON_KEY, 'idle')
      return null
    }
    return parsed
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
  expiryTimer = setTimeout(() => endSession('expired'), Math.max(0, delay))
}

function idleExpired(): boolean {
  return session !== null && Date.now() - lastActivity >= IDLE_LIMIT_MS
}

/** Cierra la sesion cuando se cumple el tiempo sin actividad. */
function scheduleIdle() {
  clearTimeout(idleTimer)
  if (!session) return
  idleTimer = setTimeout(
    () => (idleExpired() ? endSession('idle') : scheduleIdle()),
    Math.max(0, lastActivity + IDLE_LIMIT_MS - Date.now()),
  )
}

function recordActivity(now = Date.now()) {
  lastActivity = now
  sessionStorage.setItem(ACTIVITY_KEY, String(now))
  scheduleIdle()
}

/** Un toque, clic o tecla: reinicia la cuenta atras. Las peticiones a la API no cuentan como actividad. */
function onUserActivity() {
  if (!session) return
  // En el movil los temporizadores se congelan con la app en segundo plano: se comprueba al volver
  if (idleExpired()) {
    endSession('idle')
    return
  }
  const now = Date.now()
  if (now - lastActivity >= ACTIVITY_THROTTLE_MS) recordActivity(now)
}

function onVisibilityChange() {
  if (document.visibilityState === 'visible' && idleExpired()) endSession('idle')
}

for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const) {
  window.addEventListener(type, onUserActivity, { capture: true, passive: true })
}
document.addEventListener('visibilitychange', onVisibilityChange)

// Sesion de antes de que existiera el control de inactividad: empieza a contar desde ahora
if (session && !lastActivity) recordActivity()
scheduleExpiry()
scheduleIdle()

export function setSession(token: string, expiresAt: string) {
  session = { token, expiresAt: new Date(expiresAt).getTime() }
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  sessionStorage.removeItem(LOGOUT_REASON_KEY)
  recordActivity()
  scheduleExpiry()
  emit()
}

function endSession(reason?: LogoutReason) {
  if (!session) return
  session = null
  sessionStorage.removeItem(STORAGE_KEY)
  sessionStorage.removeItem(ACTIVITY_KEY)
  if (reason) sessionStorage.setItem(LOGOUT_REASON_KEY, reason)
  clearTimeout(expiryTimer)
  clearTimeout(idleTimer)
  emit()
}

/** Cierra la sesion (boton "Cerrar sesión", o la API rechaza el token). */
export function clearSession() {
  endSession()
}

/** Motivo del ultimo cierre automatico de sesion, para avisar en el login (se borra al volver a entrar). */
export function getLogoutReason(): LogoutReason | null {
  const reason = sessionStorage.getItem(LOGOUT_REASON_KEY)
  return reason === 'idle' || reason === 'expired' ? reason : null
}

/** Token vigente, o null si no hay sesion o ha caducado. */
export function getToken(): string | null {
  if (session && session.expiresAt <= Date.now()) endSession('expired')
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
