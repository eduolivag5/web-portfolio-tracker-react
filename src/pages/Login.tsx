import { LogIn } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { authApi } from '../api/endpoints'
import { AppLogo } from '../components/AppLogo'
import { Button, ErrorMessage, Field } from '../components/ui'
import { setSession } from '../lib/auth'
import { inputClass } from '../lib/styles'

/** Pantalla de inicio de sesion: se muestra mientras no haya un token valido. */
export default function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const { token, expiresAt } = await authApi.login(username.trim(), password)
      setPassword('')
      setSession(token, expiresAt)
    } catch (err) {
      setError(err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="grid min-h-screen place-items-center px-5 py-10">
      <div className="w-full max-w-sm animate-page-in">
        <div className="mb-8 flex flex-col items-center gap-4 text-center">
          <AppLogo className="size-14 drop-shadow-[0_4px_16px_rgba(76,116,255,0.45)]" />
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-white">Mis finanzas</h1>
            <p className="mt-1 text-sm text-slate-500">Inicia sesión para continuar</p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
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
      </div>
    </main>
  )
}
