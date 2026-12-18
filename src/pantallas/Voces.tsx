/**
 * Voces (Fragua #459 y #458).
 * - Tu voz: se enseña una vez, diciendo cinco frases. En la nube queda solo la huella (unos números), no el audio. Con
 *   ella, cada grabación sale marcada como tuya o no: lo que no es tuyo no entra como pieza tuya ni va solo al chat.
 * - Una voz por agente: la del teléfono, la de la nube (WhatsApp y Telegram), velocidad, tono y si lee las citas. Se
 *   prueba antes de asignar y queda en la nube; la llamada y lo que se lee en voz alta usan la del agente.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useAudioStream, type AudioStreamBuffer } from 'expo-audio'
import { File, Paths } from 'expo-file-system'
import { asignarVoz, ensenarFrase, olvidarVozPropia, probarVozNube, traerVoces, traerVozPropia, type Credenciales, type TarjetaVoz, type VozAgente, type VozPropia } from '../api'
import { useEscuchaGlobal } from '../escuchaGlobal'
import { tocar } from '../reproductor'
import { guardarVoces, probarVoz, vocesDelTelefono } from '../voz'
import { AREA_EXTRA, ESP, LETRA, TOQUE, useTema } from '../tema'

const FRASES = [
  'Hoy quiero pensar en voz alta lo que tengo pendiente.',
  'Mastropiero, anotá esto para mañana a la mañana.',
  'El cuadro de la izquierda tiene más luz que el de la derecha.',
  'Si te digo silencio, es que me estás pisando.',
  'Uno, dos, tres, cuatro, cinco, seis, siete, ocho, nueve, diez.',
]
const fecha = (ms: number) => new Date(ms).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })

/** base64 → bytes (para guardar el mp3 de prueba de la nube). */
function bytesDe(b64: string): Uint8Array {
  const tabla = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const limpio = b64.replace(/[^A-Za-z0-9+/]/g, '')
  const out = new Uint8Array(Math.floor((limpio.length * 3) / 4))
  let o = 0
  for (let i = 0; i < limpio.length; i += 4) {
    const n = [0, 1, 2, 3].map((k) => tabla.indexOf(limpio[i + k] ?? 'A'))
    const v = (n[0] << 18) | (n[1] << 12) | (n[2] << 6) | n[3]
    if (o < out.length) out[o++] = (v >> 16) & 255
    if (o < out.length && i + 2 < limpio.length) out[o++] = (v >> 8) & 255
    if (o < out.length && i + 3 < limpio.length) out[o++] = v & 255
  }
  return out
}

