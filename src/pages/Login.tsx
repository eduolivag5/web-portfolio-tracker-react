import { ArrowLeft, KeyRound, LogIn, ScanFace } from 'lucide-react'
import { useEffect, useRef, useState, type FocusEvent, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { authApi } from '../api/endpoints'
import type { LoginResponse, PasskeyRequestOptions } from '../api/types'
import { AppLogo } from '../components/AppLogo'
import { Button, ErrorMessage, Field } from '../components/ui'
import { getLogoutReason, IDLE_LIMIT_MINUTES, setSession } from '../lib/auth'
import { inputClass } from '../lib/styles'
import {
  createDeviceKey,
  forgetTrustedDevice,
  loadTrustedDevice,
  saveTrustedDevice,
  signChallenge,
  trustedDevicesSupported,
  type TrustedDevice,
} from '../lib/trustedDevice'
import { getPasskeyAssertion, guessDeviceName, passkeysSupported } from '../lib/webauthn'

/**
 * Al enfocar un campo en movil, espera a que suba el teclado y lo desplaza a la zona visible
 * (en iOS el teclado no reduce la pagina, solo tapa su parte inferior).
 */
function keepVisibleAboveKeyboard(event: FocusEvent<HTMLInputElement>) {
  const input = event.currentTarget
  setTimeout(() => input.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300)
}

/** Reto pendiente que hay que firmar con la passkey. */
interface PasskeyStep {
  flowToken: string
  options: PasskeyRequestOptions
}

/** Reto pedido por adelantado para el dispositivo de confianza (vale 5 minutos en la API). */
interface DeviceChallenge extends PasskeyStep {
  fetchedAt: number
}

/** Margen para no usar un reto a punto de caducar. */
const CHALLENGE_MAX_AGE_MS = 4 * 60 * 1000

type Mode = 'loading' | 'device' | 'password' | 'passkey'

function isUntrustedDevice(err: unknown): boolean {
  return err instanceof ApiError && err.code === 'UNTRUSTED_DEVICE'
}

/**
 * Pantalla de inicio de sesion: se muestra mientras no haya un token valido.
 * - Normal: 1. la clave (la web tiene un unico usuario); 2. si hay passkeys registradas, Face ID (o Touch ID, Windows Hello...).
 *   Al terminar se puede recordar el navegador.
 * - En un navegador recordado: solo Face ID. Lo que sustituye a la clave es la clave del dispositivo (ver lib/trustedDevice).
 */
export default function Login() {
  const [mode, setMode] = useState<Mode>(() => (trustedDevicesSupported() && passkeysSupported() ? 'loading' : 'password'))
  const [password, setPassword] = useState('')
  const [passkeyStep, setPasskeyStep] = useState<PasskeyStep | null>(null)
  const [device, setDevice] = useState<TrustedDevice | null>(null)
  const [remember, setRemember] = useState(trustedDevicesSupported)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [logoutReason] = useState(getLogoutReason)
  const deviceChallenge = useRef<DeviceChallenge | null>(null)

  /** El navegador dejo de ser de confianza (olvidado desde otro, caducado...): se borra su clave y se pide la clave escrita. */
  async function dropDevice() {
    await forgetTrustedDevice()
    deviceChallenge.current = null
    setDevice(null)
    setMode('password')
    setNotice('Este dispositivo ya no es de confianza. Entra con tu clave y, si quieres, vuelve a recordarlo.')
  }

  // Pide el reto por adelantado: Safari solo abre Face ID si se llama justo tras el toque, sin esperas de red antes
  async function prefetchDeviceChallenge(current: TrustedDevice): Promise<DeviceChallenge | null> {
    try {
      const response = await authApi.deviceOptions(current.deviceId)
      if (response.status !== 'PASSKEY_REQUIRED') return null
      deviceChallenge.current = { ...response.passkey, fetchedAt: Date.now() }
      return deviceChallenge.current
    } catch (err) {
      if (isUntrustedDevice(err)) await dropDevice()
      else setError(err)
      return null
    }
  }

  useEffect(() => {
    if (mode !== 'loading') return
    let cancelled = false
    void loadTrustedDevice().then((stored) => {
      if (cancelled) return
      if (!stored) {
        setMode('password')
        return
      }
      setDevice(stored)
      setMode('device')
      void prefetchDeviceChallenge(stored)
    })
    return () => {
      cancelled = true
    }
    // Solo al montar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function finish(response: LoginResponse) {
    if (response.status === 'AUTHENTICATED') {
      setSession(response.token, response.expiresAt)
    } else {
      setPasskeyStep(response.passkey)
      setMode('passkey')
    }
  }

  async function handlePassword(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    setNotice(null)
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
      if (remember && trustedDevicesSupported()) {
        const key = await createDeviceKey()
        const response = await authApi.loginWithPasskey(passkeyStep.flowToken, credential, { name: guessDeviceName(), publicKey: key.publicKey })
        if (response.status === 'AUTHENTICATED' && response.trustedDevice) {
          // Si no se puede guardar, simplemente no queda recordado
          await saveTrustedDevice({
            deviceId: response.trustedDevice.deviceId,
            privateKey: key.privateKey,
            expiresAt: new Date(response.trustedDevice.expiresAt).getTime(),
          }).catch(() => undefined)
        }
        finish(response)
      } else {
        finish(await authApi.loginWithPasskey(passkeyStep.flowToken, credential))
      }
    } catch (err) {
      setError(err)
      // La API ya ha gastado el reto (o ha caducado): hay que volver a empezar desde la contrasena
      if (err instanceof ApiError) {
        setPasskeyStep(null)
        setMode('password')
      }
    } finally {
      setSubmitting(false)
    }
  }

  // Dispositivo de confianza: Face ID (passkey) y la firma del navegador sobre el mismo reto
  async function handleDevice() {
    if (!device) return
    setSubmitting(true)
    setError(null)
    try {
      let challenge = deviceChallenge.current
      if (!challenge || Date.now() - challenge.fetchedAt > CHALLENGE_MAX_AGE_MS) {
        challenge = await prefetchDeviceChallenge(device)
        if (!challenge) return
      }
      // Primero Face ID, justo tras el toque; despues la firma del navegador, que no necesita gesto
      const credential = await getPasskeyAssertion(challenge.options)
      const signature = await signChallenge(device.privateKey, challenge.options.challenge)
      deviceChallenge.current = null
      finish(await authApi.loginWithDevice(challenge.flowToken, signature, credential))
    } catch (err) {
      if (isUntrustedDevice(err)) {
        await dropDevice()
        return
      }
      setError(err)
      // El reto ya se gasto en la API: se pide otro para el siguiente intento
      if (err instanceof ApiError) {
        deviceChallenge.current = null
        void prefetchDeviceChallenge(device)
      }
    } finally {
      setSubmitting(false)
    }
  }

  function showPassword() {
    setMode('password')
    setError(null)
  }

  function showDevice() {
    if (!device) return
    setMode('device')
    setError(null)
    if (!deviceChallenge.current) void prefetchDeviceChallenge(device)
  }

  function backToPassword() {
    setPasskeyStep(null)
    setMode('password')
    setError(null)
  }

  const reasonText =
    logoutReason === 'idle'
      ? mode === 'device'
        ? `Se bloqueó tras ${IDLE_LIMIT_MINUTES} minutos sin uso.`
        : `Se cerró la sesión tras ${IDLE_LIMIT_MINUTES} minutos sin uso.`
      : logoutReason === 'expired'
        ? 'La sesión ha caducado. Vuelve a iniciar sesión.'
        : null

  const subtitle = mode === 'passkey' ? 'Confirma que eres tú' : mode === 'device' ? 'Desbloquea para continuar' : 'Inicia sesión para continuar'

  return (
    // Movil: arriba, para que el teclado (que ocupa la mitad inferior) no tape el campo. PC: centrado
    <main className="flex min-h-dvh flex-col items-center px-5 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-10 sm:justify-center sm:py-10">
      <div className="w-full max-w-sm animate-page-in">
        <div className="mb-6 flex flex-col items-center gap-3 text-center sm:mb-8 sm:gap-4">
          <AppLogo className="size-12 drop-shadow-[0_4px_16px_rgba(76,116,255,0.45)] sm:size-14" />
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-white">Mis finanzas</h1>
            <p className="mt-1 text-sm text-slate-500">{mode === 'loading' ? '\u00a0' : subtitle}</p>
          </div>
        </div>

        {mode === 'loading' ? null : mode === 'device' ? (
          <div className="space-y-5 rounded-2xl bg-white/[0.03] p-6 text-center ring-1 ring-white/[0.07] backdrop-blur-xl">
            <ScanFace className="mx-auto size-12 text-primary-300" strokeWidth={1.5} />
            {reasonText && !error ? (
              <p className="text-sm text-slate-300">{reasonText}</p>
            ) : (
              <p className="text-sm text-slate-300">Este dispositivo es de confianza: entra con Face ID, Touch ID o el desbloqueo del dispositivo.</p>
            )}

            <ErrorMessage error={error} />

            <Button icon={ScanFace} onClick={handleDevice} disabled={submitting} className="w-full">
              {submitting ? 'Verificando…' : 'Desbloquear'}
            </Button>
            <Button variant="ghost" icon={KeyRound} onClick={showPassword} disabled={submitting} className="w-full">
              Usar la clave
            </Button>
          </div>
        ) : mode === 'passkey' ? (
          <div className="space-y-5 rounded-2xl bg-white/[0.03] p-6 text-center ring-1 ring-white/[0.07] backdrop-blur-xl">
            <ScanFace className="mx-auto size-12 text-primary-300" strokeWidth={1.5} />
            <p className="text-sm text-slate-300">
              Usa Face ID, Touch ID o el método de desbloqueo de tu dispositivo para terminar de iniciar sesión.
            </p>
            {!passkeysSupported() && (
              <p className="text-sm text-amber-300">Este navegador no admite passkeys. Prueba con Safari, Chrome o Edge actualizados.</p>
            )}

            {trustedDevicesSupported() && (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-white/[0.03] px-3.5 py-3 text-left ring-1 ring-white/[0.06]">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="mt-0.5 size-4 shrink-0 accent-primary-500"
                />
                <span className="text-sm">
                  <span className="font-medium text-slate-100">Recordar este dispositivo</span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    La próxima vez aquí bastará con Face ID, sin escribir la clave. Solo en dispositivos tuyos.
                  </span>
                </span>
              </label>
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
            {(notice || reasonText) && !error && (
              <p className="rounded-xl bg-white/[0.04] px-3.5 py-2.5 text-sm text-slate-300 ring-1 ring-white/[0.06]">{notice ?? reasonText}</p>
            )}
            {/* Sin usuario: este campo oculto solo sirve para que el llavero (iCloud, gestores) guarde y rellene la clave */}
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
                autoFocus={!device}
              />
            </Field>

            <ErrorMessage error={error} />

            <Button type="submit" icon={LogIn} disabled={submitting} className="w-full">
              {submitting ? 'Entrando…' : 'Entrar'}
            </Button>
            {device && (
              <Button variant="ghost" icon={ScanFace} onClick={showDevice} disabled={submitting} className="w-full">
                Entrar con Face ID
              </Button>
            )}
          </form>
        )}
      </div>
    </main>
  )
}
