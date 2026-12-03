/**
 * El calendario por vistas (Fragua #374, Mobile 2.21): agenda, día, semana y mes, con el rango de cada una, la grilla
 * del mes y los carriles de los eventos que se pisan en la grilla de horas.
 */
export type Vista = 'agenda' | 'dia' | 'semana' | 'mes'
export const VISTAS: { clave: Vista; nombre: string }[] = [
  { clave: 'agenda', nombre: 'Agenda' }, { clave: 'dia', nombre: 'Día' }, { clave: 'semana', nombre: 'Semana' }, { clave: 'mes', nombre: 'Mes' },
]
/** Las capas: de dónde viene cada cosa (se prenden y apagan). */
export const CAPAS: { clave: string; nombre: string; icono: string }[] = [
  { clave: 'google', nombre: 'Agenda', icono: '📅' }, { clave: 'mision', nombre: 'Misiones', icono: '🎯' }, { clave: 'linea', nombre: 'Línea', icono: '🧵' },
  { clave: 'radar', nombre: 'Radar', icono: '📡' }, { clave: 'horario', nombre: 'Horario', icono: '⏱' },
]

const dos = (n: number) => String(n).padStart(2, '0')
export const fechaStr = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
const aFecha = (f: string) => { const [a, m, d] = f.split('-').map(Number); return new Date(a, m - 1, d, 12) }
export const sumarDias = (f: string, n: number) => { const d = aFecha(f); d.setDate(d.getDate() + n); return fechaStr(d) }
/** El lunes de la semana de esa fecha. */
export const lunesDe = (f: string) => sumarDias(f, -((aFecha(f).getDay() + 6) % 7))

/** Qué días pide cada vista. */
export function rangoDe(vista: Vista, cursor: string): { desde: string; hasta: string } {
  if (vista === 'dia') return { desde: cursor, hasta: cursor }
  if (vista === 'semana') { const l = lunesDe(cursor); return { desde: l, hasta: sumarDias(l, 6) } }
  if (vista === 'mes') { const g = grillaMes(cursor); return { desde: g[0], hasta: g[41] } }
  return { desde: cursor, hasta: sumarDias(cursor, 29) }
}

/** Cuánto se mueve ‹ › en cada vista. */
export function mover(vista: Vista, cursor: string, sentido: 1 | -1): string {
  if (vista === 'dia') return sumarDias(cursor, sentido)
  if (vista === 'semana') return sumarDias(cursor, 7 * sentido)
  if (vista === 'mes') { const d = aFecha(cursor); return fechaStr(new Date(d.getFullYear(), d.getMonth() + sentido, 1, 12)) }
  return sumarDias(cursor, 30 * sentido)
}

/** Los 42 días de la grilla del mes (de lunes a domingo, 6 semanas). */
export function grillaMes(cursor: string): string[] {
  const d = aFecha(cursor)
  const primero = fechaStr(new Date(d.getFullYear(), d.getMonth(), 1, 12))
  const l = lunesDe(primero)
  return Array.from({ length: 42 }, (_, i) => sumarDias(l, i))
}

/** El título del rango: «Hoy», «mar 3 dic», «1–7 dic», «diciembre 2026». */
export function tituloRango(vista: Vista, cursor: string, hoy: string): string {
  const d = aFecha(cursor)
  if (vista === 'mes') return d.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })
  if (vista === 'semana') {
    const l = aFecha(lunesDe(cursor)), dom = aFecha(sumarDias(lunesDe(cursor), 6))
    const mes = (x: Date) => x.toLocaleDateString('es-AR', { month: 'short' })
    return l.getMonth() === dom.getMonth() ? `${l.getDate()}–${dom.getDate()} ${mes(dom)}` : `${l.getDate()} ${mes(l)} – ${dom.getDate()} ${mes(dom)}`
  }
  if (cursor === hoy) return vista === 'dia' ? 'Hoy' : 'Desde hoy'
  if (vista === 'dia' && cursor === sumarDias(hoy, 1)) return 'Mañana'
  return `${vista === 'agenda' ? 'Desde ' : ''}${d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' })}`
}

export const minutosDe = (h: string | null | undefined) => { const m = /^(\d{1,2}):(\d{2})/.exec(h ?? ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null }

/** Los eventos con hora de un día en carriles: los que se pisan van lado a lado. */
export function carriles<T extends { hora: string | null; fin: string | null }>(xs: T[]): (T & { ini: number; dur: number; carril: number; carriles: number })[] {
  const con = xs.map((x) => { const ini = minutosDe(x.hora) ?? 0; const fin = minutosDe(x.fin); return { ...x, ini, dur: Math.max(20, (fin != null && fin > ini ? fin : ini + 60) - ini), carril: 0, carriles: 1 } })
    .sort((a, b) => a.ini - b.ini || b.dur - a.dur)
  let grupo: typeof con = [], finGrupo = -1
  const cerrar = () => { const n = Math.max(1, ...grupo.map((x) => x.carril + 1)); for (const x of grupo) x.carriles = n; grupo = [] }
  for (const x of con) {
    if (grupo.length && x.ini >= finGrupo) cerrar()
    const ocupados = new Set(grupo.filter((y) => y.ini + y.dur > x.ini).map((y) => y.carril))
    let c = 0
    while (ocupados.has(c)) c++
    x.carril = c
    grupo.push(x)
    finGrupo = Math.max(finGrupo, x.ini + x.dur)
  }
  cerrar()
  return con
}
