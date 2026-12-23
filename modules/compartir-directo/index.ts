/**
 * Deprocast como destino directo en la hoja de compartir de Android (la fila de arriba, junto a los contactos).
 * publicar(): al abrir la app; usado(): cada vez que compartís, para que Android lo suba en el orden.
 */
import { requireOptionalNativeModule } from 'expo'

type Nativo = { publicar(): boolean; usado(): void }
const nativo = requireOptionalNativeModule<Nativo>('CompartirDirecto')

export const publicarDestino = (): boolean => { try { return nativo?.publicar() ?? false } catch { return false } }
export const destinoUsado = () => { try { nativo?.usado() } catch { /* solo es el orden */ } }
