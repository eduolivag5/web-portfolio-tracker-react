import { ArrowLeft, LogIn, ScanFace } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { authApi } from '../api/endpoints'
import type { LoginResponse, PasskeyRequestOptions } from '../api/types'
import { AppLogo } from '../components/AppLogo'
import { Button, ErrorMessage, Field } from '../components/ui'
import { setSession } from '../lib/auth'
import { inputClass } from '../lib/styles'
import { getPasskeyAssertion, passkeysSupported } from '../lib/webauthn'

/** Segundo paso pendiente: reto que hay que firmar con la passkey. */
interface PasskeyStep {
  flowToken: string
  options: PasskeyRequestOptions
}

/**
 * Pantalla de inicio de sesion: se muestra mientras no haya un token valido.
 * 1. Usuario y contrasena. 2. Si hay passkeys registradas, Face ID (o Touch ID, Windows Hello...).
 */
export default function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [passkeyStep, setPasskeyStep] = useState<PasskeyStep | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<unknown>(null)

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
      const response = await authApi.login(username.trim(), password)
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
    <main className="grid min-h-screen place-items-center px-5 py-10">
      <div className="w-full max-w-sm animate-page-in">
        <div className="mb-8 flex flex-col items-center gap-4 text-center">
          <AppLogo className="size-14 drop-shadow-[0_4px_16px_rgba(76,116,255,0.45)]" />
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
              {submitting ? 'Verificando…' : 'Verificar con Face ID'}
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
            <Field label="Usuario">
              <input
                className={inputClass}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                autoFocus
              />
            </Field>
            <Field label="Contraseña">
              <input
                className={inputClass}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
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
