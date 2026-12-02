/**
 * Los sitios que visitás (Mobile 2.17, APK 1.8.0): el servicio de accesibilidad anota la barra de direcciones de los
 * navegadores; acá sale hacia Deprocast con la sincronización y la tarea de fondo (respeta su interruptor en Permisos:
 * apagado, el servicio deja de anotar y lo que había se descarta sin mandarse).
 */
import { fijarSitiosActivo, sitiosPendientes, soltarSitios } from '../modules/sitios-telefono'
import { mandarSitios, type Credenciales } from './api'
import { ajustesCaptura } from './captura'
import { capta } from './logica/captura'
import { alSincronizar } from './sincronizar'

export async function subirSitios(c: Credenciales) {
  const si = capta(await ajustesCaptura(), 'sitios')
  fijarSitiosActivo(si)
  const xs = sitiosPendientes()
  if (!xs.length) return
  if (si) await mandarSitios(c, xs)
  soltarSitios(Math.max(...xs.map((x) => x.desde)))
}

let registrado = false
export function registrarSitios() {
  if (registrado) return
  registrado = true
  alSincronizar((c) => subirSitios(c).catch(() => {}))
  void ajustesCaptura().then((a) => fijarSitiosActivo(capta(a, 'sitios'))).catch(() => {})
}
