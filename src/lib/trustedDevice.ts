// Dispositivo de confianza: tras entrar con clave + llave de acceso, este navegador puede quedar recordado y,
// a partir de entonces, basta la llave (Face ID) para entrar en el. Lo que sustituye a la clave es una clave
// criptografica propia del navegador (ECDSA P-256) creada como NO exportable: el codigo de la web puede usarla
// para firmar, pero nadie puede sacarla de aqui ni copiarla a otro dispositivo. Se guarda en IndexedDB.
import { toBase64Url } from './webauthn'

const DB_NAME = 'portfolio-device'
const STORE = 'device'
const RECORD_KEY = 'current'
/** Lo que firma el dispositivo antes del reto (la API exige el mismo prefijo). */
const SIGNED_PREFIX = 'portfolio-device-login:'

export interface TrustedDevice {
  deviceId: string
  privateKey: CryptoKey
  /** Fin de la confianza (ms desde 1970); despues la API la rechaza y vuelve a pedir la clave. */
  expiresAt: number
}

/** El navegador puede guardar una clave no exportable (WebCrypto + IndexedDB, solo en HTTPS o localhost). */
export function trustedDevicesSupported(): boolean {
  return typeof window !== 'undefined' && window.isSecureContext && !!window.crypto?.subtle && 'indexedDB' in window
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function withStore<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = action(db.transaction(STORE, mode).objectStore(STORE))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

/** El dispositivo recordado en este navegador, o null (nunca se recordo, caduco o no se puede leer). */
export async function loadTrustedDevice(): Promise<TrustedDevice | null> {
  if (!trustedDevicesSupported()) return null
  try {
    const stored = await withStore<TrustedDevice | undefined>('readonly', (s) => s.get(RECORD_KEY))
    if (!stored?.deviceId || !(stored.privateKey instanceof CryptoKey)) return null
    if (stored.expiresAt <= Date.now()) {
      await forgetTrustedDevice()
      return null
    }
    return stored
  } catch {
    return null
  }
}

export async function saveTrustedDevice(device: TrustedDevice): Promise<void> {
  await withStore('readwrite', (s) => s.put(device, RECORD_KEY))
}

/** Borra la clave de este navegador: la proxima vez pedira la clave escrita. */
export async function forgetTrustedDevice(): Promise<void> {
  try {
    await withStore('readwrite', (s) => s.delete(RECORD_KEY))
  } catch {
    // sin IndexedDB no hay nada que borrar
  }
}

/** Crea la clave del navegador (la privada, no exportable) y devuelve la publica para la API. */
export async function createDeviceKey(): Promise<{ privateKey: CryptoKey; publicKey: string }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])
  const spki = await crypto.subtle.exportKey('spki', pair.publicKey)
  const bytes = new Uint8Array(spki)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return { privateKey: pair.privateKey, publicKey: btoa(binary) }
}

/** Firma el reto del login con la clave del navegador (ECDSA P-256 / SHA-256; WebCrypto da r||s). */
export async function signChallenge(privateKey: CryptoKey, challenge: string): Promise<string> {
  const data = new TextEncoder().encode(SIGNED_PREFIX + challenge)
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, data)
  return toBase64Url(signature)
}
