import { Cloud, KeyRound, LogOut, Plus, ScanFace, ShieldCheck, ShieldAlert, Smartphone, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { devicesApi, passkeysApi } from '../api/endpoints'
import type { Passkey, TrustedDeviceInfo } from '../api/types'
import { Button, EmptyState, ErrorMessage, Field, FormActions, IconButton, LoadingRows, Modal, PageHeader, Section } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { clearSession } from '../lib/auth'
import { inputClass } from '../lib/styles'
import { confirmWithPasskey } from '../lib/stepUp'
import { forgetTrustedDevice, loadTrustedDevice } from '../lib/trustedDevice'
import { createPasskey, guessDeviceName, passkeysSupported } from '../lib/webauthn'

/** Fecha y hora de un instante de la API (UTC) en hora local. */
function formatInstant(iso: string): string {
  return new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** Seguridad de la cuenta: passkeys (Face ID...) como segundo factor del login. */
export default function Security() {
  const passkeys = useApi(['passkeys'], () => passkeysApi.list())
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<Passkey | null>(null)

  const list = passkeys.data ?? []
  const enabled = list.length > 0
  const supported = passkeysSupported()

  return (
    <>
      <PageHeader
        title="Seguridad"
        description="Añade Face ID, Touch ID o Windows Hello como segundo paso del inicio de sesión: aunque alguien conozca tu contraseña, no podrá entrar sin tu dispositivo."
        actions={
          <Button icon={Plus} onClick={() => setAdding(true)} disabled={!supported}>
            Añadir passkey
          </Button>
        }
      />

      <div
        className={`mb-8 flex gap-3 rounded-2xl px-5 py-4 text-sm ring-1 ${
          enabled ? 'bg-emerald-500/10 text-emerald-100 ring-emerald-500/20' : 'bg-amber-500/10 text-amber-100 ring-amber-500/20'
        }`}
      >
        {enabled ? <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-400" /> : <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-400" />}
        <div>
          <p className="font-semibold">{enabled ? 'Verificación en dos pasos activada' : 'Verificación en dos pasos desactivada'}</p>
          <p className="mt-1 text-slate-300">
            {enabled
              ? 'Al iniciar sesión, después de la contraseña se pide una de tus passkeys.'
              : 'Ahora basta con la contraseña para entrar. Añade una passkey para pedir también Face ID.'}
          </p>
        </div>
      </div>

      {!supported && (
        <div className="mb-8">
          <ErrorMessage error="Este navegador no admite passkeys (o la web no se abre por HTTPS). Prueba con Safari, Chrome o Edge actualizados." />
        </div>
      )}

      <Section title="Passkeys" subtitle={enabled ? `${list.length} registrada${list.length === 1 ? '' : 's'}` : undefined}>
        {passkeys.error ? (
          <ErrorMessage error={passkeys.error} />
        ) : passkeys.loading && !passkeys.data ? (
          <LoadingRows rows={2} />
        ) : list.length === 0 ? (
          <EmptyState title="Sin passkeys" icon={KeyRound}>
            Registra la de este dispositivo con «Añadir passkey».
          </EmptyState>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {list.map((p) => (
              <li key={p.id} className="flex items-center gap-4 py-3.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-500/15">
                  <ScanFace className="size-5 text-primary-300" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate font-medium text-slate-100">
                    {p.name}
                    {p.synced && (
                      <span title="Sincronizada entre tus dispositivos (p. ej. por iCloud Llavero)">
                        <Cloud className="size-3.5 text-slate-500" aria-label="Sincronizada" />
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500">
                    Añadida el {formatInstant(p.createdAt)}
                    {p.lastUsedAt ? ` · Último uso: ${formatInstant(p.lastUsedAt)}` : ' · Sin usar todavía'}
                  </p>
                </div>
                <IconButton icon={Trash2} label={`Eliminar ${p.name}`} tone="danger" onClick={() => setDeleting(p)} />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-6 text-xs text-slate-500">
          Las passkeys de Apple se sincronizan por iCloud Llavero entre tus dispositivos. Cada passkey solo sirve en el dominio donde se creó: la
          de la web publicada no vale en local, y al revés.
        </p>
      </Section>

      {enabled && <TrustedDevicesSection />}

      {/* En movil no hay barra lateral: cerrar sesion esta aqui, y no en la cabecera del inicio, donde se pulsaba sin querer */}
      <div className="mt-10 border-t border-white/[0.07] pt-6 lg:hidden">
        <Button variant="secondary" icon={LogOut} onClick={clearSession} className="w-full">
          Cerrar sesión
        </Button>
      </div>

      {adding && (
        <Modal title="Añadir passkey" onClose={() => setAdding(false)}>
          <AddPasskeyForm
            needsConfirmation={enabled}
            onCancel={() => setAdding(false)}
            onSaved={() => {
              setAdding(false)
              passkeys.reload()
            }}
          />
        </Modal>
      )}

      {deleting && (
        <Modal title="Eliminar passkey" onClose={() => setDeleting(null)}>
          <DeletePasskeyDialog
            passkey={deleting}
            last={list.length === 1}
            onCancel={() => setDeleting(null)}
            onDeleted={() => {
              setDeleting(null)
              passkeys.reload()
            }}
          />
        </Modal>
      )}
    </>
  )
}

/**
 * Navegadores recordados: en ellos basta la llave de acceso (Face ID) para entrar, sin la clave.
 * Olvidar uno no necesita confirmacion: solo quita acceso.
 */
function TrustedDevicesSection() {
  const devices = useApi(['trusted-devices'], () => devicesApi.list())
  const [currentId, setCurrentId] = useState<string | null>(null)
  const [removing, setRemoving] = useState<number | null>(null)
  const [error, setError] = useState<unknown>()

  useEffect(() => {
    void loadTrustedDevice().then((d) => setCurrentId(d?.deviceId ?? null))
  }, [])

  async function handleRemove(device: TrustedDeviceInfo) {
    setRemoving(device.id)
    setError(undefined)
    try {
      await devicesApi.remove(device.id)
      if (device.deviceId === currentId) {
        await forgetTrustedDevice()
        setCurrentId(null)
      }
      devices.reload()
    } catch (err) {
      setError(err)
    } finally {
      setRemoving(null)
    }
  }

  const list = devices.data ?? []

  return (
    <Section title="Dispositivos de confianza" subtitle={list.length > 0 ? String(list.length) : undefined}>
      {devices.error ? (
        <ErrorMessage error={devices.error} />
      ) : devices.loading && !devices.data ? (
        <LoadingRows rows={1} />
      ) : list.length === 0 ? (
        <EmptyState title="Ninguno" icon={Smartphone}>
          Al iniciar sesión, marca «Recordar este dispositivo» y la próxima vez allí bastará con Face ID.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {list.map((d) => (
            <li key={d.id} className="flex items-center gap-4 py-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/[0.05]">
                <Smartphone className="size-5 text-slate-300" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 truncate font-medium text-slate-100">
                  {d.name}
                  {d.deviceId === currentId && (
                    <span className="rounded-full bg-primary-500/15 px-2 py-0.5 text-[11px] font-semibold text-primary-200">Este dispositivo</span>
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  Hasta el {formatInstant(d.expiresAt)}
                  {d.lastUsedAt ? ` · Último uso: ${formatInstant(d.lastUsedAt)}` : ''}
                </p>
              </div>
              <IconButton
                icon={Trash2}
                label={`Olvidar ${d.name}`}
                tone="danger"
                disabled={removing === d.id}
                onClick={() => void handleRemove(d)}
              />
            </li>
          ))}
        </ul>
      )}
      <ErrorMessage error={error} />
      <p className="mt-6 text-xs text-slate-500">
        En un dispositivo de confianza la clave se sustituye por una clave propia de ese navegador, que no se puede copiar a otro sitio: para entrar
        siguen haciendo falta ese navegador y tu Face ID. Si pierdes el móvil, olvídalo aquí. Borrar los datos del navegador también lo olvida.
      </p>
    </Section>
  )
}

/** Eliminar exige confirmar en ese momento con una llave: con la sesion abierta no basta. */
function DeletePasskeyDialog({ passkey, last, onCancel, onDeleted }: { passkey: Passkey; last: boolean; onCancel: () => void; onDeleted: () => void }) {
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<unknown>()

  // Se lanza al pulsar el boton: Safari solo pide Face ID tras una accion del usuario
  async function handleConfirm() {
    setWorking(true)
    setError(undefined)
    try {
      const stepUpToken = await confirmWithPasskey()
      await passkeysApi.remove(passkey.id, stepUpToken)
      onDeleted()
    } catch (err) {
      setError(err)
    } finally {
      setWorking(false)
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-300">
        {last
          ? <>¿Eliminar «{passkey.name}»? Es tu única passkey: el inicio de sesión volverá a pedir solo la contraseña.</>
          : <>¿Eliminar la passkey «{passkey.name}»?</>}
      </p>
      <p className="text-sm text-slate-400">Para eliminarla, confirma que eres tú con tu llave de acceso.</p>
      <ErrorMessage error={error} />
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onCancel} disabled={working}>
          Cancelar
        </Button>
        <Button variant="danger" icon={Trash2} onClick={handleConfirm} disabled={working}>
          {working ? 'Verificando…' : 'Confirmar y eliminar'}
        </Button>
      </div>
    </div>
  )
}

/**
 * Alta de una passkey. Si ya hay alguna, antes hay que confirmar con una de ellas (paso aparte: Safari
 * solo muestra Face ID tras un clic, y cada llamada a la passkey gasta ese clic).
 */
function AddPasskeyForm({ needsConfirmation, onCancel, onSaved }: { needsConfirmation: boolean; onCancel: () => void; onSaved: () => void }) {
  const [name, setName] = useState(guessDeviceName())
  const [stepUpToken, setStepUpToken] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()

  async function handleConfirm() {
    setSaving(true)
    setError(undefined)
    try {
      setStepUpToken(await confirmWithPasskey())
    } catch (err) {
      setError(err)
    } finally {
      setSaving(false)
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError(undefined)
    try {
      const { flowToken, options } = await passkeysApi.registrationOptions(stepUpToken ?? undefined)
      const credential = await createPasskey(options)
      await passkeysApi.register(flowToken, name.trim(), credential)
      onSaved()
    } catch (err) {
      setError(err)
      // Confirmacion caducada o ya usada: hay que volver a confirmar con la llave
      if (err instanceof ApiError && err.status === 403) setStepUpToken(null)
    } finally {
      setSaving(false)
    }
  }

  if (needsConfirmation && !stepUpToken) {
    return (
      <div className="space-y-5">
        <p className="text-sm text-slate-300">
          Para añadir otra passkey, primero confirma que eres tú con una de las llaves de acceso que ya tienes.
        </p>
        <ErrorMessage error={error} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Cancelar
          </Button>
          <Button icon={ScanFace} onClick={handleConfirm} disabled={saving}>
            {saving ? 'Verificando…' : 'Usar llave de acceso'}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <p className="text-sm text-slate-400">
        Al guardar, tu dispositivo te pedirá Face ID (o Touch ID, Windows Hello…) para crear la passkey. A partir de entonces, el inicio de
        sesión la pedirá después de la contraseña.
      </p>
      <Field label="Nombre">
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
      </Field>
      <ErrorMessage error={error} />
      <FormActions onCancel={onCancel} saving={saving} submitLabel="Crear passkey" />
    </form>
  )
}
