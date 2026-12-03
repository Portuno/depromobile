/**
 * La hoja de un lugar del mapa (Mobile 2.19, Fragua #371 y #372): una parada del recorrido, un lugar tuyo, donde estás
 * ahora o una zona privada.
 * - Nombrar la parada: si es un lugar tuyo, lo dice; si no, propone los tuyos de cerca (el más cercano primero) y uno
 *   nuevo con el nombre de la calle. El nombre queda para las próximas veces.
 * - Ir: a pie, en bici, en auto o en bus, con el tiempo estimado y la llegada; abre la navegación de la app de mapas
 *   del teléfono (el bus muestra las líneas de la zona).
 * - Una nota atada al lugar (escrita o dictada con el micrófono del teclado): queda en el corpus con el lugar y la hora,
 *   y acá abajo se ve lo que anotaste cerca.
 * - Zona privada: no registrar el recorrido acá (200 m). Las zonas se ven grises en el mapa; tocándolas, se sacan.
 *
 * Mobile 2.21 (Fragua #376): «Ir a…» busca mientras escribís (Photon, de OpenStreetMap, lo de cerca primero; de
 * respaldo el geocodificador del teléfono) y dice por qué no encuentra: sin conexión o sin resultados para eso.
 * Elegir un resultado lo deja como destino en el mapa, igual que tocar un punto.
 */
