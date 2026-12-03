/**
 * El dibujo del mapa (Mobile 1.1, Fragua #287), sin nada de React Native: se prueba desde el repo.
 * - simplificar: el recorrido con menos puntos (Douglas-Peucker en metros): mismo trazo, sin la nube de puntos encimados
 *   que se veía al estar quieto o con mala señal.
 * - tramosPorHora: el recorrido cortado en tramos con su color de la mañana a la noche (para leer el orden del día).
 */

export type P = { en: number; lat: number; lon: number }

/** Distancia aproximada en metros (equirrectangular: sobra para una ciudad). */
export function metros(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const x = ((b.lon - a.lon) * Math.PI / 180) * Math.cos(((a.lat + b.lat) / 2) * Math.PI / 180)
  const y = (b.lat - a.lat) * Math.PI / 180
  return Math.sqrt(x * x + y * y) * 6_371_000
}

function aLaRecta(p: P, a: P, b: P): number {
  const ab = metros(a, b)
  if (ab < 0.01) return metros(p, a)
  // Área del triángulo (Herón) / base = altura.
  const pa = metros(p, a), pb = metros(p, b)
  const s = (ab + pa + pb) / 2
  const area = Math.sqrt(Math.max(0, s * (s - ab) * (s - pa) * (s - pb)))
  return (2 * area) / ab
}

/** Douglas-Peucker: saca los puntos que se apartan menos de `tolerancia` metros del trazo. Conserva el primero y el último. */
export function simplificar<T extends P>(ps: T[], tolerancia = 12): T[] {
  if (ps.length <= 2) return ps
  const quedan = new Uint8Array(ps.length)
  quedan[0] = 1; quedan[ps.length - 1] = 1
  const pila: [number, number][] = [[0, ps.length - 1]]
  while (pila.length) {
    const [i, j] = pila.pop()!
    let max = 0, k = -1
    for (let x = i + 1; x < j; x++) { const d = aLaRecta(ps[x], ps[i], ps[j]); if (d > max) { max = d; k = x } }
    if (k >= 0 && max > tolerancia) { quedan[k] = 1; pila.push([i, k], [k, j]) }
  }
  return ps.filter((_, i) => quedan[i])
}

/** El recorrido en `n` tramos seguidos (comparten el punto de unión), del primero al último, para colorearlos en orden. */
export function tramosPorHora<T extends P>(ps: T[], n = 5): T[][] {
  if (ps.length < 2) return ps.length ? [ps] : []
  const partes = Math.min(n, ps.length - 1)
  const largo = (ps.length - 1) / partes
  return Array.from({ length: partes }, (_, i) => ps.slice(Math.round(i * largo), Math.round((i + 1) * largo) + 1))
}

// ─── Mobile 2.0: dónde diste los pasos ──────────────────────────────────
// El contador del teléfono sabe cuántos pasos por hora; el recorrido sabe por dónde anduviste. Cruzándolos, cada tramo
// del recorrido se queda con los pasos que le tocan: los de una hora se reparten entre los tramos de esa hora que van a
// paso de caminata o trote (no los del auto ni los de estar quieto), proporcional a los metros. Lo que no encaja en
// ningún tramo (caminaste sin recorrido prendido) queda «sin ubicar», para decirlo.

