/**
 * El contexto del teléfono (Mobile 2.3): la wifi y los dispositivos de audio Bluetooth. Fuera de Android (o con un APK
 * viejo, sin el módulo) no hay: leer() da null.
 */
import { requireOptionalNativeModule } from 'expo'

export type Contexto = { wifi: string | null; bt: string[] }
/** Fragua #456 (APK 1.10): si hay una llamada (el modo de audio) y si el sistema le silenció el micrófono a la app. */
export type AudioTelefono = { llamada: boolean; silenciado: boolean }
const nativo = requireOptionalNativeModule<{ leer(): Contexto | null; audio?: () => AudioTelefono | null }>('ContextoTelefono')

export const hayContexto = () => nativo != null
export function leer(): Contexto | null { try { return nativo?.leer() ?? null } catch { return null } }
/** null con un APK viejo (sin la función): la grabadora se arregla con el nivel plano. */
export function audioTelefono(): AudioTelefono | null { try { return nativo?.audio?.() ?? null } catch { return null } }
