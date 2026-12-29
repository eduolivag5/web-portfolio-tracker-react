// Passkeys (WebAuthn) en el navegador: Face ID / Touch ID en Apple, Windows Hello, huella en Android...
// La API da las opciones con los binarios en Base64URL; aqui se pasan a ArrayBuffer para el navegador
// y la respuesta vuelve en el formato JSON de WebAuthn, que es el que verifica la API.
import type { PasskeyCreationOptions, PasskeyDescriptor, PasskeyRequestOptions } from '../api/types'

/** El navegador puede usar passkeys (exige HTTPS, salvo en localhost). */
export function passkeysSupported(): boolean {
  return typeof window !== 'undefined' && window.isSecureContext && 'PublicKeyCredential' in window && !!navigator.credentials
}

function fromBase64Url(value: string): ArrayBuffer {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

export function toBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function descriptor(d: PasskeyDescriptor): PublicKeyCredentialDescriptor {
  return { type: 'public-key', id: fromBase64Url(d.id), transports: (d.transports ?? undefined) as AuthenticatorTransport[] | undefined }
}

/** Error de la passkey con un mensaje para el usuario. */
export class PasskeyError extends Error {}

function friendlyError(err: unknown, action: 'create' | 'get'): Error {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError') return new PasskeyError('Se ha cancelado la verificación o ha caducado. Inténtalo de nuevo.')
    if (err.name === 'InvalidStateError' && action === 'create') return new PasskeyError('Este dispositivo ya tiene una passkey registrada.')
    if (err.name === 'SecurityError') return new PasskeyError('Este dominio no puede usar passkeys (la API está configurada para otro dominio).')
  }
  return err instanceof Error ? err : new PasskeyError(String(err))
}

/** Crea una passkey en el dispositivo (pide Face ID o equivalente) y la devuelve en JSON para la API. */
export async function createPasskey(options: PasskeyCreationOptions): Promise<object> {
  let credential: PublicKeyCredential | null
  try {
    credential = (await navigator.credentials.create({
      publicKey: {
        challenge: fromBase64Url(options.challenge),
        rp: options.rp,
        user: { ...options.user, id: fromBase64Url(options.user.id) },
        pubKeyCredParams: options.pubKeyCredParams,
        timeout: options.timeout,
        attestation: options.attestation,
        authenticatorSelection: options.authenticatorSelection,
        excludeCredentials: options.excludeCredentials.map(descriptor),
      },
    })) as PublicKeyCredential | null
  } catch (err) {
    throw friendlyError(err, 'create')
  }
  if (!credential) throw new PasskeyError('No se ha creado la passkey.')

  const response = credential.response as AuthenticatorAttestationResponse
  return {
    id: credential.id,
    rawId: toBase64Url(credential.rawId),
    type: credential.type,
    clientExtensionResults: {},
    response: {
      clientDataJSON: toBase64Url(response.clientDataJSON),
      attestationObject: toBase64Url(response.attestationObject),
      transports: response.getTransports?.() ?? [],
    },
  }
}

/** Firma el reto del login con una de las passkeys registradas (pide Face ID o equivalente). */
export async function getPasskeyAssertion(options: PasskeyRequestOptions): Promise<object> {
  let credential: PublicKeyCredential | null
  try {
    credential = (await navigator.credentials.get({
      publicKey: {
        challenge: fromBase64Url(options.challenge),
        rpId: options.rpId,
        timeout: options.timeout,
        userVerification: options.userVerification,
        allowCredentials: options.allowCredentials.map(descriptor),
      },
    })) as PublicKeyCredential | null
  } catch (err) {
    throw friendlyError(err, 'get')
  }
  if (!credential) throw new PasskeyError('No se ha podido verificar la passkey.')

  const response = credential.response as AuthenticatorAssertionResponse
  return {
    id: credential.id,
    rawId: toBase64Url(credential.rawId),
    type: credential.type,
    clientExtensionResults: {},
    response: {
      clientDataJSON: toBase64Url(response.clientDataJSON),
      authenticatorData: toBase64Url(response.authenticatorData),
      signature: toBase64Url(response.signature),
      ...(response.userHandle ? { userHandle: toBase64Url(response.userHandle) } : {}),
    },
  }
}

/** Nombre sugerido para la passkey de este dispositivo. */
export function guessDeviceName(): string {
  const ua = navigator.userAgent
  if (/iPhone/.test(ua)) return 'iPhone'
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad'
  if (/Macintosh/.test(ua)) return 'Mac'
  if (/Android/.test(ua)) return 'Android'
  if (/Windows/.test(ua)) return 'Windows'
  return 'Este dispositivo'
}
