/**
 * La llamada en tiempo real (Fragua #457, APK 1.11): micrófono con cancelación de eco y parlante en streaming. Fuera de
 * Android, o con un APK viejo sin el módulo, no hay: la llamada sigue por turnos.
 */
import { requireOptionalNativeModule } from 'expo'

type Sub = { remove(): void }
type Nativo = {
  empezar(entradaHz: number, salidaHz: number): Promise<{ eco: boolean; salida: 'parlante' | 'auriculares' }>
  reproducir(b64: string): void
  vaciar(): void
  callarMic(si: boolean): void
  terminar(): Promise<void>
  addListener(evento: 'audio', f: (e: { data: string; db: number }) => void): Sub
  addListener(evento: 'salida', f: (e: { hablando: boolean }) => void): Sub
}
export const llamadaNativa = requireOptionalNativeModule<Nativo>('LlamadaVivo')
export const hayLlamadaVivo = () => llamadaNativa != null
