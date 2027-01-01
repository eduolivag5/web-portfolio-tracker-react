// Cliente HTTP minimo para la API. Las rutas (/api/...) se prefijan con VITE_API_BASE_URL;
// si esta vacia son relativas y, en desarrollo, el proxy de Vite las reenvia a API_PROXY_TARGET.
import { clearSession, getToken } from '../lib/auth'
import { env } from '../lib/env'

/** Error devuelto por la API (ProblemDetail de Spring). */
export class ApiError extends Error {
  status: number
  /** Errores de validacion por campo, si los hay. */
  fieldErrors: Record<string, string>
  /** Codigo propio de la API para distinguir errores (p. ej. UNTRUSTED_DEVICE). */
  code?: string

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
    this.code = code
  }
}

type Query = Record<string, string | number | boolean | undefined | null>

function buildUrl(path: string, query?: Query): string {
  const url = env.apiBaseUrl + path
  if (!query) return url
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  }
  const qs = params.toString()
  return qs ? `${url}?${qs}` : url
}

/** Ruta del login (y de su segundo paso, /passkey): no llevan token, y su 401 significa credenciales incorrectas. */
export const LOGIN_PATH = '/api/auth/login'

type RequestHeaders = Record<string, string>

async function request<T>(method: string, path: string, options: { query?: Query; body?: unknown; headers?: RequestHeaders } = {}): Promise<T> {
  const isLogin = path.startsWith(LOGIN_PATH)
  const headers: RequestHeaders = { ...options.headers }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  const token = getToken()
  if (token && !isLogin) headers.Authorization = `Bearer ${token}`

  let response: Response
  try {
    response = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    // Sin respuesta no se sabe si el servidor llego a recibirlo: al guardar o borrar no se dice "no se ha guardado"
    throw new ApiError(
      0,
      method === 'GET'
        ? 'No se ha podido conectar con el servidor. Comprueba la conexión e inténtalo de nuevo.'
        : 'No se ha podido conectar con el servidor y no sabemos si ha llegado a guardarse. Revisa la lista antes de repetirlo.',
    )
  }

  // Token caducado o no valido: se cierra la sesion y la app vuelve a la pantalla de login
  if (response.status === 401 && !isLogin) {
    clearSession()
    throw new ApiError(401, 'La sesión ha caducado. Vuelve a iniciar sesión.')
  }

  if (!response.ok) {
    let message = `Error ${response.status}`
    let fieldErrors: Record<string, string> = {}
    let code: string | undefined
    try {
      const problem = await response.json()
      message = problem.detail ?? problem.error ?? message
      fieldErrors = problem.errors ?? {}
      code = typeof problem.code === 'string' ? problem.code : undefined
    } catch {
      // respuesta sin cuerpo JSON
    }
    throw new ApiError(response.status, message, fieldErrors, code)
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>('GET', path, { query }),
  post: <T>(path: string, body?: unknown, headers?: RequestHeaders) => request<T>('POST', path, { body, headers }),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, { body }),
  delete: (path: string, headers?: RequestHeaders) => request<void>('DELETE', path, { headers }),
}
