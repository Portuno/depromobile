/**
 * Calendario (Mobile 2.14): tu agenda por día (Google o los .ics, misiones y la Línea), 7 o 30 días.
 * Tocar un evento lo abre en Google Calendar (si es de Google) o muestra su detalle. «+» crea uno rápido.
 */
import { useCallback, useEffect, useState } from 'react'
import { Alert, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { crearEventoRapido, traerCalendario, type Credenciales, type ItemAgenda } from '../api'
import { fijarAjuste, leerAjuste } from '../almacen'
import { AREA_EXTRA, ESP, LETRA, TOQUE, useTema } from '../tema'

const CACHE = 'calendario_cache'
const fechaDe = (dias: number) => { const d = new Date(Date.now() + dias * 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const nombreDia = (f: string) => (f === fechaDe(0) ? 'Hoy' : f === fechaDe(1) ? 'Mañana' : new Date(`${f}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'short' }))
const ICONO: Record<string, string> = { google: '📅', linea: '🧵', mision: '🎯', radar: '📡' }

export function Calendario({ c, avisar }: { c: Credenciales; avisar: (t: string) => void }) {
  const t = useTema()
  const [dias, setDias] = useState(7)
  const [datos, setDatos] = useState<{ items: ItemAgenda[]; aviso: string | null; puedeCrear: boolean } | null>(null)
  const [cargando, setCargando] = useState(false)
  const [creando, setCreando] = useState(false)

  const traer = useCallback(async () => {
    setCargando(true)
    try { const r = await traerCalendario(c, fechaDe(0), fechaDe(dias - 1)); setDatos(r); if (dias === 7) void fijarAjuste(CACHE, JSON.stringify(r)) }
    catch (e) { setDatos((d) => ({ items: d?.items ?? [], puedeCrear: d?.puedeCrear ?? false, aviso: `Sin conexión: ${e instanceof Error ? e.message : String(e)}` })) }
    finally { setCargando(false) }
  }, [c, dias])
  useEffect(() => { void leerAjuste(CACHE).then((g) => { if (g && !datos) try { setDatos(JSON.parse(g)) } catch { /* roto */ } }); void traer() }, [traer]) // eslint-disable-line react-hooks/exhaustive-deps

  // Por día, en orden.
  const porDia = new Map<string, ItemAgenda[]>()
  for (const x of datos?.items ?? []) porDia.set(x.fecha, [...(porDia.get(x.fecha) ?? []), x])

  const tocar = (x: ItemAgenda) => {
    if (x.url) void Linking.openURL(x.url).catch(() => {})
    else Alert.alert(x.titulo, [x.hora ? `${x.hora}${x.fin ? `–${x.fin}` : ''}` : 'Todo el día', x.lugar, x.detalle].filter(Boolean).join('\n'))
  }

  return (
    <View style={[s.raiz, { backgroundColor: t.fondo }]}>
      <View style={s.arriba}>
        {[7, 30].map((n) => (
          <Pressable key={n} onPress={() => setDias(n)} style={[s.chip, { borderColor: dias === n ? t.acento : t.linea, backgroundColor: dias === n ? t.acento : 'transparent' }]} hitSlop={AREA_EXTRA} accessibilityRole="tab" accessibilityState={{ selected: dias === n }}>
            <Text style={[LETRA.chica, { color: dias === n ? t.sobreAcento : t.texto, fontWeight: '700' }]}>{n} días</Text>
          </Pressable>
        ))}
        <View style={s.flex} />
        {datos?.puedeCrear ? (
          <Pressable onPress={() => setCreando(true)} style={[s.mas, { backgroundColor: t.acento }]} accessibilityRole="button" accessibilityLabel="Crear un evento">
            <Text style={[LETRA.titulo, { color: t.sobreAcento, fontWeight: '700' }]}>+</Text>
          </Pressable>
        ) : null}
      </View>
      {datos?.aviso ? <Text style={[LETRA.chica, s.aviso, { color: t.mal }]} numberOfLines={2}>{datos.aviso}</Text> : null}
      <ScrollView contentContainerStyle={s.lista} refreshControl={<RefreshControl refreshing={cargando} onRefresh={traer} tintColor={t.acento} colors={[t.acento]} />}>
        {!datos ? <Text style={[LETRA.cuerpo, s.vacio, { color: t.tenue }]}>Cargando…</Text> : !porDia.size ? <Text style={[LETRA.cuerpo, s.vacio, { color: t.tenue }]}>Nada agendado.</Text> : null}
        {[...porDia].map(([dia, xs]) => (
          <View key={dia} style={s.dia}>
            <Text style={[LETRA.chica, s.nombreDia, { color: dia === fechaDe(0) ? t.acento : t.tenue }]}>{nombreDia(dia)}</Text>
            {xs.map((x) => (
              <Pressable key={x.id} onPress={() => tocar(x)} style={[s.evento, { backgroundColor: t.panel, borderColor: t.linea }]} accessibilityRole="button">
                <Text style={[LETRA.chica, s.hora, { color: t.acento, fontWeight: '700' }]}>{x.hora ?? 'día'}</Text>
                <View style={s.flex}>
                  <Text style={[LETRA.cuerpo, { color: t.texto, fontWeight: '600' }]} numberOfLines={2}>{ICONO[x.capa] ?? '•'} {x.titulo}</Text>
                  {x.lugar ? <Text style={[LETRA.chica, { color: t.tenue }]} numberOfLines={1}>{x.lugar}</Text> : null}
                </View>
              </Pressable>
            ))}
          </View>
        ))}
      </ScrollView>
      <NuevoEvento c={c} abierto={creando} cerrar={(ok) => { setCreando(false); if (ok) { avisar(ok); void traer() } }} />
    </View>
  )
}

/** Un evento rápido: qué, qué día (hoy, mañana o una fecha) y a qué hora (o todo el día). */
function NuevoEvento({ c, abierto, cerrar }: { c: Credenciales; abierto: boolean; cerrar: (mensaje: string | null) => void }) {
  const t = useTema()
  const [titulo, setTitulo] = useState('')
  const [fecha, setFecha] = useState(fechaDe(0))
  const [hora, setHora] = useState('')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { if (abierto) { setTitulo(''); setFecha(fechaDe(0)); setHora(''); setError(null) } }, [abierto])
  const valido = !!titulo.trim() && /^\d{4}-\d{2}-\d{2}$/.test(fecha) && (!hora || /^\d{1,2}:\d{2}$/.test(hora))
  const guardar = async () => {
    if (!valido) return
    try {
      const h = hora ? hora.padStart(5, '0') : null
      await crearEventoRapido(c, { titulo: titulo.trim(), fecha, hora: h })
      cerrar(`Agendado: ${titulo.trim()}`)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  return (
    <Modal visible={abierto} transparent animationType="slide" onRequestClose={() => cerrar(null)}>
      <Pressable style={s.velo} onPress={() => cerrar(null)} />
      <View style={[s.hoja, { backgroundColor: t.panel, borderColor: t.linea }]}>
        <TextInput value={titulo} onChangeText={setTitulo} autoFocus placeholder="Qué" placeholderTextColor={t.tenue} style={[s.campo, { color: t.texto, borderColor: t.linea }]} />
        <View style={s.arribaHoja}>
          {[0, 1, 2].map((d) => (
            <Pressable key={d} onPress={() => setFecha(fechaDe(d))} style={[s.chip, { borderColor: fecha === fechaDe(d) ? t.acento : t.linea, backgroundColor: fecha === fechaDe(d) ? t.acento : 'transparent' }]} hitSlop={AREA_EXTRA} accessibilityRole="radio" accessibilityState={{ selected: fecha === fechaDe(d) }}>
              <Text style={[LETRA.chica, { color: fecha === fechaDe(d) ? t.sobreAcento : t.texto, fontWeight: '700' }]}>{d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : 'Pasado'}</Text>
            </Pressable>
          ))}
        </View>
        <View style={s.arribaHoja}>
          <TextInput value={fecha} onChangeText={setFecha} placeholder="AAAA-MM-DD" placeholderTextColor={t.tenue} style={[s.campo, s.flex, { color: t.texto, borderColor: t.linea }]} />
          <TextInput value={hora} onChangeText={setHora} placeholder="HH:MM" placeholderTextColor={t.tenue} keyboardType="numbers-and-punctuation" style={[s.campo, s.flex, { color: t.texto, borderColor: t.linea }]} />
        </View>
        {error ? <Text style={[LETRA.chica, { color: t.mal }]}>{error}</Text> : null}
        <Pressable onPress={guardar} disabled={!valido} style={[s.guardar, { backgroundColor: valido ? t.acento : t.linea }]} accessibilityRole="button">
          <Text style={[LETRA.cuerpo, { color: valido ? t.sobreAcento : t.tenue, fontWeight: '700' }]}>Agendar</Text>
        </Pressable>
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  raiz: { flex: 1 },
  flex: { flex: 1 },
  arriba: { flexDirection: 'row', alignItems: 'center', gap: ESP(2), paddingHorizontal: ESP(4), paddingTop: ESP(3) },
  arribaHoja: { flexDirection: 'row', alignItems: 'center', gap: ESP(2) },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(3), paddingVertical: ESP(2) },
  mas: { minHeight: TOQUE, minWidth: TOQUE, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  aviso: { paddingHorizontal: ESP(4), paddingTop: ESP(2) },
  lista: { padding: ESP(4), gap: ESP(4), paddingBottom: ESP(10) },
  vacio: { textAlign: 'center', padding: ESP(8) },
  dia: { gap: ESP(2) },
  nombreDia: { textTransform: 'capitalize', letterSpacing: 1, fontWeight: '700' },
  evento: { minHeight: TOQUE + ESP(2), flexDirection: 'row', alignItems: 'center', gap: ESP(3), borderWidth: 1, borderRadius: 12, padding: ESP(3) },
  hora: { minWidth: ESP(12) },
  velo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  hoja: { borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, padding: ESP(5), gap: ESP(3), paddingBottom: ESP(9) },
  campo: { ...LETRA.cuerpo, minHeight: TOQUE, borderWidth: 1, borderRadius: 10, paddingHorizontal: ESP(3) },
  guardar: { minHeight: TOQUE + ESP(2), justifyContent: 'center', alignItems: 'center', borderRadius: 12 },
})