const HORA_MS = 3_600_000
/** Velocidad (m/s) de quien camina o trota: menos es estar quieto (o el GPS bailando); más, un vehículo. */
export const VELOCIDAD_PIE = { min: 0.4, max: 3.6 }
const dos = (n: number) => String(n).padStart(2, '0')
const horaLocal = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}` }
const inicioHora = (t: number) => { const d = new Date(t); d.setMinutes(0, 0, 0); return d.getTime() }

/** Los pasos de cada tramo (del punto i al i+1) y los que no se pudieron ubicar. Los puntos, en orden. */
export function pasosEnTramos(ps: P[], horas: { hora: string; pasos: number }[]): { porTramo: number[]; sinUbicar: number } {
  const porTramo = Array.from({ length: Math.max(0, ps.length - 1) }, () => 0)
  // Por hora: los tramos a pie con los metros que caen en esa hora.
  const pie = new Map<string, { i: number; m: number }[]>()
  for (let i = 0; i + 1 < ps.length; i++) {
    const a = ps[i], b = ps[i + 1]
    const ms = b.en - a.en
    if (!(ms > 0)) continue
    const m = metros(a, b)
    const v = m / (ms / 1000)
    if (v < VELOCIDAD_PIE.min || v > VELOCIDAD_PIE.max) continue
    for (let t = a.en; t < b.en;) {
      const fin = Math.min(b.en, inicioHora(t) + HORA_MS)
      const h = horaLocal(t)
      const xs = pie.get(h) ?? []
      xs.push({ i, m: (m * (fin - t)) / ms })
      pie.set(h, xs)
      t = fin
    }
  }
  let sinUbicar = 0
  for (const { hora, pasos } of horas) {
    if (!(pasos > 0)) continue
    const xs = pie.get(hora)
    const total = xs?.reduce((s, x) => s + x.m, 0) ?? 0
    if (!xs || total < 1) { sinUbicar += pasos; continue }
    for (const x of xs) porTramo[x.i] += (pasos * x.m) / total
  }
  return { porTramo: porTramo.map(Math.round), sinUbicar: Math.round(sinUbicar) }
}

/** Qué tan a pie iba un tramo, por pasos por minuto: 0 sin pasos (quieto o en vehículo), 1 paseo, 2 caminata, 3 a paso firme o trotando. */
export function ritmo(pasos: number, ms: number): 0 | 1 | 2 | 3 {
  if (!(pasos > 0) || !(ms > 0)) return 0
  const porMin = pasos / (ms / 60_000)
  return porMin < 50 ? 1 : porMin < 100 ? 2 : 3
}

/** El recorrido en tramos seguidos del mismo ritmo (para pintarlos), cada uno simplificado. */
export function tramosPorRitmo<T extends P>(ps: T[], porTramo: number[], tolerancia = 8): { ritmo: 0 | 1 | 2 | 3; puntos: T[] }[] {
  const out: { ritmo: 0 | 1 | 2 | 3; puntos: T[] }[] = []
  for (let i = 0; i + 1 < ps.length; i++) {
    const r = ritmo(porTramo[i] ?? 0, ps[i + 1].en - ps[i].en)
    const ultimo = out.at(-1)
    if (ultimo && ultimo.ritmo === r) ultimo.puntos.push(ps[i + 1])
    else out.push({ ritmo: r, puntos: [ps[i], ps[i + 1]] })
  }
  return out.map((x) => ({ ritmo: x.ritmo, puntos: simplificar(x.puntos, tolerancia) }))
}

export type Parada = { lat: number; lon: number; desde: number; hasta: number; minutos: number; lugar: string | null }
export type Momento =
  | { tipo: 'parada'; desde: number; hasta: number; minutos: number; lat: number; lon: number; lugar: string | null; n: number }
  | { tipo: 'trayecto'; desde: number; hasta: number; minutos: number; km: number; pasos: number; a: P; b: P }

/**
 * La línea del día: las paradas (numeradas, las mismas del mapa) y, entre ellas, los trayectos con su distancia y sus
 * pasos. Un trayecto de menos de 80 m (el GPS bailando en el mismo lugar) no cuenta.
 */
export function lineaDelDia(ps: P[], paradas: Parada[], porTramo: number[]): Momento[] {
  const out: Momento[] = []
  const trayecto = (desde: number, hasta: number) => {
    let m = 0, pasos = 0
    let a: P | null = null, b: P | null = null
    for (let i = 0; i + 1 < ps.length; i++) {
      if (ps[i].en < desde || ps[i + 1].en > hasta) continue
      a ??= ps[i]; b = ps[i + 1]
      const d = metros(ps[i], ps[i + 1])
      if (d < 50_000) m += d
      pasos += porTramo[i] ?? 0
    }
    if (a && b && m >= 80) out.push({ tipo: 'trayecto', desde: a.en, hasta: b.en, minutos: Math.round((b.en - a.en) / 60_000), km: Math.round(m / 100) / 10, pasos, a, b })
  }
  const orden = [...paradas].sort((x, y) => x.desde - y.desde)
  let cursor = ps[0]?.en ?? 0
  orden.forEach((p, i) => {
    trayecto(cursor, p.desde)
    out.push({ tipo: 'parada', desde: p.desde, hasta: p.hasta, minutos: p.minutos, lat: p.lat, lon: p.lon, lugar: p.lugar, n: i + 1 })
    cursor = p.hasta
  })
  trayecto(cursor, ps.at(-1)?.en ?? cursor)
  return out
}

// ─── Mobile 2.19 (Fragua #371, #372): ir a un lugar, lo cercano y las zonas en metros ───

export type Modo = 'pie' | 'bici' | 'auto' | 'bus'
/** Cómo ir: la velocidad media (para un estimado sin red) y el modo de Google Maps. El bus suma la espera. */
export const MODOS: { clave: Modo; icono: string; nombre: string; kmh: number; extraMin: number; google: string }[] = [
  { clave: 'pie', icono: '🚶', nombre: 'A pie', kmh: 4.8, extraMin: 0, google: 'walking' },
  { clave: 'bici', icono: '🚲', nombre: 'Bici', kmh: 15, extraMin: 0, google: 'bicycling' },
  { clave: 'auto', icono: '🚗', nombre: 'Auto', kmh: 30, extraMin: 3, google: 'driving' },
  { clave: 'bus', icono: '🚌', nombre: 'Bus', kmh: 18, extraMin: 8, google: 'transit' },
]
/** Las calles no van en línea recta: la distancia real es ~30 % más. */
const RODEO = 1.3

/** Cuánto tarda y a qué hora llega (estimado sin red: la app de mapas da el exacto). */
export function estimado(desde: { lat: number; lon: number }, hasta: { lat: number; lon: number }, modo: Modo, ahora = Date.now()): { minutos: number; llegada: string; km: number } {
  const m = MODOS.find((x) => x.clave === modo)!
  const km = (metros(desde, hasta) * RODEO) / 1000
  const minutos = Math.max(1, Math.ceil((km / m.kmh) * 60 + m.extraMin))
  return { minutos, llegada: new Date(ahora + minutos * 60_000).toTimeString().slice(0, 5), km: Math.round(km * 10) / 10 }
}

/** El link que abre la navegación con la app de mapas del teléfono (un lugar o una dirección escrita). */
export function urlNavegar(destino: { lat: number; lon: number } | string, modo: Modo): string {
  const d = typeof destino === 'string' ? encodeURIComponent(destino.trim()) : `${destino.lat.toFixed(6)},${destino.lon.toFixed(6)}`
  return `https://www.google.com/maps/dir/?api=1&destination=${d}&travelmode=${MODOS.find((x) => x.clave === modo)!.google}`
}

