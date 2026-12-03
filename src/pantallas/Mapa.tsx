/**
 * El Mapa (Mobile 2.12, nativo): MapLibre con los mosaicos vectoriales de OpenFreeMap (oscuro, sin cuentas ni claves)
 * y su caché en el teléfono. Antes era un WebView con Leaflet que bajaba todo de nuevo y andaba trabado.
 * - Arriba: el recorrido (un toque lo prende o apaga) y el rango (Hoy, Ayer, 7 días, 30 días).
 * - El trazo se pinta por ritmo de pasos (logica/mapa.ts): más fuerte = paso más firme; punteado = sin pasos (quieto o
 *   en un vehículo). Si hubo pasos sin recorrido, lo dice y cómo arreglarlo.
 * - Mantener apretado el mapa marca un lugar (casa, trabajo, una empresa…); los frecuentes sin nombre son círculos
 *   punteados: tocalos para nombrarlos. Los nombres aparecen al acercarte.
 * - Abajo, la línea del día: paradas y trayectos con su hora, distancia y pasos. Tocá uno y el mapa va ahí.
 *
 * Mobile 2.19 (Fragua #371 y #372):
 * - Dónde estás ahora: tu punto en vivo (con su precisión), cuánto hace del último dato y aviso claro si no hay permiso,
 *   el GPS está apagado o no hay señal. ◎ centra en vos.
 * - Tocar una parada (en el mapa o en la lista) abre su hoja: nombrarla (propone tus lugares de cerca o uno nuevo con el
 *   nombre de la calle), ir ahí, una nota atada al lugar y lo que anotaste cerca, o hacerla zona privada.
 * - Las zonas privadas se ven grises (ahí no se registra); tocándolas, se sacan. Tus lugares también se tocan.
 * - ➤ Ir a un lugar tuyo o a una dirección: a pie, en bici, en auto o en bus, con el estimado y la llegada; abre la
 *   navegación de la app de mapas. 📝 deja una nota donde estás.
 *
 * Mobile 2.21 (Fragua #376): tocar cualquier punto lo deja como destino: el globo dice su nombre (tuyo si es un lugar
 * tuyo, si no el de OpenStreetMap), la ruta a pie dibujada desde donde estás, cuánto tarda y a qué hora llegás, e
 * «Ir acá» abre su hoja (modos, nota, zona privada). El buscador de ➤ queda como la otra vía.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, AppState, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native'
import { Camera, GeoJSONSource, Layer, Map, Marker, type CameraRef, type FilterSpecification, type SymbolLayerSpecification } from '@maplibre/maplibre-react-native'
import { marcarLugar, traerLugaresPropios, traerMapa, traerMapaRango, traerPrivacidad, type Credenciales, type DiaMapa, type Frecuente, type LugarPropio, type ParadaMapa, type PuntoMapa, type TipoLugar, type ZonaPrivada } from '../api'
import { HojaLugar, IrA, nombrar, type Sitio } from './HojaLugar'
import { pasosDe, pasosHoraEntre } from '../almacen'
import { apagarRecorrido, prenderRecorrido, puntosEnCola, recorridoPrendido } from '../recorrido'
import { alCambiar, sincronizar } from '../sincronizar'
import { AREA_EXTRA, ESP, LETRA, TOQUE, useTema } from '../tema'
import { cercanos, estimado, haceCuanto, leerRuta, lineaDelDia, pasosEnTramos, radioEnPixeles, resumenRuta, tramosPorRitmo, urlRuta, type Momento, type Ruta } from '../logica/mapa'

type Rango = 'hoy' | 'ayer' | 'semana' | 'mes'
const RANGOS: { clave: Rango; nombre: string }[] = [{ clave: 'hoy', nombre: 'Hoy' }, { clave: 'ayer', nombre: 'Ayer' }, { clave: 'semana', nombre: '7 d' }, { clave: 'mes', nombre: '30 d' }]
export const TIPOS: { clave: TipoLugar; nombre: string; icono: string }[] = [
  { clave: 'casa', nombre: 'Casa', icono: '🏠' }, { clave: 'trabajo', nombre: 'Trabajo', icono: '💼' }, { clave: 'empresa', nombre: 'Empresa', icono: '🏢' },
  { clave: 'tienda', nombre: 'Tienda', icono: '🛒' }, { clave: 'destino', nombre: 'Destino', icono: '🎯' }, { clave: 'frecuente', nombre: 'Frecuente', icono: '⭐' }, { clave: 'otro', nombre: 'Otro', icono: '📍' },
]
const iconoDe = (tipo: TipoLugar | null) => TIPOS.find((x) => x.clave === tipo)?.icono ?? '📍'

const hora = (ms: number) => new Date(ms).toTimeString().slice(0, 5)
const dur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`)
const fechaDe = (desplazamiento: number) => { const d = new Date(Date.now() + desplazamiento * 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const miles = (n: number) => n.toLocaleString('es-AR')

/** El estilo del mapa: vectorial, oscuro, gratis y sin clave (OpenFreeMap, datos de OpenStreetMap). */
const ESTILO = 'https://tiles.openfreemap.org/styles/dark'
const LETRA_MAPA = ['Noto Sans Bold']
/** Lo que el mapa deja libre arriba (los botones) y abajo (la hoja) al encuadrar. */
const MARGEN = { top: 88, right: 40, bottom: 170, left: 40 }
const ES_QUIETO: FilterSpecification = ['==', ['get', 'r'], 0]
const ES_A_PIE: FilterSpecification = ['>', ['get', 'r'], 0]

