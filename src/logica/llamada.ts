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

/**
 * El nivel del micrófono en la llamada (Fragua #476), de 0 a 5: que se vea que te está tomando. -60 dB o menos es 0
 * (silencio de la sala); -15 dB o más, 5 (voz fuerte, cerca).
 */
export const nivelMic = (db: number) => (!Number.isFinite(db) ? 0 : Math.max(0, Math.min(5, Math.round(((db + 60) / 45) * 5))))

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

/**
 * El texto de un mensaje de Gemini Live. Gemini los manda como frames binarios (JSON en UTF-8), y React Native los
 * entrega como ArrayBuffer (o Blob, si no se pide otra cosa): leídos con String() eran «[object ArrayBuffer]», no se
 * entendía ninguno, nunca llegaba «setupComplete» y la llamada se quedaba en «Conectando».
 */
export function textoDeFrame(data: unknown): string | null {
  if (typeof data === 'string') return data
  const b = data instanceof ArrayBuffer ? new Uint8Array(data) : ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : null
  return b ? utf8(b) : null
}

function utf8(b: Uint8Array): string {
  let s = ''
  for (let i = 0; i < b.length;) {
    const x = b[i++]
    let c: number
    if (x < 0x80) c = x
    else if (x >= 0xf0) c = ((x & 0x07) << 18) | ((b[i++] & 0x3f) << 12) | ((b[i++] & 0x3f) << 6) | (b[i++] & 0x3f)
    else if (x >= 0xe0) c = ((x & 0x0f) << 12) | ((b[i++] & 0x3f) << 6) | (b[i++] & 0x3f)
    else c = ((x & 0x1f) << 6) | (b[i++] & 0x3f)
    s += String.fromCodePoint(c)
  }
  return s
}
