/**
 * Correo (Mobile 2.14): tu Gmail con lo importante primero.
 * - Arriba: Responder (lo que pide respuesta, por urgencia), No leídos y Todo, con cuántos; y buscar (sintaxis de Gmail).
 * - Tocar un mail lo abre con su hilo. «Proponer respuesta» la escribe en tu voz (con una indicación si querés); la
 *   editás y queda como borrador en Gmail: nunca se manda sola. «Listo» lo saca de lo pendiente.
 */
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, FlatList, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { guardarBorradorMail, marcarMailAtendido, proponerRespuesta, traerCorreo, traerMail, type CorreoFila, type Credenciales, type FiltroCorreo, type Mail } from '../api'
import { fijarAjuste, leerAjuste } from '../almacen'
import { AREA_EXTRA, ESP, LETRA, TOQUE, useTema } from '../tema'

const CACHE = 'correo_cache'
const FILTROS: { clave: FiltroCorreo; nombre: string }[] = [{ clave: 'responder', nombre: 'Responder' }, { clave: 'no_leidos', nombre: 'No leídos' }, { clave: 'todo', nombre: 'Todo' }]
const nombreDe = (de: string) => (/^"?([^"<]+?)"?\s*</.exec(de)?.[1] ?? de).trim()
const cuando = (ms: number) => {
  const d = new Date(ms)
  return Date.now() - ms < 86_400_000 && d.getDate() === new Date().getDate() ? d.toTimeString().slice(0, 5) : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })
}
const error = (e: unknown) => (e instanceof Error ? e.message : String(e))