type Datos = { dia: DiaMapa; puntos: PuntoMapa[]; porTramo: number[]; sinUbicar: number; pasos: number; momentos: Momento[] }
type Punto = { lat: number; lon: number }
const puntoGeo = (p: Punto, props: Record<string, unknown>): GeoJSON.Feature => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] }, properties: props })
const coleccion = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features })

/** Un círculo de radio en metros a cualquier zoom (p0 y p22 de radioEnPixeles, interpolado en base 2). */
const RADIO_METROS = ['interpolate', ['exponential', 2], ['zoom'], 0, ['get', 'p0'], 22, ['get', 'p22']] as any
type Yo = { lat: number; lon: number; precision: number | null; en: number }
type EstadoUbicacion = 'buscando' | 'ok' | 'sinPermiso' | 'gpsApagado'
type Destino = { lat: number; lon: number; nombre: string | null; sub: string | null; ruta: Ruta | null; buscando: boolean }

export function Mapa({ c, avisar = () => {} }: { c: Credenciales; avisar?: (t: string) => void }) {
  const t = useTema()
  const alto = useWindowDimensions().height
  const camara = useRef<CameraRef>(null)
  const zoom = useRef(5)
  const [cargado, setCargado] = useState(false)
  const [prendido, setPrendido] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [rango, setRango] = useState<Rango>('hoy')
  const [datos, setDatos] = useState<Datos | null>(null)
  const [lugares, setLugares] = useState<LugarPropio[]>([])
  const [frecuentes, setFrecuentes] = useState<Frecuente[]>([])
  const [abierto, setAbierto] = useState(false)
  const [marcar, setMarcar] = useState<{ lat: number; lon: number; sugerido?: string; nombre?: string } | null>(null)
  // Mobile 2.19: dónde estás (en vivo), las zonas privadas, la hoja de un lugar e «Ir a…».
  const [yo, setYo] = useState<Yo | null>(null)
  const [ubicacion, setUbicacion] = useState<EstadoUbicacion>('buscando')
  const [reintento, setReintento] = useState(0)
  const [reloj, setReloj] = useState(Date.now())
  const [zonas, setZonas] = useState<ZonaPrivada[]>([])
  const [sitio, setSitio] = useState<Sitio | null>(null)
  const [irA, setIrA] = useState(false)
  // Mobile 2.21: el destino elegido tocando el mapa (o desde el buscador), con su ruta a pie.
  const [destino, setDestino] = useState<Destino | null>(null)
  const pedidoDestino = useRef(0)
  useEffect(() => { const x = setInterval(() => setReloj(Date.now()), 5000); return () => clearInterval(x) }, [])
  useEffect(() => { const x = AppState.addEventListener('change', (e) => { if (e === 'active') setReintento((n) => n + 1) }); return () => x.remove() }, [])
  useEffect(() => {
    let vivo = true
    let sub: { remove: () => void } | null = null
    void (async () => {
      try {
        const L = await import('expo-location')
        if (!(await L.getForegroundPermissionsAsync()).granted) { if (vivo) setUbicacion('sinPermiso'); return }
        if (!(await L.hasServicesEnabledAsync())) { if (vivo) setUbicacion('gpsApagado'); return }
        const ult = await L.getLastKnownPositionAsync().catch(() => null)
        if (ult && vivo) setYo({ lat: ult.coords.latitude, lon: ult.coords.longitude, precision: ult.coords.accuracy ?? null, en: ult.timestamp })
        const w = await L.watchPositionAsync({ accuracy: L.Accuracy.High, timeInterval: 3000, distanceInterval: 3 }, (x) => {
          setYo({ lat: x.coords.latitude, lon: x.coords.longitude, precision: x.coords.accuracy ?? null, en: x.timestamp })
          setUbicacion('ok')
        })
        if (vivo) sub = w
        else w.remove()
      } catch { if (vivo) setUbicacion('gpsApagado') }
    })()
    return () => { vivo = false; sub?.remove() }
  }, [reintento])
  const activarUbicacion = async () => {
    const L = await import('expo-location')
    if (ubicacion === 'gpsApagado') { await L.enableNetworkProviderAsync().catch(() => Linking.openSettings()) }
    else { const p = await L.requestForegroundPermissionsAsync(); if (!p.granted && !p.canAskAgain) void Linking.openSettings() }
    setReintento((n) => n + 1)
  }
  const centrarEnMi = () => { if (yo) camara.current?.easeTo({ center: [yo.lon, yo.lat], zoom: Math.max(zoom.current, 16), padding: MARGEN, duration: 600 }) }
  const abrirParada = (p: ParadaMapa, n: number) => setSitio({ lat: p.lat, lon: p.lon, parada: p, titulo: p.lugar ?? `Parada ${n}`, sub: `${hora(p.desde)}–${hora(p.hasta)} · ${dur(p.minutos)}` })
  const elegirDestino = async (p: Punto, nombre: string | null = null, sub: string | null = null) => {
    const n = ++pedidoDestino.current
    setDestino({ lat: p.lat, lon: p.lon, nombre, sub, ruta: null, buscando: true })
    if (yo) camara.current?.fitBounds([Math.min(yo.lon, p.lon), Math.min(yo.lat, p.lat), Math.max(yo.lon, p.lon), Math.max(yo.lat, p.lat)], { padding: { ...MARGEN, bottom: MARGEN.bottom + 110 }, duration: 600 })
    else camara.current?.easeTo({ center: [p.lon, p.lat], zoom: Math.max(zoom.current, 15), padding: MARGEN, duration: 600 })
    const propio = cercanos(lugares, p, 1)[0]
    const [conNombre, ruta] = await Promise.all([
      nombre ? Promise.resolve(nombre) : propio && propio.metros <= 60 ? Promise.resolve(propio.nombre) : nombrar(p),
      (async () => { const u = yo ? urlRuta(yo, p, 'pie') : null; return u ? fetch(u).then((r) => r.json()).then(leerRuta).catch(() => null) : null })(),
    ])
    if (n !== pedidoDestino.current) return
    setDestino({ lat: p.lat, lon: p.lon, nombre: conNombre, sub, ruta, buscando: false })
  }
  const irAca = () => destino && setSitio({ lat: destino.lat, lon: destino.lon, titulo: destino.nombre ?? 'Este punto', sub: destino.sub ?? undefined, ruta: destino.ruta })
  const rutaDestino = destino ? destino.ruta ?? (yo ? (({ km, minutos }) => ({ metros: Math.round(km * 1000), minutos }))(estimado(yo, destino, 'pie', reloj)) : null) : null

  // El primer dibujo de cada rango encuadra el mapa; los que siguen (cada minuto, al sincronizar) no te mueven.
  const ajustar = useRef(true)

  const traer = useCallback(async () => {
    setPrendido(await recorridoPrendido())
    const cola = rango === 'hoy' ? await puntosEnCola().catch(() => []) : []
    const desde = fechaDe(rango === 'ayer' ? -1 : rango === 'semana' ? -6 : rango === 'mes' ? -29 : 0)
    const hasta = fechaDe(rango === 'ayer' ? -1 : 0)
    let dia: DiaMapa
    try {
      dia = rango === 'semana' || rango === 'mes'
        ? await traerMapaRango(c, desde, hasta).then((x) => ({ fecha: x.desde, puntos: x.puntos, paradas: x.paradas, distanciaKm: x.distanciaKm, fuentes: [], ultimo: x.puntos.at(-1) ?? null }))
        : await traerMapa(c, desde)
      setAviso((a) => (a?.startsWith('Sin conexión') ? null : a))
    } catch (e) {
      dia = { fecha: desde, puntos: [], paradas: [], distanciaKm: 0, fuentes: [], ultimo: null }
      setAviso(`Sin conexión: ${e instanceof Error ? e.message : String(e)}`)
    }
    // Lo de hoy que todavía no subió también se dibuja.
    const puntos = [...dia.puntos, ...cola].sort((a, b) => a.en - b.en)
    const horas = await pasosHoraEntre(desde, hasta).catch(() => [])
    const { porTramo, sinUbicar } = pasosEnTramos(puntos, horas)
    // El total: lo de las horas o, en un día suelto, lo del día (si el teléfono contó sin repartir por hora), lo que sea más.
    const porHoras = horas.reduce((s, h) => s + h.pasos, 0)
    const pasos = desde === hasta ? Math.max(porHoras, await pasosDe(desde).catch(() => 0)) : porHoras
    setDatos({ dia, puntos, porTramo, sinUbicar: sinUbicar + Math.max(0, pasos - porHoras), pasos, momentos: lineaDelDia(puntos, dia.paradas, porTramo) })
  }, [c, rango])

  const traerLugares = useCallback(async () => {
    try { const r = await traerLugaresPropios(c); setLugares(r.lugares); setFrecuentes(r.frecuentes) } catch { /* sin red: la próxima */ }
    try { setZonas((await traerPrivacidad(c)).zonas) } catch { /* sin red o servidor viejo */ }
  }, [c])

  useEffect(() => { ajustar.current = true; void traer() }, [traer])
  useEffect(() => { void traerLugares() }, [traerLugares])
  useEffect(() => {
    const x = setInterval(traer, 60_000)
    const sacar = alCambiar(() => { void traer() })
    return () => { clearInterval(x); sacar() }
  }, [traer])

  // Lo que se dibuja, como GeoJSON (lo pinta el mapa nativo, sin recargar nada).
  const capas = useMemo(() => {
    const ps = datos?.puntos ?? []
    const tramos = datos ? tramosPorRitmo(ps, datos.porTramo) : []
    const pines: GeoJSON.Feature[] = []
    if (ps[0]) pines.push(puntoGeo(ps[0], { txt: `Salida ${hora(ps[0].en)}`, c: t.ok }))
    if (ps.length > 1) pines.push(puntoGeo(ps.at(-1)!, { txt: `Último ${hora(ps.at(-1)!.en)}`, c: t.texto }))
    return {
      ruta: coleccion(tramos.filter((x) => x.puntos.length > 1).map((x) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: x.puntos.map((p) => [p.lon, p.lat]) }, properties: { r: x.ritmo } }))),
      pines: coleccion(pines),
      paradas: coleccion((datos?.dia.paradas ?? []).map((p, i) => puntoGeo(p, { n: String(i + 1), i, txt: `${p.lugar ? p.lugar + ' · ' : ''}${hora(p.desde)}–${hora(p.hasta)}` }))),
      lugares: coleccion(lugares.map((l) => puntoGeo(l, { txt: l.nombre }))),
      frecuentes: coleccion(frecuentes.map((f, i) => puntoGeo(f, { i }))),
      zonas: coleccion(zonas.map((z, i) => puntoGeo(z, { i, txt: `🔒 ${z.nombre}`, ...radioEnPixeles(z.lat, z.radio) }))),
      yo: coleccion(yo ? [puntoGeo(yo, { ...radioEnPixeles(yo.lat, Math.max(5, yo.precision ?? 0)) })] : []),
      destino: coleccion(destino ? [puntoGeo(destino, {})] : []),
      destinoRuta: coleccion(destino && (destino.ruta?.coords.length || yo) ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: destino.ruta?.coords.length ? destino.ruta.coords : [[yo!.lon, yo!.lat], [destino.lon, destino.lat]] }, properties: { real: destino.ruta ? 1 : 0 } }] : []),
    }
  }, [datos, lugares, frecuentes, zonas, yo, destino, t])
  const viejo = yo ? reloj - yo.en > 60_000 : true

  // Encuadrar: todo el recorrido del rango (o tu primer lugar si no hay recorrido). Solo la primera vez de cada rango.
  useEffect(() => {
    if (!cargado || !datos || !ajustar.current) return
    const ps: Punto[] = datos.puntos.length ? datos.puntos : lugares.slice(0, 1)
    if (!ps.length) return
    ajustar.current = false
    let [w, s_, e, n] = [ps[0].lon, ps[0].lat, ps[0].lon, ps[0].lat]
    for (const p of ps) { w = Math.min(w, p.lon); e = Math.max(e, p.lon); s_ = Math.min(s_, p.lat); n = Math.max(n, p.lat) }
    if (e - w < 0.002 && n - s_ < 0.002) camara.current?.flyTo({ center: [(w + e) / 2, (s_ + n) / 2], zoom: 16, padding: MARGEN, duration: 800 })
    else camara.current?.fitBounds([w, s_, e, n], { padding: MARGEN, duration: 800 })
  }, [cargado, datos, lugares])

  const ir = (a: Punto, b?: Punto) => {
    if (b) camara.current?.fitBounds([Math.min(a.lon, b.lon), Math.min(a.lat, b.lat), Math.max(a.lon, b.lon), Math.max(a.lat, b.lat)], { padding: { ...MARGEN, bottom: alto * 0.55 }, duration: 600 })
    else camara.current?.easeTo({ center: [a.lon, a.lat], zoom: Math.max(zoom.current, 16), padding: { ...MARGEN, bottom: abierto ? alto * 0.55 : MARGEN.bottom }, duration: 600 })
  }

  const cambiar = async () => {
    setAviso(null)
    if (prendido) await apagarRecorrido()
    else { const r = await prenderRecorrido(); setAviso(r.aviso) }
    await traer()
  }

  const sinRecorrido = () => Alert.alert(
    `${miles(datos?.sinUbicar ?? 0)} pasos sin recorrido`,
    'El teléfono contó esos pasos pero el GPS no anotó por dónde. En Huawei pasa porque el sistema cierra el servicio: Ajustes → Batería → Inicio de aplicaciones → Deprocast → «Gestionar manualmente» con las tres opciones prendidas. Y la ubicación en «Permitir todo el tiempo».',
    [{ text: 'Abrir ajustes', onPress: () => void Linking.openSettings() }, { text: 'Listo', style: 'cancel' }],
  )

  const resumen = datos ? [`${datos.dia.distanciaKm} km`, datos.pasos ? `${miles(datos.pasos)} pasos` : null, `${datos.dia.paradas.length} parada${datos.dia.paradas.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ') : 'Cargando…'
  const etiqueta: SymbolLayerSpecification['layout'] = { 'text-field': ['get', 'txt'], 'text-font': LETRA_MAPA, 'text-size': 12, 'text-anchor': 'left', 'text-offset': [1.3, 0], 'text-optional': true }
  const halo = { 'text-color': t.texto, 'text-halo-color': t.fondo, 'text-halo-width': 1.5 }

  return (
    <View style={[s.raiz, { backgroundColor: t.fondo }]}>
      <Map
        style={s.mapa}
        mapStyle={ESTILO}
        attribution
        attributionPosition={{ bottom: 64, right: 8 }}
        logo={false}
        compass={false}
        onDidFinishLoadingMap={() => setCargado(true)}
        onRegionDidChange={(e) => { zoom.current = e.nativeEvent.zoom }}
        onPress={(e) => { const [lon, lat] = e.nativeEvent.lngLat; void elegirDestino({ lat, lon }) }}
        onLongPress={(e) => { const [lon, lat] = e.nativeEvent.lngLat; setMarcar({ lat, lon }) }}
      >
        <Camera ref={camara} initialViewState={{ center: [-3.6, 40.2], zoom: 5 }} maxZoom={19} />

        <GeoJSONSource id="zonas" data={capas.zonas} onPress={(e) => {
          e.stopPropagation()
          const z = zonas[Number(e.nativeEvent.features[0]?.properties?.i)]
          if (z) setSitio({ lat: z.lat, lon: z.lon, zona: z, titulo: `🔒 ${z.nombre}`, sub: 'Zona privada' })
        }}>
          <Layer id="zonas-circulo" type="circle" paint={{ 'circle-radius': RADIO_METROS, 'circle-color': t.tenue, 'circle-opacity': 0.25, 'circle-stroke-color': t.tenue, 'circle-stroke-width': 1 }} />
          <Layer id="zonas-texto" type="symbol" minzoom={13} layout={{ 'text-field': ['get', 'txt'], 'text-font': LETRA_MAPA, 'text-size': 12 }} paint={halo} />
        </GeoJSONSource>

        <GeoJSONSource id="frecuentes" data={capas.frecuentes} onPress={(e) => {
          e.stopPropagation()
          const i = Number(e.nativeEvent.features[0]?.properties?.i)
          const f = frecuentes[i]
          if (f) setMarcar({ lat: f.lat, lon: f.lon, sugerido: `${f.dias} días · ${f.horas} h acá este mes` })
        }}>
          {/* ~70 m de radio a cualquier zoom (a 40° de latitud): el radio en píxeles se duplica con cada nivel. */}
          <Layer id="frecuentes-circulo" type="circle" paint={{ 'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 10, 0.6, 20, 612], 'circle-color': t.acento, 'circle-opacity': 0.08, 'circle-stroke-color': t.acento, 'circle-stroke-width': 2, 'circle-stroke-opacity': 0.7 }} />
        </GeoJSONSource>

        <GeoJSONSource id="ruta" data={capas.ruta}>
          <Layer id="ruta-quieto" type="line" filter={ES_QUIETO} layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': t.tenue, 'line-width': 3, 'line-opacity': 0.7, 'line-dasharray': [1, 2] }} />
          <Layer id="ruta-a-pie" type="line" filter={ES_A_PIE} layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': ['match', ['get', 'r'], 3, t.ok, t.acento], 'line-width': ['match', ['get', 'r'], 1, 5, 2, 6, 7], 'line-opacity': ['match', ['get', 'r'], 1, 0.55, 1] }} />
        </GeoJSONSource>

        <GeoJSONSource id="destino-ruta" data={capas.destinoRuta}>
          <Layer id="destino-ruta-linea" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': t.texto, 'line-width': 4, 'line-opacity': ['match', ['get', 'real'], 1, 0.9, 0.5], 'line-dasharray': [2, 1.5] }} />
        </GeoJSONSource>

        <GeoJSONSource id="pines" data={capas.pines}>
          <Layer id="pines-punto" type="circle" paint={{ 'circle-radius': 6, 'circle-color': ['get', 'c'], 'circle-stroke-color': t.fondo, 'circle-stroke-width': 2 }} />
          <Layer id="pines-texto" type="symbol" layout={etiqueta} paint={halo} />
        </GeoJSONSource>

        <GeoJSONSource id="paradas" data={capas.paradas} onPress={(e) => {
          e.stopPropagation()
          const i = Number(e.nativeEvent.features[0]?.properties?.i)
          const p = datos?.dia.paradas[i]
          if (p) { ir(p); abrirParada(p, i + 1) }
        }}>
          <Layer id="paradas-punto" type="circle" paint={{ 'circle-radius': 13, 'circle-color': t.acento, 'circle-stroke-color': t.fondo, 'circle-stroke-width': 2 }} />
          <Layer id="paradas-numero" type="symbol" layout={{ 'text-field': ['get', 'n'], 'text-font': LETRA_MAPA, 'text-size': 12, 'text-allow-overlap': true, 'text-ignore-placement': true }} paint={{ 'text-color': t.sobreAcento }} />
          <Layer id="paradas-texto" type="symbol" minzoom={15} layout={etiqueta} paint={halo} />
        </GeoJSONSource>

        <GeoJSONSource id="lugares" data={capas.lugares} onPress={(e) => {
          e.stopPropagation()
          const l = lugares.find((x) => x.nombre === e.nativeEvent.features[0]?.properties?.txt)
          if (l) setSitio({ lat: l.lat, lon: l.lon, lugar: l, titulo: l.nombre, sub: TIPOS.find((x) => x.clave === l.tipo)?.nombre })
        }}>
          {/* Casi invisible: para poder tocar el lugar (el ícono es un Marker, que no recibe el toque). */}
          <Layer id="lugares-toque" type="circle" paint={{ 'circle-radius': 18, 'circle-color': t.fondo, 'circle-opacity': 0.01 }} />
          <Layer id="lugares-texto" type="symbol" minzoom={14} layout={etiqueta} paint={halo} />
        </GeoJSONSource>
        {lugares.map((l) => (
          <Marker key={l.id} id={`lugar-${l.id}`} lngLat={[l.lon, l.lat]} anchor="center">
            <Text style={[LETRA.titulo, s.icono]}>{iconoDe(l.tipo)}</Text>
          </Marker>
        ))}

        <GeoJSONSource id="yo" data={capas.yo}>
          <Layer id="yo-precision" type="circle" paint={{ 'circle-radius': RADIO_METROS, 'circle-color': t.acento, 'circle-opacity': 0.12, 'circle-stroke-width': 0 }} />
          <Layer id="yo-punto" type="circle" paint={{ 'circle-radius': 8, 'circle-color': viejo ? t.tenue : t.acento, 'circle-stroke-color': t.texto, 'circle-stroke-width': 3 }} />
        </GeoJSONSource>

        <GeoJSONSource id="destino" data={capas.destino} onPress={(e) => { e.stopPropagation(); irAca() }}>
          <Layer id="destino-punto" type="circle" paint={{ 'circle-radius': 11, 'circle-color': t.texto, 'circle-stroke-color': t.acento, 'circle-stroke-width': 4 }} />
        </GeoJSONSource>
      </Map>

      <View style={s.arriba} pointerEvents="box-none">
        <Pressable onPress={cambiar} style={[s.pastilla, { backgroundColor: t.panel, borderColor: prendido ? t.acento : t.linea }]} accessibilityRole="switch" accessibilityState={{ checked: prendido }} accessibilityLabel="Anotar mi recorrido">
          <View style={[s.punto, { backgroundColor: prendido ? t.acento : t.tenue }]} />
          <Text style={[LETRA.chica, { color: prendido ? t.texto : t.tenue, fontWeight: '700' }]}>{prendido ? 'Anotando' : 'Apagado'}</Text>
        </Pressable>
        <View style={[s.rangos, { backgroundColor: t.panel, borderColor: t.linea }]}>
          {RANGOS.map((r) => (
            <Pressable key={r.clave} onPress={() => setRango(r.clave)} style={[s.rango, rango === r.clave && { backgroundColor: t.acento }]} accessibilityRole="button" accessibilityState={{ selected: rango === r.clave }}>
              <Text style={[LETRA.chica, { color: rango === r.clave ? t.sobreAcento : t.texto, fontWeight: '700' }]}>{r.nombre}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Pressable
        onPress={ubicacion === 'sinPermiso' || ubicacion === 'gpsApagado' ? () => void activarUbicacion() : centrarEnMi}
        hitSlop={AREA_EXTRA} style={[s.vivo, { backgroundColor: t.panel, borderColor: ubicacion === 'ok' && !viejo ? t.acento : ubicacion === 'buscando' ? t.linea : t.mal }]}
        accessibilityRole="button"
      >
        <View style={[s.punto, { backgroundColor: ubicacion === 'ok' && !viejo ? t.acento : ubicacion === 'buscando' ? t.tenue : t.mal }]} />
        <Text style={[LETRA.chica, { color: t.texto, fontWeight: '700' }]} numberOfLines={1}>
          {ubicacion === 'sinPermiso' ? 'Ubicación sin permiso · Activar' : ubicacion === 'gpsApagado' ? 'GPS apagado · Prender'
            : !yo ? 'Buscando dónde estás…' : viejo ? `Sin señal · último ${haceCuanto(yo.en, reloj)}` : `Vos · ${haceCuanto(yo.en, reloj)}${yo.precision ? ` · ±${Math.round(yo.precision)} m` : ''}`}
        </Text>
      </Pressable>
      <View style={s.lado} pointerEvents="box-none">
        <Pressable onPress={centrarEnMi} disabled={!yo} style={[s.redondo, { backgroundColor: t.panel, borderColor: t.linea, opacity: yo ? 1 : 0.5 }]} accessibilityRole="button" accessibilityLabel="Centrar en mí"><Text style={[LETRA.titulo, { color: t.acento }]}>◎</Text></Pressable>
        <Pressable onPress={() => setIrA(true)} style={[s.redondo, { backgroundColor: t.panel, borderColor: t.linea }]} accessibilityRole="button" accessibilityLabel="Ir a un lugar"><Text style={[LETRA.titulo, { color: t.acento }]}>➤</Text></Pressable>
        <Pressable onPress={() => (yo ? setSitio({ lat: yo.lat, lon: yo.lon, aqui: true, titulo: 'Donde estás', sub: haceCuanto(yo.en, reloj) }) : avisar('Todavía no sé dónde estás'))} style={[s.redondo, { backgroundColor: t.panel, borderColor: t.linea }]} accessibilityRole="button" accessibilityLabel="Nota donde estás"><Text style={LETRA.titulo}>📝</Text></Pressable>
      </View>
      {aviso ? (
        <Pressable onPress={() => setAviso(null)} style={[s.aviso, { backgroundColor: t.panel, borderColor: t.linea }]} accessibilityRole="button" accessibilityLabel="Cerrar el aviso">
          <Text style={[LETRA.chica, { color: t.texto }]} numberOfLines={3}>{aviso}</Text>
        </Pressable>
      ) : null}

      {destino && !abierto ? (
        <View style={[s.globo, { backgroundColor: t.panel, borderColor: t.acento }]}>
          <View style={{ flex: 1 }}>
            <Text style={[LETRA.cuerpo, { color: t.texto, fontWeight: '700' }]} numberOfLines={1}>📍 {destino.nombre ?? (destino.buscando ? 'Buscando el nombre…' : 'Este punto')}</Text>
            <Text style={[LETRA.chica, { color: t.tenue }]} numberOfLines={2}>
              {!yo ? 'Sin tu ubicación: sin ruta' : destino.buscando && !destino.ruta ? 'Calculando la ruta…' : rutaDestino ? `${resumenRuta(rutaDestino, 'pie', reloj)}${destino.ruta ? '' : ' (estimado)'}` : ''}
            </Text>
          </View>
          <Pressable onPress={irAca} style={[s.irAca, { backgroundColor: t.acento }]} accessibilityRole="button" accessibilityLabel={`Ir a ${destino.nombre ?? 'este punto'}`}>
            <Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]}>Ir acá</Text>
          </Pressable>
          <Pressable onPress={() => { pedidoDestino.current++; setDestino(null) }} hitSlop={AREA_EXTRA} style={s.cerrarGlobo} accessibilityRole="button" accessibilityLabel="Sacar el destino">
            <Text style={[LETRA.titulo, { color: t.tenue }]}>✕</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={[s.hoja, { backgroundColor: t.panel, borderColor: t.linea, maxHeight: abierto ? alto * 0.55 : undefined }]}>
        <Pressable onPress={() => setAbierto((x) => !x)} style={s.cabeza} accessibilityRole="button" accessibilityLabel={abierto ? 'Cerrar la línea del día' : 'Ver la línea del día'}>
          <View style={[s.asa, { backgroundColor: t.linea }]} />
          <View style={s.filaResumen}>
            <Text style={[LETRA.cuerpo, { color: t.texto, fontWeight: '700', flex: 1 }]} numberOfLines={1}>{resumen}</Text>
            <Text style={[LETRA.cuerpo, { color: t.tenue }]}>{abierto ? '▾' : '▴'}</Text>
          </View>
        </Pressable>
        {datos && datos.sinUbicar >= 300 ? (
          <Pressable onPress={sinRecorrido} style={s.renglon} accessibilityRole="button">
            <Text style={[LETRA.chica, { color: t.acento }]}>🚶 {miles(datos.sinUbicar)} pasos sin recorrido · ¿por qué?</Text>
          </Pressable>
        ) : null}
        {abierto ? (
          <ScrollView contentContainerStyle={s.lista}>
            <View style={s.leyenda}>
              <Text style={[LETRA.chica, { color: t.acento }]}>━ a pie</Text>
              <Text style={[LETRA.chica, { color: t.ok }]}>━ paso firme</Text>
              <Text style={[LETRA.chica, { color: t.tenue }]}>┅ sin pasos</Text>
            </View>
            {datos?.momentos.length ? datos.momentos.slice(0, 200).map((x, i) => (
              <Pressable key={i} onPress={() => { if (x.tipo === 'parada') { ir(x); abrirParada(x, x.n) } else ir(x.a, x.b) }} style={[s.momento, { borderColor: t.linea }]} accessibilityRole="button">
                <Text style={LETRA.titulo}>{x.tipo === 'parada' ? '📍' : x.pasos ? '🚶' : '🚗'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[LETRA.cuerpo, { color: t.texto, fontWeight: '600' }]} numberOfLines={1}>
                    {x.tipo === 'parada' ? `${x.n}. ${x.lugar ?? 'Parada'}` : `${x.km} km${x.pasos ? ` · ${miles(x.pasos)} pasos` : ''}`}
                  </Text>
                  <Text style={[LETRA.chica, { color: t.tenue }]}>{rango === 'semana' || rango === 'mes' ? `${new Date(x.desde).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })} · ` : ''}{hora(x.desde)}–{hora(x.hasta)} · {dur(x.minutos)}</Text>
                </View>
                {x.tipo === 'parada' && !x.lugar ? (
                  <Pressable onPress={() => abrirParada(x, x.n)} style={s.nombrar} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel="Nombrar esta parada">
                    <Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>Nombrar</Text>
                  </Pressable>
                ) : null}
              </Pressable>
            )) : <Text style={[LETRA.chica, { color: t.tenue }]}>{prendido ? 'Todavía nada.' : 'Sin recorrido.'}</Text>}
            <Text style={[LETRA.chica, { color: t.tenue }]}>Tocá el mapa para ir a un punto; mantenelo apretado para marcar un lugar.</Text>
            <Pressable onPress={() => void sincronizar(c).then(traer)} style={s.renglon} accessibilityRole="button"><Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>↻ Actualizar</Text></Pressable>
          </ScrollView>
        ) : null}
      </View>

      <MarcarLugar c={c} lugar={marcar} cerrar={(ok) => { setMarcar(null); if (ok) { void traerLugares(); void traer() } }} />
      <HojaLugar c={c} sitio={sitio} yo={yo} lugares={lugares} avisar={avisar} nuevoLugar={setMarcar} cerrar={(cambio) => { setSitio(null); if (cambio) { void traerLugares(); void traer() } }} />
      <IrA visible={irA} yo={yo} lugares={lugares} cerrar={() => setIrA(false)} elegir={(x) => { setIrA(false); void elegirDestino(x, x.titulo, x.sub ?? null) }} />
    </View>
  )
}

/** Marcar un lugar (casa, trabajo, una empresa…): queda como lugar tuyo en Deprocast, con su tipo. */
function MarcarLugar({ c, lugar, cerrar }: { c: Credenciales; lugar: { lat: number; lon: number; sugerido?: string; nombre?: string } | null; cerrar: (ok: boolean) => void }) {
  const t = useTema()
  const [nombre, setNombre] = useState('')
  const [tipo, setTipo] = useState<TipoLugar>('otro')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { setNombre(lugar?.nombre ?? ''); setTipo('otro'); setError(null) }, [lugar])
  const guardar = async () => {
    if (!lugar) return
    const n = nombre.trim() || TIPOS.find((x) => x.clave === tipo)!.nombre
    try { await marcarLugar(c, { nombre: n, lat: lugar.lat, lon: lugar.lon, tipo }); cerrar(true) } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  return (
    <Modal visible={!!lugar} transparent animationType="slide" onRequestClose={() => cerrar(false)}>
      <Pressable style={s.velo} onPress={() => cerrar(false)} />
      <View style={[s.sobre, { backgroundColor: t.panel, borderColor: t.linea }]}>
        <Text style={[LETRA.titulo, { color: t.texto, fontWeight: '700' }]}>Marcar este lugar</Text>
        {lugar?.sugerido ? <Text style={[LETRA.chica, { color: t.tenue }]}>{lugar.sugerido}</Text> : null}
        <View style={s.tipos}>
          {TIPOS.map((x) => (
            <Pressable key={x.clave} onPress={() => setTipo(x.clave)} style={[s.tipo, { borderColor: tipo === x.clave ? t.acento : t.linea, backgroundColor: tipo === x.clave ? t.fondo : 'transparent' }]} accessibilityRole="radio" accessibilityState={{ selected: tipo === x.clave }}>
              <Text style={[LETRA.chica, { color: tipo === x.clave ? t.acento : t.texto, fontWeight: '700' }]}>{x.icono} {x.nombre}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput value={nombre} onChangeText={setNombre} placeholder="Nombre (opcional): «lo de Ana», «Mercadona»…" placeholderTextColor={t.tenue} style={[s.campo, { color: t.texto, borderColor: t.linea }]} />
        {error ? <Text style={[LETRA.chica, { color: t.mal }]}>{error}</Text> : null}
        <Pressable onPress={guardar} style={[s.guardar, { backgroundColor: t.acento }]} accessibilityRole="button">
          <Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]}>Guardar</Text>
        </Pressable>
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  raiz: { flex: 1 },
  mapa: { flex: 1 },
  icono: { textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4 },
  arriba: { position: 'absolute', top: ESP(3), left: ESP(3), right: ESP(3), flexDirection: 'row', alignItems: 'center', gap: ESP(2) },
  pastilla: { minHeight: TOQUE - ESP(1), flexDirection: 'row', alignItems: 'center', gap: ESP(2), borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(3), elevation: 3 },
  punto: { width: ESP(2) + 2, height: ESP(2) + 2, borderRadius: ESP(2) },
  rangos: { marginLeft: 'auto', flexDirection: 'row', borderWidth: 1, borderRadius: 999, padding: ESP(1), elevation: 3 },
  rango: { minHeight: TOQUE - ESP(3), minWidth: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 999, paddingHorizontal: ESP(2) },
  vivo: { position: 'absolute', top: ESP(15), left: ESP(3), maxWidth: '80%', minHeight: TOQUE - ESP(2), flexDirection: 'row', alignItems: 'center', gap: ESP(2), borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(3), elevation: 3 },
  lado: { position: 'absolute', right: ESP(3), top: ESP(28), gap: ESP(2) },
  redondo: { minHeight: TOQUE, width: TOQUE + ESP(1), height: TOQUE + ESP(1), borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center', elevation: 3 },
  aviso: { position: 'absolute', top: ESP(28), left: ESP(3), right: ESP(17), minHeight: TOQUE, justifyContent: 'center', borderWidth: 1, borderRadius: 12, padding: ESP(3), elevation: 3 },
  hoja: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: 1, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: ESP(4), paddingBottom: ESP(2), elevation: 8 },
  cabeza: { minHeight: TOQUE + ESP(2), justifyContent: 'center', gap: ESP(2), paddingTop: ESP(2) },
  asa: { alignSelf: 'center', width: ESP(10), height: ESP(1), borderRadius: ESP(1) },
  filaResumen: { flexDirection: 'row', alignItems: 'center', gap: ESP(2) },
  renglon: { minHeight: TOQUE, justifyContent: 'center' },
  lista: { gap: ESP(1), paddingBottom: ESP(4) },
  leyenda: { flexDirection: 'row', gap: ESP(4), paddingBottom: ESP(2) },
  momento: { minHeight: TOQUE + ESP(2), flexDirection: 'row', alignItems: 'center', gap: ESP(3), borderBottomWidth: 1, paddingVertical: ESP(2) },
  nombrar: { paddingHorizontal: ESP(2) },
  globo: { position: 'absolute', left: ESP(3), right: ESP(3), bottom: ESP(30), minHeight: TOQUE + ESP(4), flexDirection: 'row', alignItems: 'center', gap: ESP(2), borderWidth: 1, borderRadius: 16, paddingLeft: ESP(4), paddingRight: ESP(2), paddingVertical: ESP(2), elevation: 6 },
  irAca: { minHeight: TOQUE, justifyContent: 'center', borderRadius: 12, paddingHorizontal: ESP(4) },
  cerrarGlobo: { minHeight: TOQUE, minWidth: ESP(8), alignItems: 'center', justifyContent: 'center' },
  velo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sobre: { borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, padding: ESP(5), gap: ESP(3), paddingBottom: ESP(9) },
  tipos: { flexDirection: 'row', flexWrap: 'wrap', gap: ESP(2) },
  tipo: { minHeight: TOQUE, justifyContent: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(3) },
  campo: { ...LETRA.cuerpo, minHeight: TOQUE, borderWidth: 1, borderRadius: 10, paddingHorizontal: ESP(3) },
  guardar: { minHeight: TOQUE + ESP(2), justifyContent: 'center', alignItems: 'center', borderRadius: 12 },
})