import { useEffect, useRef, useState } from 'react'
import { Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { cambiarPrivacidad, marcarLugar, traerNotasCerca, type Credenciales, type LugarPropio, type NotaLugar, type ParadaMapa, type ZonaPrivada } from '../api'
import { encolarEvento } from '../almacen'
import { cercanos, estimado, leerEncontrados, metros, MODOS, nombreDeRasgo, urlBuscar, urlNavegar, urlNombre, type Encontrado, type Ruta } from '../logica/mapa'
import { sincronizar } from '../sincronizar'
import { useAltoTeclado } from '../teclado'
import { AREA_EXTRA, ESP, LETRA, TOQUE, useTema } from '../tema'

export type Sitio = { lat: number; lon: number; titulo: string; sub?: string; parada?: ParadaMapa; lugar?: LugarPropio; zona?: ZonaPrivada; aqui?: boolean; ruta?: Ruta | null }

/** El nombre de un punto: OpenStreetMap (Photon) y, si no contesta, el geocodificador del teléfono. */
export async function nombrar(p: { lat: number; lon: number }): Promise<string | null> {
  try {
    const r = await fetch(urlNombre(p))
    if (r.ok) { const f = ((await r.json()) as { features?: unknown[] })?.features?.[0]; const n = f ? nombreDeRasgo(f as never) : null; if (n) return n.nombre }
  } catch { /* sin red: el del teléfono */ }
  try {
    const L = await import('expo-location')
    const r = (await L.reverseGeocodeAsync({ latitude: p.lat, longitude: p.lon }))[0]
    return (r?.name && !/^\d+$/.test(r.name) ? r.name : [r?.street, r?.streetNumber].filter(Boolean).join(' ')) || null
  } catch { return null }
}

/** Buscar un lugar o una dirección: la lista y, si no se pudo buscar, por qué. */
export async function buscarLugares(q: string, cerca: { lat: number; lon: number } | null): Promise<{ lista: Encontrado[]; error: string | null }> {
  let error: string | null = null
  try {
    const r = await fetch(urlBuscar(q, cerca))
    if (!r.ok) throw new Error(`el buscador respondió ${r.status}`)
    return { lista: leerEncontrados(await r.json(), cerca), error: null }
  } catch (e) { error = e instanceof Error ? e.message : String(e) }
  try {
    const L = await import('expo-location')
    const xs = await L.geocodeAsync(q.trim())
    if (xs.length) return { lista: xs.slice(0, 5).map((x) => ({ nombre: q.trim(), sub: null, lat: x.latitude, lon: x.longitude, metros: cerca ? Math.round(metros(cerca, { lat: x.latitude, lon: x.longitude })) : null })), error: null }
  } catch { /* tampoco */ }
  return { lista: [], error }
}

const hora = (ms: number) => new Date(ms).toTimeString().slice(0, 5)
const dist = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`)

export function HojaLugar({ c, sitio, yo, lugares, cerrar, avisar, nuevoLugar }: {
  c: Credenciales; sitio: Sitio | null; yo: { lat: number; lon: number } | null; lugares: LugarPropio[]
  cerrar: (cambio: boolean) => void; avisar: (t: string) => void; nuevoLugar: (l: { lat: number; lon: number; nombre?: string; sugerido?: string }) => void
}) {
  const t = useTema()
  const teclado = useAltoTeclado()
  const [nota, setNota] = useState('')
  const [notas, setNotas] = useState<NotaLugar[] | null>(null)
  useEffect(() => {
    setNota(''); setNotas(null)
    if (sitio && !sitio.zona) void traerNotasCerca(c, sitio.lat, sitio.lon).then((r) => setNotas(r.notas)).catch(() => setNotas([]))
  }, [sitio, c])
  if (!sitio) return null

  const nombre = sitio.lugar?.nombre ?? sitio.parada?.lugar ?? null
  const propuestos = sitio.parada && !sitio.parada.lugar ? cercanos(lugares, sitio, 6) : []

  const esEste = (l: LugarPropio & { metros: number }) => Alert.alert(`¿Es «${l.nombre}»?`, `Está a ${dist(l.metros)}: queda en esta parada y se reconoce las próximas veces.`, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Sí, es acá', onPress: () => void marcarLugar(c, { nombre: l.nombre, lat: sitio.lat, lon: sitio.lon, tipo: l.tipo ?? 'otro' }).then(() => { avisar(`Parada: ${l.nombre}`); cerrar(true) }).catch((e) => avisar(e instanceof Error ? e.message : String(e))) },
  ])
  const nuevo = async () => {
    const sugerido = (await nombrar(sitio)) ?? undefined
    cerrar(false)
    nuevoLugar({ lat: sitio.lat, lon: sitio.lon, nombre: sugerido, sugerido: sugerido ? `Cerca de ${sugerido}` : undefined })
  }
  const guardarNota = async () => {
    const x = nota.trim()
    if (!x) return
    await encolarEvento('nota', { texto: x, lat: sitio.lat, lon: sitio.lon, en: Date.now(), lugar: nombre })
    void sincronizar(c)
    avisar(`Nota en ${nombre ?? 'este lugar'}`)
    cerrar(false)
  }
  const privada = () => Alert.alert('¿Zona privada acá?', 'El recorrido deja de registrarse 200 m a la redonda.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Sí', onPress: () => void cambiarPrivacidad(c, { que: 'zona', nombre: nombre ?? 'Zona', lat: sitio.lat, lon: sitio.lon, radio: 200 }).then(() => { avisar('Zona privada'); cerrar(true) }).catch((e) => avisar(e instanceof Error ? e.message : String(e))) },
  ])
  const sacarZona = () => sitio.zona && void cambiarPrivacidad(c, { que: 'quitar_zona', nombre: sitio.zona.nombre }).then(() => { avisar('Zona sacada'); cerrar(true) }).catch((e) => avisar(e instanceof Error ? e.message : String(e)))

  return (
    <Modal visible transparent animationType="slide" onRequestClose={() => cerrar(false)}>
      <Pressable style={s.velo} onPress={() => cerrar(false)} accessibilityLabel="Cerrar" />
      <View style={[s.hoja, { backgroundColor: t.panel, borderColor: t.linea, marginBottom: teclado }]}>
        <ScrollView contentContainerStyle={s.contenido} keyboardShouldPersistTaps="handled">
          <Text style={[LETRA.titulo, { color: t.texto, fontWeight: '700' }]}>{sitio.titulo}</Text>
          {sitio.sub ? <Text style={[LETRA.chica, { color: t.tenue }]}>{sitio.sub}</Text> : null}

          {sitio.zona ? (
            <>
              <Text style={[LETRA.cuerpo, { color: t.texto }]}>🔒 No se registra el recorrido {sitio.zona.radio} m a la redonda.</Text>
              <Pressable onPress={sacarZona} style={[s.boton, { borderColor: t.mal }]} accessibilityRole="button"><Text style={[LETRA.cuerpo, { color: t.mal, fontWeight: '700' }]}>Sacar la zona</Text></Pressable>
            </>
          ) : (
            <>
              {sitio.parada ? (
                sitio.parada.lugar ? (
                  <Text style={[LETRA.cuerpo, { color: t.ok, fontWeight: '700' }]}>✓ Es «{sitio.parada.lugar}»</Text>
                ) : (
                  <>
                    <Text style={[LETRA.chica, s.seccion, { color: t.tenue }]}>¿QUÉ LUGAR ES?</Text>
                    <View style={s.chips}>
                      {propuestos.map((l, i) => (
                        <Pressable key={l.id} onPress={() => esEste(l)} hitSlop={AREA_EXTRA} style={[s.chip, { borderColor: i === 0 && l.metros <= 400 ? t.acento : t.linea }]} accessibilityRole="button">
                          <Text style={[LETRA.chica, { color: i === 0 && l.metros <= 400 ? t.acento : t.texto, fontWeight: '700' }]}>{i === 0 && l.metros <= 400 ? '¿' : ''}{l.nombre}{i === 0 && l.metros <= 400 ? '?' : ''} · {dist(l.metros)}</Text>
                        </Pressable>
                      ))}
                      <Pressable onPress={() => void nuevo()} hitSlop={AREA_EXTRA} style={[s.chip, { borderColor: t.acento, backgroundColor: t.acento }]} accessibilityRole="button">
                        <Text style={[LETRA.chica, { color: t.sobreAcento, fontWeight: '700' }]}>＋ Nuevo lugar</Text>
                      </Pressable>
                    </View>
                  </>
                )
              ) : null}

              {!sitio.aqui ? (
                <>
                  <Text style={[LETRA.chica, s.seccion, { color: t.tenue }]}>IR{yo ? '' : ' · sin tu ubicación, sin estimado'}</Text>
                  <View style={s.modos}>
                    {MODOS.map((m) => {
                      const e = m.clave === 'pie' && sitio.ruta ? { minutos: sitio.ruta.minutos, llegada: new Date(Date.now() + sitio.ruta.minutos * 60_000).toTimeString().slice(0, 5) } : yo ? estimado(yo, sitio, m.clave) : null
                      return (
                        <Pressable key={m.clave} onPress={() => void Linking.openURL(urlNavegar(sitio, m.clave)).catch(() => avisar('No pude abrir los mapas'))} style={({ pressed }) => [s.modo, { borderColor: t.linea, backgroundColor: pressed ? t.linea : t.fondo }]} accessibilityRole="link" accessibilityLabel={`${m.nombre}${e ? `, ${e.minutos} minutos` : ''}`}>
                          <Text style={LETRA.titulo}>{m.icono}</Text>
                          <Text style={[LETRA.chica, { color: t.texto, fontWeight: '700' }]}>{e ? `${e.minutos} min` : m.nombre}</Text>
                          {e ? <Text style={[LETRA.chica, { color: t.tenue }]}>{e.llegada}</Text> : null}
                        </Pressable>
                      )
                    })}
                  </View>
                </>
              ) : null}

              <Text style={[LETRA.chica, s.seccion, { color: t.tenue }]}>NOTA ACÁ</Text>
              <TextInput value={nota} onChangeText={setNota} multiline placeholder="Escribila o dictala con el micrófono del teclado" placeholderTextColor={t.tenue} keyboardAppearance="dark" style={[s.campo, { color: t.texto, borderColor: t.linea }]} />
              {nota.trim() ? (
                <Pressable onPress={() => void guardarNota()} style={[s.boton, { backgroundColor: t.acento, borderColor: t.acento }]} accessibilityRole="button">
                  <Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]}>Guardar nota</Text>
                </Pressable>
              ) : null}
              {notas?.length ? notas.slice(0, 8).map((n) => (
                <View key={n.id} style={[s.nota, { borderColor: t.linea }]}>
                  <Text style={[LETRA.chica, { color: t.tenue }]}>{n.fecha ?? ''} · {hora(n.en)}</Text>
                  <Text style={[LETRA.cuerpo, { color: t.texto }]} numberOfLines={4}>{n.texto}</Text>
                </View>
              )) : null}

              <Pressable onPress={privada} style={[s.boton, { borderColor: t.linea }]} accessibilityRole="button">
                <Text style={[LETRA.cuerpo, { color: t.tenue }]}>🔒 Zona privada acá</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
  )
}

/** Ir a un lugar tuyo o a una dirección (Fragua #372 y #376): busca mientras escribís y dice por qué no encuentra. */
export function IrA({ visible, yo, lugares, elegir, cerrar }: { visible: boolean; yo: { lat: number; lon: number } | null; lugares: LugarPropio[]; elegir: (s: Sitio) => void; cerrar: () => void }) {
  const t = useTema()
  const teclado = useAltoTeclado()
  const [q, setQ] = useState('')
  const [res, setRes] = useState<{ q: string; lista: Encontrado[]; error: string | null } | null>(null)
  const [buscando, setBuscando] = useState(false)
  const pedido = useRef(0)
  useEffect(() => { if (visible) { setQ(''); setRes(null) } }, [visible])
  const buscar = async (x: string) => {
    const n = ++pedido.current
    setBuscando(true)
    const r = await buscarLugares(x, yo)
    if (n !== pedido.current) return
    setRes({ q: x, ...r }); setBuscando(false)
  }
  // Mientras escribe (desde 3 letras, medio segundo después de la última).
  useEffect(() => {
    const x = q.trim()
    if (x.length < 3) { pedido.current++; setRes(null); setBuscando(false); return }
    const h = setTimeout(() => void buscar(x), 450)
    return () => clearTimeout(h)
  }, [q]) // eslint-disable-line react-hooks/exhaustive-deps
  const lista = yo ? cercanos(lugares, yo, 40) : lugares.map((l) => ({ ...l, metros: -1 }))
  const filtrados = q.trim() ? lista.filter((l) => l.nombre.toLowerCase().includes(q.trim().toLowerCase())) : lista
  const nada = res && !res.lista.length
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={cerrar}>
      <Pressable style={s.velo} onPress={cerrar} accessibilityLabel="Cerrar" />
      <View style={[s.hoja, { backgroundColor: t.panel, borderColor: t.linea, marginBottom: teclado }]}>
        <ScrollView contentContainerStyle={s.contenido} keyboardShouldPersistTaps="handled">
          <Text style={[LETRA.titulo, { color: t.texto, fontWeight: '700' }]}>➤ Ir a…</Text>
          <Text style={[LETRA.chica, { color: t.tenue }]}>O tocá el mapa donde quieras ir.</Text>
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => q.trim() && void buscar(q.trim())} returnKeyType="search" placeholder="Un lugar tuyo, un sitio o una dirección" placeholderTextColor={t.tenue} keyboardAppearance="dark" style={[s.campo, { color: t.texto, borderColor: t.linea, minHeight: TOQUE }]} />
          {buscando ? <Text style={[LETRA.chica, { color: t.tenue }]}>Buscando «{q.trim()}»…</Text> : null}
          {!buscando && res?.error ? <Text style={[LETRA.chica, { color: t.mal }]}>No pude buscar: {res.error}. ¿Hay conexión?</Text> : null}
          {!buscando && nada && !res?.error ? <Text style={[LETRA.chica, { color: t.mal }]}>Nada para «{res!.q}». Probá con la calle y la ciudad, o abrilo en Google Maps.</Text> : null}
          {!buscando && nada ? (
            <View style={s.modos}>
              {MODOS.map((m) => (
                <Pressable key={m.clave} onPress={() => void Linking.openURL(urlNavegar(res!.q, m.clave))} style={[s.modo, { borderColor: t.linea }]} accessibilityRole="link" accessibilityLabel={`${m.nombre} en Google Maps`}>
                  <Text style={LETRA.titulo}>{m.icono}</Text>
                  <Text style={[LETRA.chica, { color: t.texto, fontWeight: '700' }]}>{m.nombre}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {filtrados.length ? <Text style={[LETRA.chica, s.seccion, { color: t.tenue }]}>TUS LUGARES</Text> : null}
          {filtrados.slice(0, q.trim() ? 8 : 30).map((l) => (
            <Pressable key={l.id} onPress={() => elegir({ lat: l.lat, lon: l.lon, titulo: l.nombre, lugar: l })} style={[s.fila, { borderColor: t.linea }]} accessibilityRole="button">
              <Text style={[LETRA.cuerpo, { color: t.texto, flex: 1 }]} numberOfLines={1}>{l.nombre}</Text>
              {l.metros >= 0 ? <Text style={[LETRA.chica, { color: t.tenue }]}>{dist(l.metros)}</Text> : null}
            </Pressable>
          ))}
          {res?.lista.length ? <Text style={[LETRA.chica, s.seccion, { color: t.tenue }]}>EN EL MAPA</Text> : null}
          {res?.lista.map((x, i) => (
            <Pressable key={`${x.lat},${x.lon},${i}`} onPress={() => elegir({ lat: x.lat, lon: x.lon, titulo: x.nombre, sub: x.sub ?? undefined })} style={[s.fila, { borderColor: t.linea }]} accessibilityRole="button">
              <View style={{ flex: 1 }}>
                <Text style={[LETRA.cuerpo, { color: t.texto }]} numberOfLines={1}>{x.nombre}</Text>
                {x.sub ? <Text style={[LETRA.chica, { color: t.tenue }]} numberOfLines={1}>{x.sub}</Text> : null}
              </View>
              {x.metros != null ? <Text style={[LETRA.chica, { color: t.tenue }]}>{dist(x.metros)}</Text> : null}
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  velo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  hoja: { maxHeight: '85%', borderTopLeftRadius: 16, borderTopRightRadius: 16, borderWidth: 1 },
  contenido: { padding: ESP(5), gap: ESP(3), paddingBottom: ESP(9) },
  seccion: { letterSpacing: 1, marginTop: ESP(2) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: ESP(2) },
  chip: { minHeight: TOQUE - ESP(2), justifyContent: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(3) },
  modos: { flexDirection: 'row', gap: ESP(2) },
  modo: { flex: 1, minHeight: TOQUE * 2, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: ESP(1) },
  campo: { ...LETRA.cuerpo, minHeight: TOQUE * 2, maxHeight: 160, borderWidth: 1, borderRadius: 12, paddingHorizontal: ESP(3), textAlignVertical: 'top' },
  boton: { minHeight: TOQUE + ESP(2), justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderRadius: 12 },
  nota: { borderLeftWidth: 2, paddingLeft: ESP(3), gap: ESP(1) },
  fila: { minHeight: TOQUE, flexDirection: 'row', alignItems: 'center', gap: ESP(2), borderBottomWidth: 1, paddingVertical: ESP(1) },
})
