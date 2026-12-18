/**
 * La grabadora (Fragua #460 y #456), sin nada de React Native: se prueba desde el repo.
 *
 * El 17/12 una llamada de voz le tomó el micrófono y la escucha siguió «grabando» horas de silencio sin decir nada.
 * Cuando el sistema le da el micrófono a otro (una llamada, otra app que graba), a la escucha le llegan ceros: un nivel
 * plano, exacto, que el silencio de verdad nunca tiene (siempre queda algo de ruido de fondo). Este vigía lo nota:
 * - el teléfono diciendo que silenció el micrófono de la app (Android 10+), sostenido 3 s, es «tomado»;
 * - un minuto entero plano también, pero si el teléfono sabe decirlo (APK 1.10), solo con una llamada en curso: hay
 *   teléfonos que mandan ceros en un silencio total, y eso no es una llamada;
 * - tres segundos con sonido de verdad (y sin llamada) es «volvió».
 * Cada minuto cuenta con sonido o sin sonido, por hora del reloj. Así, al cerrar, se dice cuánto de cada hora se rescató.
 */

/** Un minuto plano seguido: el micrófono está tomado. */
export const PLANO_MS = 60_000
/** Si el teléfono dice que silenció el micrófono de la app, alcanza con 3 s. */
export const LLAMADA_MS = 3_000
/** Tres segundos con sonido de verdad: volvió. */
export const VUELTA_MS = 3_000

/** ¿Este cuadro es plano? Ceros (por debajo de -100 dBFS) o el mismo nivel exacto que el anterior. */
export const cuadroPlano = (db: number, anterior: number | null) => !Number.isFinite(db) || db < -100 || (anterior != null && Math.abs(db - anterior) < 0.001)

export type Cambio = 'tomado' | 'volvio' | null
export type EstadoMicrofono = { tomado: boolean; desde: number | null }

/** El vigía del micrófono: cuadro a cuadro (nivel en dBFS y lo que dice el teléfono), si está tomado y cuándo cambió. */
export function crearVigiaMicrofono() {
  let anterior: number | null = null
  let planoDesde: number | null = null
  let sonidoDesde: number | null = null
  let llamadaDesde: number | null = null
  let tomado = false
  let desde: number | null = null
  return {
    get estado(): EstadoMicrofono { return { tomado, desde } },
    cuadro(t: number, db: number, telefono?: { llamada?: boolean; silenciado?: boolean } | null): Cambio {
      const plano = cuadroPlano(db, anterior)
      anterior = Number.isFinite(db) ? db : null
      const enLlamada = !!telefono?.silenciado
      planoDesde = plano ? planoDesde ?? t : null
      sonidoDesde = plano ? null : sonidoDesde ?? t
      llamadaDesde = enLlamada ? llamadaDesde ?? t : null
      if (!tomado) {
        const planoCuenta = telefono == null || !!telefono.llamada
        const por = llamadaDesde != null && t - llamadaDesde >= LLAMADA_MS ? llamadaDesde : planoCuenta && planoDesde != null && t - planoDesde >= PLANO_MS ? planoDesde : null
        if (por != null) { tomado = true; desde = por; return 'tomado' }
        return null
      }
      if (!enLlamada && sonidoDesde != null && t - sonidoDesde >= VUELTA_MS) { tomado = false; desde = null; return 'volvio' }
      return null
    },
    reiniciar() { anterior = planoDesde = sonidoDesde = llamadaDesde = desde = null; tomado = false },
  }
}

/** Lo que dice el aviso fijo: si de verdad graba y desde hace cuántos minutos. */
export function textoDelAviso(o: { pausada: boolean; tomado: { desde: number } | null; grabando: boolean; llamada: boolean; desde: number; ahora: number }): { titulo: string; cuerpo: string } {
  const m = (ms: number) => `${Math.max(0, Math.floor(ms / 60_000))} min`
  if (o.pausada) return { titulo: 'Escucha en pausa', cuerpo: `No graba. Escuchando desde hace ${m(o.ahora - o.desde)}.` }
  if (o.tomado) return { titulo: 'Micrófono tomado', cuerpo: `${m(o.ahora - o.tomado.desde)} sin sonido. ¿Una llamada? Grabá con otro dispositivo; retomo sola.` }
  if (o.llamada) return { titulo: 'En llamada con Mastropiero', cuerpo: m(o.ahora - o.desde) }
  return { titulo: o.grabando ? '● Grabando' : 'Escuchando', cuerpo: `Hace ${m(o.ahora - o.desde)}, con sonido.` }
}
