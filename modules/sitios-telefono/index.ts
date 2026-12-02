/**
 * Los sitios que visita (Mobile 2.17, APK 1.8.0): el servicio de accesibilidad lee la barra de direcciones de los
 * navegadores. Fuera de Android (o con un APK anterior, sin el módulo) no hay: haySitios() da false.
 */
import { requireOptionalNativeModule } from 'expo'

export type SitioCrudo = { url: string; navegador: string; desde: number; hasta: number }
type Nativo = { tienePermiso(): boolean; abrirPermiso(): boolean; abrirInfoApp(): boolean; fijarActivo(si: boolean): boolean; pendientes(): SitioCrudo[]; soltar(hasta: number): number }
const nativo = requireOptionalNativeModule<Nativo>('SitiosTelefono')

export const haySitios = () => nativo != null
export const tienePermisoSitios = (): boolean => { try { return nativo?.tienePermiso() ?? false } catch { return false } }
export const abrirPermisoSitios = (): boolean => { try { return nativo?.abrirPermiso() ?? false } catch { return false } }
export const abrirInfoApp = (): boolean => { try { return nativo?.abrirInfoApp() ?? false } catch { return false } }
export const fijarSitiosActivo = (si: boolean): boolean => { try { return nativo?.fijarActivo(si) ?? false } catch { return false } }
export const sitiosPendientes = (): SitioCrudo[] => { try { return nativo?.pendientes() ?? [] } catch { return [] } }
export const soltarSitios = (hasta: number): number => { try { return nativo?.soltar(hasta) ?? 0 } catch { return 0 } }