/** Los lugares más cerca de un punto, con su distancia (para proponer el nombre de una parada). */
export function cercanos<T extends { lat: number; lon: number }>(lugares: T[], punto: { lat: number; lon: number }, n = 6): (T & { metros: number })[] {
  return lugares.map((l) => ({ ...l, metros: Math.round(metros(l, punto)) })).sort((a, b) => a.metros - b.metros).slice(0, n)
}

/** Un radio en metros como radio de círculo del mapa: los píxeles a zoom 0 y a zoom 22 (se interpola en base 2). */
export function radioEnPixeles(lat: number, radioM: number): { p0: number; p22: number } {
  const mPorPixel0 = 156_543.03 * Math.cos((lat * Math.PI) / 180)
  return { p0: radioM / mPorPixel0, p22: (radioM * 2 ** 22) / mPorPixel0 }
}

/** Cuánto hace del último dato de ubicación, en palabras cortas. */
export function haceCuanto(en: number | null, ahora = Date.now()): string {
  if (en == null) return 'sin dato'
  const s = Math.max(0, Math.round((ahora - en) / 1000))
  return s < 60 ? `hace ${s} s` : s < 3600 ? `hace ${Math.round(s / 60)} min` : new Date(en).toTimeString().slice(0, 5)
}

// ─── Mobile 2.21 (Fragua #376): elegir destino tocando el mapa, la ruta de verdad y un buscador que contesta ───

export type Ruta = { metros: number; minutos: number; coords: [number, number][] }
export type Encontrado = { nombre: string; sub: string | null; lat: number; lon: number; metros: number | null }

