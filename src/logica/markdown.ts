/**
 * Markdown de las respuestas (Mobile 2.12), sin nada de React Native: se prueba desde el repo.
 * Mastropiero contesta con Markdown (títulos, listas, negritas, links, tablas, código). Antes el teléfono lo mostraba
 * crudo («**hola**»); ahora el texto se parte en bloques y cada bloque en tramos con su formato.
 * También saca de la respuesta lo que se toca aparte: un borrador de Gmail, un documento de Drive y las fuentes de una
 * investigación (los links a otras páginas).
 */

export type Tramo = { texto: string; negrita?: boolean; cursiva?: boolean; codigo?: boolean; tachado?: boolean; link?: string }
export type Item = { tramos: Tramo[]; nivel: number; marca: string; hecho: boolean | null }
export type Bloque =
  | { tipo: 'parrafo'; tramos: Tramo[] }
  | { tipo: 'titulo'; nivel: number; tramos: Tramo[] }
  | { tipo: 'lista'; items: Item[] }
  | { tipo: 'cita'; tramos: Tramo[] }
  | { tipo: 'codigo'; texto: string }
  | { tipo: 'tabla'; cabeza: Tramo[][]; filas: Tramo[][][] }
  | { tipo: 'linea' }

type Formato = Omit<Tramo, 'texto'>

// En orden: código, link [texto](url), negrita, tachado, URL suelta, cursiva con * o con _ (no adentro de palabras).
const EN_LINEA = /(`+)([^`]+?)\1|\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^)\s]+)\)|\*\*(.+?)\*\*|__(.+?)__|~~(.+?)~~|(https?:\/\/[^\s<>()]*[^\s<>().,;:!?"'»])|(?<![\w*])\*(?![\s*])(.+?)(?<![\s*])\*(?![\w*])|(?<![\w_])_(?![\s_])(.+?)(?<![\s_])_(?![\w_])/g

/** Una línea (o párrafo) en tramos con su formato; los formatos se anidan (una negrita con un link adentro). */
export function tramosDe(texto: string, f: Formato = {}): Tramo[] {
  const out: Tramo[] = []
  let desde = 0
  for (const m of texto.matchAll(EN_LINEA)) {
    if (m.index! > desde) out.push({ ...f, texto: texto.slice(desde, m.index) })
    desde = m.index! + m[0].length
    if (m[2] != null) out.push({ ...f, texto: m[2], codigo: true })
    else if (m[3] != null) out.push(...tramosDe(m[3], { ...f, link: m[4] }))
    else if (m[5] != null || m[6] != null) out.push(...tramosDe(m[5] ?? m[6], { ...f, negrita: true }))
    else if (m[7] != null) out.push(...tramosDe(m[7], { ...f, tachado: true }))
    else if (m[8] != null) out.push({ ...f, texto: m[8], link: f.link ?? m[8] })
    else out.push(...tramosDe(m[9] ?? m[10], { ...f, cursiva: true }))
  }
  if (desde < texto.length) out.push({ ...f, texto: texto.slice(desde) })
  // Juntar los vecinos con el mismo formato (menos <Text> anidados).
  const juntos: Tramo[] = []
  for (const t of out) {
    const u = juntos.at(-1)
    if (u && mismoFormato(u, t)) u.texto += t.texto
    else juntos.push({ ...t })
  }
  return juntos
}
const mismoFormato = (a: Tramo, b: Tramo) => !!a.negrita === !!b.negrita && !!a.cursiva === !!b.cursiva && !!a.codigo === !!b.codigo && !!a.tachado === !!b.tachado && a.link === b.link

const TITULO = /^(#{1,6})\s+(.*?)\s*#*\s*$/
const LINEA = /^\s*([-*_])(\s*\1){2,}\s*$/
const CITA = /^\s*>\s?(.*)$/
const ITEM = /^(\s*)([-*+•]|\d{1,3}[.)])\s+(.*)$/
const SEPARADOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/
const celdas = (l: string) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => tramosDe(c.trim()))

/** El texto en bloques. Las líneas seguidas de un párrafo se quedan con su salto (es un chat, no una página). */
export function bloquesDe(texto: string): Bloque[] {
  const ls = texto.replace(/\r\n?/g, '\n').split('\n')
  const out: Bloque[] = []
  let parrafo: string[] = []
  const cerrar = () => { if (parrafo.length) { out.push({ tipo: 'parrafo', tramos: tramosDe(parrafo.join('\n')) }); parrafo = [] } }
  for (let i = 0; i < ls.length; i++) {
    const l = ls[i]
    if (/^\s*```/.test(l)) {
      cerrar()
      const codigo: string[] = []
      for (i++; i < ls.length && !/^\s*```/.test(ls[i]); i++) codigo.push(ls[i])
      out.push({ tipo: 'codigo', texto: codigo.join('\n') })
      continue
    }
    if (!l.trim()) { cerrar(); continue }
    if (l.includes('|') && i + 1 < ls.length && SEPARADOR.test(ls[i + 1]) && ls[i + 1].includes('-')) {
      cerrar()
      const cabeza = celdas(l)
      const filas: Tramo[][][] = []
      for (i += 2; i < ls.length && ls[i].includes('|') && ls[i].trim(); i++) filas.push(celdas(ls[i]))
      i--
      out.push({ tipo: 'tabla', cabeza, filas })
      continue
    }
    const t = TITULO.exec(l)
    if (t) { cerrar(); out.push({ tipo: 'titulo', nivel: t[1].length, tramos: tramosDe(t[2]) }); continue }
    if (LINEA.test(l)) { cerrar(); out.push({ tipo: 'linea' }); continue }
    const c = CITA.exec(l)
    if (c) {
      cerrar()
      const xs = [c[1]]
      while (i + 1 < ls.length && CITA.test(ls[i + 1])) xs.push(CITA.exec(ls[++i])![1])
      out.push({ tipo: 'cita', tramos: tramosDe(xs.join('\n')) })
      continue
    }
    const it = ITEM.exec(l)
    if (it) {
      cerrar()
      const items: Item[] = []
      let m: RegExpExecArray | null = it
      while (m) {
        const tarea = /^\[( |x|X)\]\s+(.*)$/.exec(m[3])
        items.push({ tramos: tramosDe(tarea ? tarea[2] : m[3]), nivel: Math.min(3, Math.floor(m[1].replace(/\t/g, '  ').length / 2)), marca: /\d/.test(m[2]) ? m[2].replace(')', '.') : '•', hecho: tarea ? tarea[1] !== ' ' : null })
        // Una línea con sangría que no es ítem sigue al ítem de arriba.
        while (i + 1 < ls.length && /^\s{2,}\S/.test(ls[i + 1]) && !ITEM.test(ls[i + 1])) items.at(-1)!.tramos.push(...tramosDe('\n' + ls[++i].trim()))
        m = i + 1 < ls.length ? ITEM.exec(ls[i + 1]) : null
        if (m) i++
      }
      out.push({ tipo: 'lista', items })
      continue
    }
    parrafo.push(l)
  }
  cerrar()
  return out
}

