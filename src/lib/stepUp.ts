// Confirmacion con la llave de acceso (step-up) para acciones sensibles: anadir o eliminar llaves.
// Aunque alguien tenga tu sesion abierta, no puede registrar su propia llave sin una de las tuyas.
import { stepUpApi } from '../api/endpoints'
import { getPasskeyAssertion } from './webauthn'

/**
 * Pide confirmar con una de las llaves registradas (Face ID...) y devuelve el token de un solo uso
 * para la accion. Si aun no hay llaves, la API lo concede sin pedir nada.
 * Llamalo directamente desde un clic: Safari solo muestra Face ID tras una accion del usuario.
 */
export async function confirmWithPasskey(): Promise<string> {
  const start = await stepUpApi.options()
  if (start.status === 'GRANTED') return start.stepUpToken
  const credential = await getPasskeyAssertion(start.passkey.options)
  const done = await stepUpApi.verify(start.passkey.flowToken, credential)
  if (done.status !== 'GRANTED') throw new Error('No se ha podido confirmar con la llave de acceso.')
  return done.stepUpToken
}
