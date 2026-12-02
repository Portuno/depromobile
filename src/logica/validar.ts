/**
 * Validar en 5 minutos: cuándo un deslizamiento es un sí o un no. Tiene que ser un gesto marcado (no hay deshacer):
 * pasar los 110 px de recorrido, o un tirón rápido de más de 0,9 px/ms que ya haya recorrido 40 px. Si no, la tarjeta vuelve.
 */
export const UMBRAL_PX = 110
export const UMBRAL_TIRON = 0.9

/**
 * Las piezas que cita una tarjeta (Fragua #367): el Soñador pone en el «sub» las evidencias como «A: «título» [#123]».
 * Se sacan como bloques (lado, título, id) y queda el resto del texto (el motivo).
 */
export function piezasDeTarjeta(sub: string | null | undefined): { resto: string; piezas: { lado: string | null; titulo: string; id: number }[] } {
  const piezas: { lado: string | null; titulo: string; id: number }[] = []
  const re = /(?:([A-Z]):\s*)?«([^»]*)»\s*\[#(\d+)\]/g
  for (const m of String(sub ?? '').matchAll(re)) piezas.push({ lado: m[1] ?? null, titulo: m[2].trim(), id: Number(m[3]) })
  const resto = String(sub ?? '').replace(re, '').replace(/(\s*·\s*)+$/g, '').replace(/^(\s*·\s*)+/g, '').replace(/(\s*·\s*){2,}/g, ' · ').trim()
  return { resto, piezas }
}

export function decidirDeslizar(dx: number, vx: number): 'aceptar' | 'descartar' | null {
  const marcado = Math.abs(dx) >= UMBRAL_PX || (Math.abs(vx) >= UMBRAL_TIRON && Math.abs(dx) >= 40 && Math.sign(vx) === Math.sign(dx))
  if (!marcado) return null
  return dx > 0 ? 'aceptar' : 'descartar'
}

/** El cierre de una tanda: lo que respondió y lo que queda en la bandeja. */
export function cierreDeTanda(respondidas: number, quedan: number): string {
  const r = respondidas === 0 ? 'No respondiste ninguna.' : respondidas === 1 ? 'Respondiste una.' : `Respondiste ${respondidas}.`
  const q = quedan <= 0 ? 'No queda nada para validar.' : quedan === 1 ? 'Queda una para validar.' : `Quedan ${quedan.toLocaleString('es-AR')} para validar.`
  return `${r} ${q}`
}
