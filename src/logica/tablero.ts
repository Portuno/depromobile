/**
 * El tablero (Mobile 2.13), sin nada de React Native: se prueba desde el repo.
 * - Cuándo es un evento, dicho corto: «ahora», «en 20 min», «15:00», «mañana 10:00», «jue 10:00».
 * - Cuánto va de la banda de la run (para la barra que se llena).
 * - Las acciones rápidas de mantener apretado: un gasto en una línea («12,50 café») y compras en una línea
 *   («pan, leche y huevos»).
 */

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const fechaDe = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** Cuándo es, corto. Un evento de todo el día dice «hoy», «mañana» o el día. */
/** Lo que va al chat de Hoy desde una acción rápida (Mobile 2.18): la comida, la nota y el informe. */
export function mensajeRapido(tipo: 'comida' | 'nota' | 'informe', texto = ''): string | null {
  const x = texto.trim()
  if (tipo === 'informe') return 'Informe del día: cómo voy hasta ahora, qué hice, qué falta y qué sigue.'
  if (!x) return null
  return tipo === 'comida' ? `Comí: ${x}` : `Nota: ${x}`
}

export function cuandoEs(e: { fecha: string; hora: string | null }, ahora: number): string {
  const hoy = fechaDe(ahora)
  const manana = fechaDe(ahora + 86_400_000)
  const dia = e.fecha === hoy ? '' : e.fecha === manana ? 'mañana' : DIAS[new Date(`${e.fecha}T12:00:00`).getDay()]
  if (!e.hora) return dia || 'hoy'
  if (!dia) {
    const min = Math.round((new Date(`${e.fecha}T${e.hora}:00`).getTime() - ahora) / 60_000)
    if (min <= 0) return 'ahora'
    if (min < 60) return `en ${min} min`
  }
  return dia ? `${dia} ${e.hora}` : e.hora
}

/** Cuánto va de una banda (0 a 1), por la hora. Fuera de la banda, 0 o 1. */
export function avanceDeBanda(fecha: string, inicio: string, fin: string, ahora: number): number {
  const a = new Date(`${fecha}T${inicio}:00`).getTime()
  let b = new Date(`${fecha}T${fin}:00`).getTime()
  if (b <= a) b += 86_400_000 // pasa la medianoche
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0
  return Math.min(1, Math.max(0, (ahora - a) / (b - a)))
}

/** «12,50 café», «café 3», «-20 farmacia», «€4.5 bus» → { monto, descripcion }. Sin un número, null. */
export function gastoDe(linea: string): { monto: number; descripcion: string } | null {
  const m = /(?:^|\s)[-−]?€?\s?(\d+(?:[.,]\d{1,2})?)\s?€?(?=\s|$)/.exec(linea.trim())
  if (!m) return null
  const monto = Number(m[1].replace(',', '.'))
  if (!(monto > 0)) return null
  const descripcion = (linea.slice(0, m.index) + ' ' + linea.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim()
  return { monto, descripcion }
}

/** «pan, leche y huevos» → ['pan', 'leche', 'huevos']. */
export const itemsDeCompra = (linea: string): string[] =>
  linea.split(/\s*(?:,|;|\n|\s+y\s+|\s+e\s+)\s*/i).map((x) => x.trim()).filter(Boolean).slice(0, 30)

/** Lo que sonó hace poco (15 min) o nada. */
export const sonandoAhora = <T extends { en: number }>(x: T | null, ahora: number): T | null => (x && ahora - x.en < 15 * 60_000 ? x : null)
