/**
 * La llamada en vivo con un agente (Fragua #457), sin nada de React Native: se prueba desde el repo.
 * - El turno termina con un silencio de FIN_TURNO_MS: una pausa más corta es para respirar, no para ceder la palabra.
 * - Si él habla encima del agente, el agente se calla (barge-in). La voz del agente también entra al micrófono, así que
 *   no alcanza con «hay voz». En los primeros 800 ms de cada respuesta se mide cuánto suena el agente (el eco) y después
 *   hace falta voz bastante más fuerte que eso (MARGEN_DB), sostenida 400 ms. Con auriculares es instantáneo.
 */

export const FIN_TURNO_MS = 1600
export const ECO_MS = 800
export const MARGEN_DB = 10
export const SOSTENER_CUADROS = 4

/** El detector de «me está pisando»: cuadro a cuadro mientras habla el agente; true cuando hay que callarlo. */
export function crearInterrupcion() {
  let desde: number | null = null
  let suma = 0, n = 0
  let seguidos = 0
  return {
    empezar(t: number) { desde = t; suma = 0; n = 0; seguidos = 0 },
    cuadro(t: number, db: number, voz: number): boolean {
      if (desde == null || !Number.isFinite(db)) return false
      if (t - desde < ECO_MS) { suma += db; n++; return false }
      const eco = n ? suma / n : -60
      seguidos = voz >= 0.6 && db >= eco + MARGEN_DB ? seguidos + 1 : 0
      return seguidos >= SOSTENER_CUADROS
    },
  }
}

export type Mensaje = { id: number; rol: string; texto: string }
/** Lo que contestó el agente después del último que ya se dijo (en orden). */
export const respuestasNuevas = (ms: Mensaje[], despuesDe: number) => ms.filter((m) => m.rol === 'asistente' && m.id > despuesDe && m.texto.trim()).sort((a, b) => a.id - b.id)

const mmss = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
export const duracion = (desde: number, ahora: number) => mmss(ahora - desde)

/** Un turno de la llamada en tiempo real (la transcripción de cada lado, que llega por pedazos). */
export type TurnoVivo = { quien: 'el' | 'agente'; texto: string; en: number }
/** Suma un pedazo de transcripción: se pega al último turno si es del mismo lado; si no, abre uno nuevo. */
export function sumarTurno(turnos: TurnoVivo[], quien: 'el' | 'agente', texto: string, en: number): TurnoVivo {
  const ultimo = turnos.at(-1)
  if (ultimo && ultimo.quien === quien) { ultimo.texto += texto; return ultimo }
  const nuevo = { quien, texto, en }
  turnos.push(nuevo)
  return nuevo
}
