import { Cloud, KeyRound, Plus, ScanFace, ShieldCheck, ShieldAlert, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { passkeysApi } from '../api/endpoints'
import type { Passkey } from '../api/types'
import { Button, EmptyState, ErrorMessage, Field, FormActions, IconButton, LoadingRows, Modal, PageHeader, Section } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { inputClass } from '../lib/styles'
import { createPasskey, guessDeviceName, passkeysSupported } from '../lib/webauthn'

/** Fecha y hora de un instante de la API (UTC) en hora local. */
function formatInstant(iso: string): string {
  return new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** Seguridad de la cuenta: passkeys (Face ID...) como segundo factor del login. */
export default function Security() {
  const passkeys = useApi(['passkeys'], () => passkeysApi.list())
  const [adding, setAdding] = useState(false)
  const [actionError, setActionError] = useState<unknown>()

  const list = passkeys.data ?? []
  const enabled = list.length > 0
  const supported = passkeysSupported()

  async function handleDelete(passkey: Passkey) {
    const last = list.length === 1
    const message = last
      ? `¿Eliminar "${passkey.name}"? Es tu única passkey: el login volverá a pedir solo la contraseña.`
      : `¿Eliminar la passkey "${passkey.name}"?`
    if (!confirm(message)) return
    try {
      setActionError(undefined)
      await passkeysApi.remove(passkey.id)
      passkeys.reload()
    } catch (err) {
      setActionError(err)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Cuenta"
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
        {actionError !== undefined && (
          <div className="mb-4">
            <ErrorMessage error={actionError} />
          </div>
        )}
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
                <IconButton icon={Trash2} label={`Eliminar ${p.name}`} tone="danger" onClick={() => handleDelete(p)} />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-6 text-xs text-slate-500">
          Las passkeys de Apple se sincronizan por iCloud Llavero entre tus dispositivos. Cada passkey solo sirve en el dominio donde se creó: la
          de la web publicada no vale en local, y al revés.
        </p>
      </Section>

      {adding && (
        <Modal title="Añadir passkey" onClose={() => setAdding(false)}>
          <AddPasskeyForm
            onCancel={() => setAdding(false)}
            onSaved={() => {
              setAdding(false)
              passkeys.reload()
            }}
          />
        </Modal>
      )}
    </>
  )
}

function AddPasskeyForm({ onCancel, onSaved }: { onCancel: () => void; onSaved: () => void }) {
  const [name, setName] = useState(guessDeviceName())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError(undefined)
    try {
      const { flowToken, options } = await passkeysApi.registrationOptions()
      const credential = await createPasskey(options)
      await passkeysApi.register(flowToken, name.trim(), credential)
      onSaved()
    } catch (err) {
      setError(err)
    } finally {
      setSaving(false)
    }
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
