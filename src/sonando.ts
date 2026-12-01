/**
 * Lo que suena (Mobile 2.3): el servicio de avisos (el mismo de los pagos, con «Acceso a notificaciones») anota el tema y
 * el artista cada vez que una app de música cambia de tema. Acá sale hacia Deprocast con la sincronización y la tarea de
 * fondo; allá quedan como escuchas (con la hora y, cruzando, dónde estabas) y entran al Diario del día.
 */
import { sonandoPendientes, soltarSonando } from '../modules/avisos-pago'
import { mandarEscuchas, type Credenciales } from './api'
import { fijarAjuste, leerAjuste } from './almacen'
import { alSincronizar } from './sincronizar'

export type UltimoSonando = { tema: string; artista: string; app: string; en: number }
/** Lo último que sonó (Mobile 2.13, para el tablero): lo que espera salir o, si ya salió, lo que quedó guardado. */
export async function ultimoSonando(): Promise<UltimoSonando | null> {
  const xs = sonandoPendientes()
  if (xs.length) { const x = xs.reduce((a, b) => (b.en > a.en ? b : a)); return { tema: x.tema, artista: x.artista, app: x.app, en: x.en } }
  try { return JSON.parse((await leerAjuste('sonando_ultimo')) ?? 'null') } catch { return null }
}

export async function subirSonando(c: Credenciales) {
  const xs = sonandoPendientes()
  if (!xs.length) return
  await mandarEscuchas(c, xs.map((x) => ({ en: x.en, tema: x.tema, artista: x.artista, app: x.app })))
  const u = xs.reduce((a, b) => (b.en > a.en ? b : a))
  await fijarAjuste('sonando_ultimo', JSON.stringify({ tema: u.tema, artista: u.artista, app: u.app, en: u.en }))
  soltarSonando(Math.max(...xs.map((x) => x.en)))
}

let registrado = false
export function registrarSonando() {
  if (registrado) return
  registrado = true
  alSincronizar(subirSonando)
}
