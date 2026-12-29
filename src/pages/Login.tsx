import { ArrowLeft, LogIn, ScanFace } from 'lucide-react'
import { useState, type FocusEvent, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { authApi } from '../api/endpoints'
import type { LoginResponse, PasskeyRequestOptions } from '../api/types'
import { AppLogo } from '../components/AppLogo'
import { Button, ErrorMessage, Field } from '../components/ui'
import { getLogoutReason, IDLE_LIMIT_MINUTES, setSession } from '../lib/auth'
import { inputClass } from '../lib/styles'
import { getPasskeyAssertion, passkeysSupported } from '../lib/webauthn'

/**
 * Al enfocar un campo en movil, espera a que suba el teclado y lo desplaza a la zona visible
 * (en iOS el teclado no reduce la pagina, solo tapa su parte inferior).
 */
function keepVisibleAboveKeyboard(event: FocusEvent<HTMLInputElement>) {
  const input = event.currentTarget
  setTimeout(() => input.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300)
}

/** Segundo paso pendiente: reto que hay que firmar con la passkey. */
interface PasskeyStep {
  flowToken: string
  options: PasskeyRequestOptions
}

/**
 * Pantalla de inicio de sesion: se muestra mientras no haya un token valido.
 * 1. La clave (la web tiene un unico usuario). 2. Si hay passkeys registradas, Face ID (o Touch ID, Windows Hello...).
 */
export default function Login() {
  const [password, setPassword] = useState('')
  const [passkeyStep, setPasskeyStep] = useState<PasskeyStep | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [logoutReason] = useState(getLogoutReason)

  function finish(response: LoginResponse) {
    if (response.status === 'AUTHENTICATED') {
      setSession(response.token, response.expiresAt)
    } else {
      setPasskeyStep(response.passkey)
    }
  }

  async function handlePassword(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const response = await authApi.login(password)
      setPassword('')
      finish(response)
    } catch (err) {
      setError(err)
    } finally {
      setSubmitting(false)
    }
  }

  // Se lanza al pulsar el boton: Safari solo pide Face ID tras una accion del usuario
  async function handlePasskey() {
    if (!passkeyStep) return
    setSubmitting(true)
    setError(null)
    try {
      const credential = await getPasskeyAssertion(passkeyStep.options)
      finish(await authApi.loginWithPasskey(passkeyStep.flowToken, credential))
    } catch (err) {
      setError(err)
      // La API ya ha gastado el reto (o ha caducado): hay que volver a empezar desde la contrasena
      if (err instanceof ApiError) setPasskeyStep(null)
    } finally {
      setSubmitting(false)
    }
  }

  function backToPassword() {
    setPasskeyStep(null)
    setError(null)
  }

  return (
    // Movil: arriba, para que el teclado (que ocupa la mitad inferior) no tape el campo. PC: centrado
    <main className="flex min-h-dvh flex-col items-center px-5 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-10 sm:justify-center sm:py-10">
      <div className="w-full max-w-sm animate-page-in">
        <div className="mb-6 flex flex-col items-center gap-3 text-center sm:mb-8 sm:gap-4">
          <AppLogo className="size-12 drop-shadow-[0_4px_16px_rgba(76,116,255,0.45)] sm:size-14" />
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-white">Mis finanzas</h1>
            <p className="mt-1 text-sm text-slate-500">
              {passkeyStep ? 'Confirma que eres tú' : 'Inicia sesión para continuar'}
            </p>
          </div>
        </div>

        {passkeyStep ? (
          <div className="space-y-5 rounded-2xl bg-white/[0.03] p-6 text-center ring-1 ring-white/[0.07] backdrop-blur-xl">
            <ScanFace className="mx-auto size-12 text-primary-300" strokeWidth={1.5} />
            <p className="text-sm text-slate-300">
              Usa Face ID, Touch ID o el método de desbloqueo de tu dispositivo para terminar de iniciar sesión.
            </p>
            {!passkeysSupported() && (
              <p className="text-sm text-amber-300">Este navegador no admite passkeys. Prueba con Safari, Chrome o Edge actualizados.</p>
            )}

            <ErrorMessage error={error} />

            <Button icon={ScanFace} onClick={handlePasskey} disabled={submitting} className="w-full">
              {submitting ? 'Verificando…' : 'Usar llave de acceso'}
            </Button>
            <Button variant="ghost" icon={ArrowLeft} onClick={backToPassword} disabled={submitting} className="w-full">
              Volver
            </Button>
          </div>
        ) : (
          <form
            onSubmit={handlePassword}
            className="space-y-5 rounded-2xl bg-white/[0.03] p-6 ring-1 ring-white/[0.07] backdrop-blur-xl"
          >
            {/* Sin usuario: este campo oculto solo sirve para que el llavero (iCloud, gestores) guarde y rellene la clave */}
            {logoutReason && !error && (
              <p className="rounded-xl bg-white/[0.04] px-3.5 py-2.5 text-sm text-slate-300 ring-1 ring-white/[0.06]">
                {logoutReason === 'idle'
                  ? `Se cerró la sesión tras ${IDLE_LIMIT_MINUTES} minutos sin uso.`
                  : 'La sesión ha caducado. Vuelve a iniciar sesión.'}
              </p>
            )}
            <input type="text" name="username" autoComplete="username" value="Mis finanzas" readOnly tabIndex={-1} aria-hidden="true" className="sr-only" />
            <Field label="Clave">
              <input
                className={inputClass}
                type="password"
                name="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                enterKeyHint="go"
                onFocus={keepVisibleAboveKeyboard}
                required
                autoFocus
              />
            </Field>

            <ErrorMessage error={error} />

            <Button type="submit" icon={LogIn} disabled={submitting} className="w-full">
              {submitting ? 'Entrando…' : 'Entrar'}
            </Button>
          </form>
        )}
      </div>
    </main>
  )
}
