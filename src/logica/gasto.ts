/**
 * Gasto (Mobile 2.9): las cuentas chicas de la pantalla, sin red ni React (para probarlas).
 */

/** Créditos para mostrar: «1.950», «36,7», «0,03». */
export function creditos(n: number | null | undefined): string {
  const x = Number(n ?? 0)
  return x.toLocaleString('es-AR', { maximumFractionDigits: x >= 100 ? 0 : x >= 1 ? 1 : 2 })
}

/** Tokens en corto: «12,3 mil», «1,2 M». */
export function tokens(n: number | null | undefined): string {
  const x = Number(n ?? 0)
  if (x >= 1e6) return `${(x / 1e6).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M`
  if (x >= 1000) return `${(x / 1000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} mil`
  return String(Math.round(x))
}

/** Hasta mañana a las 8 (para «Pausar hasta mañana»). */
export function hastaManana(ahora = Date.now()): number {
  const d = new Date(ahora)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 8).getTime()
}

/** La línea del saldo: alcanza, se acaba tal día, ya se acabó, o falta fijarlo. Y su tono. */
export function lineaSaldo(s: { limite: number | null; queda: number | null; alcanza: boolean | null; seAcaba: string | null }): { texto: string; tono: 'ok' | 'mal' | 'tenue' } {
  if (s.limite == null) return { texto: 'Fijá el saldo del mes', tono: 'tenue' }
  if (s.queda != null && s.queda <= 0) return { texto: 'Saldo agotado', tono: 'mal' }
  if (s.alcanza === false && s.seAcaba) return { texto: `Se acaba el ${s.seAcaba.slice(8, 10)}/${s.seAcaba.slice(5, 7)}`, tono: 'mal' }
  return { texto: 'Alcanza hasta fin de mes', tono: 'ok' }
}

/** «hasta 18:00» o «hasta mañana 08:00» para una pausa con fecha. */
export function hastaTexto(hasta: number | null | undefined, ahora = Date.now()): string | null {
  if (!hasta) return null
  const d = new Date(hasta)
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const hoy = new Date(ahora)
  return d.toDateString() === hoy.toDateString() ? `hasta ${hm}` : `hasta mañana ${hm}`
}