export function Correo({ c, avisar }: { c: Credenciales; avisar: (t: string) => void }) {
  const t = useTema()
  const [filtro, setFiltro] = useState<FiltroCorreo>('responder')
  const [q, setQ] = useState('')
  const [datos, setDatos] = useState<{ cuantos: { responder: number; no_leidos: number }; correos: CorreoFila[] } | null>(null)
  const [cargando, setCargando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [abierto, setAbierto] = useState<string | null>(null)

  const traer = useCallback(async (buscar = '') => {
    setCargando(true)
    try {
      const r = await traerCorreo(c, filtro, buscar)
      setDatos(r); setAviso(null)
      if (!buscar) void fijarAjuste(`${CACHE}_${filtro}`, JSON.stringify(r))
    } catch (e) { setAviso(error(e)) } finally { setCargando(false) }
  }, [c, filtro])
  useEffect(() => {
    void leerAjuste(`${CACHE}_${filtro}`).then((g) => { if (g) try { setDatos(JSON.parse(g)) } catch { /* roto */ } })
    void traer()
  }, [filtro, traer])

  const cuantos = (f: FiltroCorreo) => (f === 'responder' ? datos?.cuantos.responder : f === 'no_leidos' ? datos?.cuantos.no_leidos : null)

  return (
    <View style={[s.raiz, { backgroundColor: t.fondo }]}>
      <View style={s.filtros}>
        {FILTROS.map((f) => (
          <Pressable key={f.clave} onPress={() => { setQ(''); setFiltro(f.clave) }} style={[s.chip, { borderColor: filtro === f.clave ? t.acento : t.linea, backgroundColor: filtro === f.clave ? t.acento : 'transparent' }]} hitSlop={AREA_EXTRA} accessibilityRole="tab" accessibilityState={{ selected: filtro === f.clave }}>
            <Text style={[LETRA.chica, { color: filtro === f.clave ? t.sobreAcento : t.texto, fontWeight: '700' }]}>{f.nombre}{cuantos(f.clave) ? ` · ${cuantos(f.clave)}` : ''}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => void traer(q.trim())} returnKeyType="search" placeholder="Buscar (from:, subject:…)" placeholderTextColor={t.tenue} style={[s.buscar, { color: t.texto, borderColor: t.linea, backgroundColor: t.panel }]} />
      {aviso ? <Text style={[LETRA.chica, s.aviso, { color: t.mal }]} numberOfLines={2}>{aviso}</Text> : null}
      <FlatList
        data={datos?.correos ?? []}
        keyExtractor={(m) => m.id}
        contentContainerStyle={s.lista}
        refreshControl={<RefreshControl refreshing={cargando} onRefresh={() => void traer(q.trim())} tintColor={t.acento} colors={[t.acento]} />}
        ListEmptyComponent={<Text style={[LETRA.cuerpo, s.vacio, { color: t.tenue }]}>{datos ? 'Nada acá.' : 'Cargando…'}</Text>}
        renderItem={({ item: m }) => (
          <Pressable onPress={() => setAbierto(m.id)} style={[s.fila, { borderColor: t.linea }]} accessibilityRole="button">
            <View style={[s.punto, { backgroundColor: m.urgencia === 'alta' ? t.mal : m.urgencia === 'media' ? t.acento : m.leido ? 'transparent' : t.tenue }]} />
            <View style={s.flex}>
              <View style={s.renglon}>
                <Text style={[LETRA.cuerpo, s.flex, { color: t.texto, fontWeight: m.leido ? '500' : '700' }]} numberOfLines={1}>{nombreDe(m.de)}</Text>
                <Text style={[LETRA.chica, { color: t.tenue }]}>{cuando(m.fecha)}</Text>
              </View>
              <Text style={[LETRA.chica, { color: t.texto }]} numberOfLines={1}>{m.asunto || '(sin asunto)'}</Text>
              <Text style={[LETRA.chica, { color: t.tenue }]} numberOfLines={2}>{m.resumen ?? m.extracto}</Text>
            </View>
          </Pressable>
        )}
      />
      <VerMail c={c} id={abierto} cerrar={(m) => { setAbierto(null); if (m) { avisar(m); void traer() } }} />
    </View>
  )
}

/** Un mail abierto: su hilo, el cuerpo y responder (en tu voz, a borrador). */
function VerMail({ c, id, cerrar }: { c: Credenciales; id: string | null; cerrar: (mensaje: string | null) => void }) {
  const t = useTema()
  const [m, setM] = useState<Mail | null>(null)
  const [verHilo, setVerHilo] = useState(false)
  const [indicacion, setIndicacion] = useState('')
  const [respuesta, setRespuesta] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  useEffect(() => {
    setM(null); setRespuesta(null); setIndicacion(''); setVerHilo(false)
    if (id) void traerMail(c, id).then(setM).catch((e) => { Alert.alert('No pude abrirlo', error(e)); cerrar(null) })
  }, [id, c]) // eslint-disable-line react-hooks/exhaustive-deps
  const con = async (que: string, f: () => Promise<void>) => { setOcupado(que); try { await f() } catch (e) { Alert.alert('No salió', error(e)) } finally { setOcupado(null) } }
  const proponer = () => con('Escribiendo en tu voz…', async () => { if (id) setRespuesta((await proponerRespuesta(c, id, indicacion.trim())).texto) })
  const aBorrador = () => con('Guardando el borrador…', async () => {
    if (!id || !respuesta?.trim()) return
    const r = await guardarBorradorMail(c, id, respuesta.trim())
    Alert.alert('Borrador en Gmail', r.nota, [{ text: 'Abrir en Gmail', onPress: () => void Linking.openURL(r.link).catch(() => {}) }, { text: 'Listo' }])
    cerrar('Quedó como borrador')
  })
  const listo = () => con('…', async () => { if (id) { await marcarMailAtendido(c, id); cerrar('Fuera de lo pendiente') } })
  return (
    <Modal visible={!!id} animationType="slide" onRequestClose={() => cerrar(null)}>
      <View style={[s.raiz, { backgroundColor: t.fondo }]}>
        <View style={[s.cabeza, { borderColor: t.linea }]}>
          <Pressable onPress={() => cerrar(null)} style={s.boton} accessibilityRole="button" accessibilityLabel="Volver"><Text style={[LETRA.titulo, { color: t.acento }]}>‹</Text></Pressable>
          <Text style={[LETRA.cuerpo, s.flex, { color: t.texto, fontWeight: '700' }]} numberOfLines={2}>{m?.asunto ?? '…'}</Text>
          {m ? <Pressable onPress={() => void Linking.openURL(m.link).catch(() => {})} style={s.boton} accessibilityRole="link" accessibilityLabel="Abrir en Gmail"><Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>Gmail ›</Text></Pressable> : null}
        </View>
        {!m ? <ActivityIndicator color={t.acento} style={s.vacio} /> : (
          <ScrollView contentContainerStyle={s.mail} keyboardShouldPersistTaps="handled">
            <Text style={[LETRA.chica, { color: t.tenue }]}>{nombreDe(m.de)} · {new Date(m.fecha).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</Text>
            {m.resumen ? <Text style={[LETRA.chica, { color: t.acento }]}>{m.resumen}</Text> : null}
            {m.hilo.length ? (
              <Pressable onPress={() => setVerHilo((v) => !v)} style={s.enlace} accessibilityRole="button"><Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>{verHilo ? '▾' : '▸'} Hilo ({m.hilo.length})</Text></Pressable>
            ) : null}
            {verHilo ? m.hilo.map((x) => (
              <View key={x.id} style={[s.previo, { borderColor: t.linea }]}>
                <Text style={[LETRA.chica, { color: t.tenue, fontWeight: '700' }]}>{nombreDe(x.de)} · {cuando(x.fecha)}</Text>
                <Text style={[LETRA.chica, { color: t.texto }]} selectable>{x.texto}</Text>
              </View>
            )) : null}
            <Text style={[LETRA.cuerpo, { color: t.texto }]} selectable>{m.cuerpo}</Text>

            <View style={[s.responder, { borderColor: t.linea, backgroundColor: t.panel }]}>
              {respuesta == null ? (
                <>
                  <TextInput value={indicacion} onChangeText={setIndicacion} placeholder="Indicación (opcional): «decile que sí, el jueves»" placeholderTextColor={t.tenue} multiline style={[s.campo, { color: t.texto, borderColor: t.linea }]} />
                  <Pressable onPress={proponer} disabled={!!ocupado} style={[s.principal, { backgroundColor: t.acento }]} accessibilityRole="button">
                    <Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]}>✍️ Proponer respuesta</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <TextInput value={respuesta} onChangeText={setRespuesta} multiline style={[s.campo, s.respuesta, { color: t.texto, borderColor: t.linea }]} />
                  <Pressable onPress={aBorrador} disabled={!!ocupado} style={[s.principal, { backgroundColor: t.acento }]} accessibilityRole="button">
                    <Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]}>Guardar como borrador</Text>
                  </Pressable>
                  <Pressable onPress={proponer} disabled={!!ocupado} style={s.enlace} accessibilityRole="button"><Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>↻ Otra versión</Text></Pressable>
                </>
              )}
              {ocupado ? <Text style={[LETRA.chica, { color: t.tenue }]}>{ocupado}</Text> : null}
            </View>
            <Pressable onPress={listo} disabled={!!ocupado} style={[s.secundario, { borderColor: t.linea }]} accessibilityRole="button">
              <Text style={[LETRA.cuerpo, { color: t.texto }]}>✓ Listo (sacar de pendientes)</Text>
            </Pressable>
          </ScrollView>
        )}
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  raiz: { flex: 1 },
  flex: { flex: 1 },
  filtros: { flexDirection: 'row', gap: ESP(2), paddingHorizontal: ESP(4), paddingTop: ESP(3) },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(3), paddingVertical: ESP(2) },
  buscar: { ...LETRA.cuerpo, minHeight: TOQUE, borderWidth: 1, borderRadius: 12, paddingHorizontal: ESP(3), marginHorizontal: ESP(4), marginTop: ESP(3) },
  aviso: { paddingHorizontal: ESP(4), paddingTop: ESP(2) },
  lista: { padding: ESP(4), paddingTop: ESP(2) },
  vacio: { textAlign: 'center', padding: ESP(8) },
  fila: { minHeight: TOQUE + ESP(4), flexDirection: 'row', gap: ESP(3), paddingVertical: ESP(3), borderBottomWidth: 1 },
  punto: { width: ESP(2), height: ESP(2), borderRadius: ESP(1), marginTop: ESP(2) },
  renglon: { flexDirection: 'row', alignItems: 'center', gap: ESP(2) },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: ESP(2), paddingHorizontal: ESP(2), borderBottomWidth: 1, minHeight: TOQUE + ESP(4) },
  boton: { minHeight: TOQUE, minWidth: TOQUE, alignItems: 'center', justifyContent: 'center', paddingHorizontal: ESP(2) },
  mail: { padding: ESP(4), gap: ESP(3), paddingBottom: ESP(10) },
  enlace: { minHeight: TOQUE, justifyContent: 'center' },
  previo: { borderLeftWidth: 3, paddingLeft: ESP(3), gap: ESP(1) },
  responder: { borderWidth: 1, borderRadius: 16, padding: ESP(3), gap: ESP(3), marginTop: ESP(4) },
  campo: { ...LETRA.cuerpo, minHeight: TOQUE, borderWidth: 1, borderRadius: 10, padding: ESP(3), textAlignVertical: 'top' },
  respuesta: { minHeight: 160 },
  principal: { minHeight: TOQUE + ESP(2), justifyContent: 'center', alignItems: 'center', borderRadius: 12 },
  secundario: { minHeight: TOQUE + ESP(2), justifyContent: 'center', alignItems: 'center', borderRadius: 12, borderWidth: 1 },
})