/** Todos los links de los bloques, en orden y sin repetir. */
export function linksDe(bs: Bloque[]): string[] {
  const vistos = new Set<string>()
  const ver = (ts: Tramo[]) => { for (const t of ts) if (t.link) vistos.add(t.link) }
  for (const b of bs) {
    if (b.tipo === 'lista') b.items.forEach((x) => ver(x.tramos))
    else if (b.tipo === 'tabla') [b.cabeza, ...b.filas].forEach((f) => f.forEach(ver))
    else if ('tramos' in b) ver(b.tramos)
  }
  return [...vistos]
}

export type Ficha = { tipo: 'borrador' | 'documento' | 'hoja' | 'presentacion' | 'drive'; url: string }
export type Fuente = { url: string; sitio: string }

/** El sitio de un link, corto: «elpais.com». */
export const sitioDe = (url: string) => (/^https?:\/\/(?:www\.)?([^/?#:]+)/i.exec(url)?.[1] ?? url).toLowerCase()

/**
 * Lo que se toca aparte: los borradores de Gmail y los documentos de Drive van como ficha (abren la app de Google);
 * los demás links, si son dos o más, son las fuentes (una investigación). Uno solo queda en el texto.
 */
export function extrasDe(bs: Bloque[]): { fichas: Ficha[]; fuentes: Fuente[] } {
  const fichas: Ficha[] = []
  const otros: string[] = []
  for (const url of linksDe(bs)) {
    if (/^https?:\/\/mail\.google\.com\//i.test(url)) { if (!fichas.some((f) => f.tipo === 'borrador' && f.url === url)) fichas.push({ tipo: 'borrador', url }) }
    else if (/^https?:\/\/docs\.google\.com\/document\//i.test(url)) fichas.push({ tipo: 'documento', url })
    else if (/^https?:\/\/docs\.google\.com\/spreadsheets\//i.test(url)) fichas.push({ tipo: 'hoja', url })
    else if (/^https?:\/\/docs\.google\.com\/presentation\//i.test(url)) fichas.push({ tipo: 'presentacion', url })
    else if (/^https?:\/\/drive\.google\.com\//i.test(url)) fichas.push({ tipo: 'drive', url })
    else if (/^https?:\/\//i.test(url)) otros.push(url)
  }
  const fuentes = otros.length >= 2 ? otros.slice(0, 12).map((url) => ({ url, sitio: sitioDe(url) })) : []
  return { fichas: fichas.slice(0, 6), fuentes }
}

/** Los pedidos rápidos de la caja (lo que mejor hace Mastropiero): tocás uno y la frase queda empezada. */
export const PEDIDOS = [
  { icono: '📝', nombre: 'Doc', frase: 'Armame un documento de ' },
  { icono: '✉️', nombre: 'Mail', frase: 'Redactá un mail a ' },
  { icono: '🔎', nombre: 'Investigar', frase: 'Investigá ' },
] as const