export function Voces({ c, avisar }: { c: Credenciales; avisar: (m: string) => void }) {
  const t = useTema()
  const [propia, setPropia] = useState<VozPropia | null>(null)
  const [agentes, setAgentes] = useState<TarjetaVoz[] | null>(null)
  const [nube, setNube] = useState<Record<string, string>>({})
  const [telefono, setTelefono] = useState<{ id: string; nombre: string; idioma: string }[]>([])
  const [error, setError] = useState<string | null>(null)
  const [ensenar, setEnsenar] = useState(false)
  const [eligiendo, setEligiendo] = useState<TarjetaVoz | null>(null)

  const traer = useCallback(async () => {
    try {
      const [p, v] = await Promise.all([traerVozPropia(c), traerVoces(c)])
      setPropia(p); setAgentes(v.agentes); setNube(v.nube); setError(null)
      guardarVoces(Object.fromEntries(v.agentes.map((a) => [a.clave, a.voz])))
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }, [c])
  useEffect(() => { void traer(); void vocesDelTelefono().then(setTelefono) }, [traer])

  const cambiar = async (a: TarjetaVoz, v: Partial<VozAgente>) => {
    try {
      const r = await asignarVoz(c, a.clave, v)
      setAgentes((xs) => { const nuevos = (xs ?? []).map((x) => (x.clave === a.clave ? { ...x, voz: r.voz } : x)); guardarVoces(Object.fromEntries(nuevos.map((x) => [x.clave, x.voz]))); return nuevos })
      setEligiendo((e) => (e?.clave === a.clave ? { ...e, voz: r.voz } : e))
    } catch (e) { avisar(e instanceof Error ? e.message : String(e)) }
  }

  return (
    <ScrollView style={{ backgroundColor: t.fondo }} contentContainerStyle={s.raiz}>
      <Text style={[LETRA.chica, s.sub, { color: t.tenue }]}>TU VOZ</Text>
      <View style={[s.tarjeta, { borderColor: t.linea }]}>
        <Text style={[LETRA.titulo, { color: propia?.sabe ? t.acento : t.texto, fontWeight: '700' }]}>{!propia ? '…' : propia.sabe ? 'Te reconoce' : 'Sin aprender'}</Text>
        {propia?.sabe && propia.en ? <Text style={[LETRA.chica, { color: t.tenue }]}>{propia.frases} frases · {fecha(propia.en)}</Text> : null}
        <Text style={[LETRA.chica, { color: t.tenue }]}>Reconoce tu voz por cómo suena. No crea cuentas ni perfiles de otras personas.</Text>
        <View style={s.fila}>
          <Pressable onPress={() => setEnsenar(true)} style={[s.boton, { backgroundColor: t.acento }]} accessibilityRole="button">
            <Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]}>{propia?.sabe ? 'Volver a enseñar' : 'Enseñar mi voz'}</Text>
          </Pressable>
          {propia?.sabe ? (
            <Pressable onPress={async () => { try { setPropia(await olvidarVozPropia(c)) } catch (e) { avisar(e instanceof Error ? e.message : String(e)) } }} style={s.boton} accessibilityRole="button">
              <Text style={[LETRA.cuerpo, { color: t.mal }]}>Olvidar</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <Text style={[LETRA.chica, s.sub, { color: t.tenue }]}>VOCES DE LOS AGENTES</Text>
      {error ? <Text style={[LETRA.chica, { color: t.mal }]}>{error}</Text> : null}
      {!agentes && !error ? <ActivityIndicator color={t.acento} /> : null}
      {(agentes ?? []).map((a) => (
        <Pressable key={a.clave} onPress={() => setEligiendo(a)} style={[s.tarjeta, s.toque, { borderColor: t.linea }]} accessibilityRole="button" accessibilityLabel={`La voz de ${a.nombre}`}>
          <View style={s.fila}>
            <Text style={[LETRA.cuerpo, { color: t.texto, fontWeight: '700', flex: 1 }]} numberOfLines={1}>{a.nombre}</Text>
            <Text style={[LETRA.chica, { color: t.tenue }]}>{a.hoy}</Text>
          </View>
          <Text style={[LETRA.chica, { color: t.tenue }]} numberOfLines={2}>{a.para}</Text>
          <Text style={[LETRA.chica, { color: t.texto }]} numberOfLines={3}>{`Entra: ${a.input}\nHace: ${a.proceso}\nSale: ${a.output}`}</Text>
          <Text style={[LETRA.chica, { color: t.acento }]} numberOfLines={1}>{resumenVoz(a.voz, telefono, nube)}</Text>
        </Pressable>
      ))}

      <EnsenarVoz c={c} visible={ensenar} cerrar={(p) => { setEnsenar(false); if (p) setPropia(p) }} />
      <ElegirVoz c={c} a={eligiendo} telefono={telefono} nube={nube} cambiar={cambiar} cerrar={() => setEligiendo(null)} avisar={avisar} />
    </ScrollView>
  )
}

function resumenVoz(v: VozAgente, tel: { id: string; nombre: string }[], nube: Record<string, string>): string {
  const t = v.telefono ? tel.find((x) => x.id === v.telefono)?.nombre ?? v.telefono : 'la del teléfono'
  return [t, v.nube ? `nube: ${nube[v.nube] ?? v.nube}` : null, `${v.velocidad.toFixed(1)}×`, v.citas ? 'lee citas' : null].filter(Boolean).join(' · ')
}

/** Elegir la voz de un agente: del teléfono, de la nube, velocidad, tono y citas. Cada cambio se guarda en la nube. */
function ElegirVoz({ c, a, telefono, nube, cambiar, cerrar, avisar }: { c: Credenciales; a: TarjetaVoz | null; telefono: { id: string; nombre: string; idioma: string }[]; nube: Record<string, string>; cambiar: (a: TarjetaVoz, v: Partial<VozAgente>) => Promise<void>; cerrar: () => void; avisar: (m: string) => void }) {
  const t = useTema()
  const [probando, setProbando] = useState<string | null>(null)
  if (!a) return null
  const v = a.voz
  const prueba = `Hola, soy ${a.nombre.split(',')[0]}. Así te voy a hablar.`
  const probarNube = async (id: string) => {
    setProbando(id)
    try {
      const r = await probarVozNube(c, id, prueba)
      const f = new File(Paths.cache, `prueba-voz-${id}.mp3`)
      if (f.exists) f.delete()
      f.create()
      f.writeSync(bytesDe(r.audio))
      tocar(`prueba-${id}-${Date.now()}`, f.uri)
    } catch (e) { avisar(e instanceof Error ? e.message : String(e)) } finally { setProbando(null) }
  }
  const paso = (k: 'velocidad' | 'tono', d: number) => cambiar(a, { [k]: Math.round(Math.min(2, Math.max(0.5, v[k] + d)) * 10) / 10 })
  return (
    <Modal visible transparent animationType="slide" onRequestClose={cerrar}>
      <Pressable style={s.velo} onPress={cerrar} />
      <View style={[s.hoja, { backgroundColor: t.panel, borderColor: t.linea }]}>
        <ScrollView contentContainerStyle={s.hojaCuerpo}>
          <Text style={[LETRA.titulo, { color: t.texto, fontWeight: '700' }]} numberOfLines={1}>{a.nombre}</Text>
          <Text style={[LETRA.chica, s.sub, { color: t.tenue }]}>EN EL TELÉFONO</Text>
          {[{ id: '', nombre: 'La del teléfono', idioma: 'es-AR' }, ...telefono].map((x) => {
            const elegida = (v.telefono ?? '') === x.id
            return (
              <View key={x.id || 'defecto'} style={s.fila}>
                <Pressable onPress={() => cambiar(a, { telefono: x.id || null, idioma: x.idioma })} style={[s.opcion, { borderColor: elegida ? t.acento : t.linea, flex: 1 }]} accessibilityRole="radio" accessibilityState={{ selected: elegida }}>
                  <Text style={[LETRA.cuerpo, { color: elegida ? t.acento : t.texto }]} numberOfLines={1}>{x.nombre}</Text>
                  <Text style={[LETRA.chica, { color: t.tenue }]}>{x.idioma}</Text>
                </Pressable>
                <Pressable onPress={() => probarVoz({ ...v, telefono: x.id || null, idioma: x.idioma }, prueba)} style={s.probar} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel={`Probar ${x.nombre}`}>
                  <Text style={[LETRA.cuerpo, { color: t.acento, fontWeight: '700' }]}>▶</Text>
                </Pressable>
              </View>
            )
          })}
          <Text style={[LETRA.chica, s.sub, { color: t.tenue }]}>EN LA NUBE · WHATSAPP Y TELEGRAM</Text>
          {Object.entries(nube).map(([id, nombre]) => {
            const elegida = v.nube === id
            return (
              <View key={id} style={s.fila}>
                <Pressable onPress={() => cambiar(a, { nube: elegida ? '' : id })} style={[s.opcion, { borderColor: elegida ? t.acento : t.linea, flex: 1 }]} accessibilityRole="radio" accessibilityState={{ selected: elegida }}>
                  <Text style={[LETRA.cuerpo, { color: elegida ? t.acento : t.texto }]}>{nombre}</Text>
                </Pressable>
                <Pressable onPress={() => probarNube(id)} style={s.probar} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel={`Probar ${nombre}`}>
                  {probando === id ? <ActivityIndicator color={t.acento} /> : <Text style={[LETRA.cuerpo, { color: t.acento, fontWeight: '700' }]}>▶</Text>}
                </Pressable>
              </View>
            )
          })}
          {([['velocidad', 'Velocidad'], ['tono', 'Tono']] as const).map(([k, n]) => (
            <View key={k} style={s.fila}>
              <Text style={[LETRA.cuerpo, { color: t.texto, flex: 1 }]}>{n}</Text>
              <Pressable onPress={() => paso(k, -0.1)} style={[s.paso, { borderColor: t.linea }]} accessibilityRole="button" accessibilityLabel={`Bajar ${n}`}><Text style={[LETRA.titulo, { color: t.texto }]}>−</Text></Pressable>
              <Text style={[LETRA.cuerpo, s.valor, { color: t.texto }]}>{v[k].toFixed(1)}</Text>
              <Pressable onPress={() => paso(k, 0.1)} style={[s.paso, { borderColor: t.linea }]} accessibilityRole="button" accessibilityLabel={`Subir ${n}`}><Text style={[LETRA.titulo, { color: t.texto }]}>+</Text></Pressable>
            </View>
          ))}
          <Pressable onPress={() => cambiar(a, { citas: !v.citas })} style={[s.opcion, { borderColor: v.citas ? t.acento : t.linea }]} accessibilityRole="switch" accessibilityState={{ checked: v.citas }}>
            <Text style={[LETRA.cuerpo, { color: v.citas ? t.acento : t.texto }]}>{v.citas ? 'Lee las citas [#id]' : 'Saltea las citas [#id]'}</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  )
}

/**
 * Enseñar su voz: cinco frases, de a una. Cada frase se graba en WAV (como la escucha) y sube sola; en la nube queda la
 * huella. Mientras tanto la escucha queda en pausa (el micrófono es uno).
 */
function EnsenarVoz({ c, visible, cerrar }: { c: Credenciales; visible: boolean; cerrar: (p: VozPropia | null) => void }) {
  const t = useTema()
  const escucha = useEscuchaGlobal()
  const [i, setI] = useState(0)
  const [grabando, setGrabando] = useState(false)
  const [subiendo, setSubiendo] = useState(false)
  const [nivel, setNivel] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [hecho, setHecho] = useState<VozPropia | null>(null)
  const pausoYo = useRef(false)
  const uri = useRef<string | null>(null)
  const onBuffer = useCallback((b: AudioStreamBuffer) => {
    const x = new Float32Array(b.data)
    let m = 0
    for (let k = 0; k < x.length; k++) m = Math.max(m, Math.abs(x[k]))
    setNivel(m)
  }, [])
  const { stream } = useAudioStream({ sampleRate: 16000, channels: 1, encoding: 'float32', onBuffer })

  useEffect(() => {
    if (!visible) return
    setI(0); setHecho(null); setError(null)
    if (escucha.activa && !escucha.pausada) { pausoYo.current = true; void escucha.pausar() }
    return () => { try { stream.stop() } catch { /* ya parado */ } if (pausoYo.current) { pausoYo.current = false; void escucha.seguir() } }
  }, [visible]) // eslint-disable-line react-hooks/exhaustive-deps

  const empezar = async () => {
    setError(null)
    try {
      const f = new File(Paths.cache, `frase-${i + 1}.wav`)
      if (f.exists) f.delete()
      uri.current = f.uri
      await stream.start()
      await stream.startFileRecordingAsync({ format: 'wav', uri: f.uri })
      setGrabando(true)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  const terminar = async () => {
    setGrabando(false)
    try { await stream.stopFileRecordingAsync() } catch { /* nada grabado */ }
    try { stream.stop() } catch { /* ya parado */ }
    if (!uri.current) return
    setSubiendo(true)
    try {
      const p = await ensenarFrase(c, uri.current, i === 0)
      if (i + 1 >= FRASES.length) setHecho(p)
      else setI(i + 1)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setSubiendo(false) }
  }
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => cerrar(hecho)}>
      <Pressable style={s.velo} onPress={() => !grabando && cerrar(hecho)} />
      <View style={[s.hoja, s.hojaCuerpo, { backgroundColor: t.panel, borderColor: t.linea }]}>
        {hecho ? (
          <>
            <Text style={[LETRA.titulo, { color: t.acento, fontWeight: '700' }]}>Te reconoce</Text>
            {hecho.consistencia != null && hecho.consistencia < 0.9 ? <Text style={[LETRA.chica, { color: t.tenue }]}>Una frase salió distinta de las otras: si falla, volvé a enseñarla en un lugar callado.</Text> : null}
            <Pressable onPress={() => cerrar(hecho)} style={[s.boton, { backgroundColor: t.acento }]} accessibilityRole="button"><Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]}>Listo</Text></Pressable>
          </>
        ) : (
          <>
            <Text style={[LETRA.chica, { color: t.tenue }]}>{i + 1} de {FRASES.length} · decila como hablás</Text>
            <Text style={[LETRA.titulo, { color: t.texto }]}>{FRASES[i]}</Text>
            <View style={[s.barra, { backgroundColor: t.linea }]}><View style={[s.relleno, { backgroundColor: grabando ? t.mal : t.acento, width: `${Math.round(Math.min(1, nivel * 3) * 100)}%` }]} /></View>
            {error ? <Text style={[LETRA.chica, { color: t.mal }]}>{error}</Text> : null}
            <Pressable onPress={grabando ? terminar : empezar} disabled={subiendo} style={[s.boton, { backgroundColor: grabando ? t.mal : t.acento }]} accessibilityRole="button">
              {subiendo ? <ActivityIndicator color={t.sobreAcento} /> : <Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]}>{grabando ? 'Listo' : 'Grabar'}</Text>}
            </Pressable>
          </>
        )}
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  raiz: { padding: ESP(5), gap: ESP(3) },
  sub: { marginTop: ESP(2), letterSpacing: 1 },
  tarjeta: { borderWidth: 1, borderRadius: 12, padding: ESP(3), gap: ESP(1) },
  toque: { minHeight: TOQUE },
  fila: { flexDirection: 'row', alignItems: 'center', gap: ESP(2) },
  boton: { minHeight: TOQUE, borderRadius: 10, paddingHorizontal: ESP(4), justifyContent: 'center', alignItems: 'center' },
  opcion: { minHeight: TOQUE, justifyContent: 'center', borderWidth: 1, borderRadius: 10, paddingHorizontal: ESP(3), paddingVertical: ESP(1) },
  probar: { minWidth: ESP(10), minHeight: TOQUE, alignItems: 'center', justifyContent: 'center' },
  paso: { minHeight: TOQUE, minWidth: TOQUE, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  valor: { minWidth: ESP(10), textAlign: 'center' },
  velo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  hoja: { borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, maxHeight: '85%' },
  hojaCuerpo: { padding: ESP(5), gap: ESP(3), paddingBottom: ESP(9) },
  barra: { height: ESP(2), borderRadius: 4, overflow: 'hidden' },
  relleno: { height: '100%' },
})