/** Ruteo de OpenStreetMap (FOSSGIS: a pie, en bici, en auto; sin clave). El bus no tiene: va con el estimado. */
export function urlRuta(desde: { lat: number; lon: number }, hasta: { lat: number; lon: number }, modo: Modo): string | null {
  const perfil = modo === 'pie' ? 'foot' : modo === 'bici' ? 'bike' : modo === 'auto' ? 'car' : null
  if (!perfil) return null
  const p = (x: { lat: number; lon: number }) => `${x.lon.toFixed(6)},${x.lat.toFixed(6)}`
  return `https://routing.openstreetmap.de/routed-${perfil}/route/v1/driving/${p(desde)};${p(hasta)}?overview=full&geometries=geojson`
}

/** La ruta de la respuesta del ruteo (OSRM), o null si no hay. */
export function leerRuta(j: unknown): Ruta | null {
  const r = (j as { code?: string; routes?: { distance: number; duration: number; geometry?: { coordinates?: [number, number][] } }[] } | null)
  const x = r?.code === 'Ok' ? r.routes?.[0] : undefined
  if (!x || !Number.isFinite(x.distance) || !Number.isFinite(x.duration)) return null
  return { metros: Math.round(x.distance), minutos: Math.max(1, Math.round(x.duration / 60)), coords: x.geometry?.coordinates ?? [] }
}

/** Buscar un lugar o una dirección (Photon, de OpenStreetMap), con lo de cerca primero si se sabe dónde estás. */
export function urlBuscar(q: string, cerca?: { lat: number; lon: number } | null): string {
  return `https://photon.komoot.io/api/?q=${encodeURIComponent(q.trim())}&limit=8${cerca ? `&lat=${cerca.lat.toFixed(4)}&lon=${cerca.lon.toFixed(4)}` : ''}`
}
/** El nombre de un punto (Photon al revés). */
export const urlNombre = (p: { lat: number; lon: number }) => `https://photon.komoot.io/reverse?lat=${p.lat.toFixed(6)}&lon=${p.lon.toFixed(6)}`

type Rasgo = { geometry?: { coordinates?: [number, number] }; properties?: Record<string, string | undefined> }
/** Cómo se llama un resultado: su nombre (o la calle y el número) y debajo dónde queda. */
export function nombreDeRasgo(f: Rasgo): { nombre: string; sub: string | null } | null {
  const p = f.properties ?? {}
  const calle = [p.street, p.housenumber].filter(Boolean).join(' ')
  const nombre = p.name || calle || p.district || p.city || null
  if (!nombre) return null
  const sub = [p.name && calle && calle !== p.name ? calle : null, p.district !== nombre ? p.district : null, p.city !== nombre ? p.city : null, p.country].filter(Boolean)
  return { nombre, sub: sub.length ? [...new Set(sub)].slice(0, 3).join(', ') : null }
}

/** Los resultados de Photon como lista (sin repetidos, lo más cerca primero si se sabe dónde estás). */
export function leerEncontrados(j: unknown, cerca?: { lat: number; lon: number } | null): Encontrado[] {
  const fs = ((j as { features?: Rasgo[] } | null)?.features ?? [])
  const out: Encontrado[] = []
  for (const f of fs) {
    const c = f.geometry?.coordinates
    const n = nombreDeRasgo(f)
    if (!c || !n) continue
    const x = { ...n, lat: c[1], lon: c[0], metros: cerca ? Math.round(metros(cerca, { lat: c[1], lon: c[0] })) : null }
    if (!out.some((y) => y.nombre === x.nombre && metros(y, x) < 50)) out.push(x)
  }
  return cerca ? out.sort((a, b) => (a.metros ?? 0) - (b.metros ?? 0)) : out
}

/** «1,2 km · 15 min a pie · llegás 14:32» (con la ruta de verdad o, sin ella, el estimado). */
export function resumenRuta(r: { metros: number; minutos: number }, modo: Modo = 'pie', ahora = Date.now()): string {
  const d = r.metros >= 1000 ? `${String(Math.round(r.metros / 100) / 10).replace('.', ',')} km` : `${r.metros} m`
  const m = MODOS.find((x) => x.clave === modo)!
  return `${d} · ${r.minutos} min ${modo === 'pie' ? 'a pie' : m.nombre.toLowerCase()} · llegás ${new Date(ahora + r.minutos * 60_000).toTimeString().slice(0, 5)}`
}
