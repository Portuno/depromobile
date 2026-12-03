/**
 * Calendario (Mobile 2.14): tu agenda (Google o los .ics, misiones y la Línea). Tocar un evento lo abre en Google
 * Calendar (si es de Google) o muestra su detalle. «+» crea uno rápido.
 *
 * Mobile 2.21 (Fragua #374):
 * - Cuatro vistas: Agenda (30 días en lista), Día y Semana (grilla de horas, con lo que se pisa lado a lado y la raya de
 *   ahora) y Mes (grilla con lo de cada día; tocar un día lo abre). ‹ › mueve, «Hoy» vuelve.
 * - Las capas se prenden y apagan: Agenda de Google, Misiones, Línea, Radar y Horario fijo (de fondo en la grilla).
 * - Lo mismo en dos capas con dos títulos es uno (lo une el servidor) y dice dónde más está.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native'
import { crearEventoRapido, traerCalendario, type Credenciales, type ItemAgenda } from '../api'
import { fijarAjuste, leerAjuste } from '../almacen'
import { CAPAS, carriles, fechaStr, grillaMes, mover, rangoDe, sumarDias, tituloRango, VISTAS, type Vista } from '../logica/calendario'
import { AREA_EXTRA, ESP, LETRA, TOQUE, useTema } from '../tema'

const CACHE = 'calendario_cache'
const TODAS = CAPAS.map((x) => x.clave)
const fechaDe = (dias: number) => fechaStr(new Date(Date.now() + dias * 86_400_000))
const nombreDia = (f: string) => (f === fechaDe(0) ? 'Hoy' : f === fechaDe(1) ? 'Mañana' : new Date(`${f}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'short' }))
const ICONO: Record<string, string> = Object.fromEntries(CAPAS.map((x) => [x.clave, x.icono]))
const NOMBRE: Record<string, string> = Object.fromEntries(CAPAS.map((x) => [x.clave, x.nombre]))
/** La altura de una hora en la grilla. */
const HORA = ESP(12)
const DIAS_SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

type Datos = { items: ItemAgenda[]; aviso: string | null; puedeCrear: boolean }

export function Calendario({ c, avisar }: { c: Credenciales; avisar: (t: string) => void }) {
  const t = useTema()
  const hoy = fechaDe(0)
  const [vista, setVista] = useState<Vista>('agenda')
  const [cursor, setCursor] = useState(hoy)
  const [capas, setCapas] = useState<string[]>(TODAS)
  const [datos, setDatos] = useState<Datos | null>(null)
  const [cargando, setCargando] = useState(false)
  const [creando, setCreando] = useState(false)
  const { desde, hasta } = rangoDe(vista, cursor)

  // La vista y las capas quedan para la próxima vez.
  useEffect(() => {
    void leerAjuste('calendario_vista').then((v) => { if (v && VISTAS.some((x) => x.clave === v)) setVista(v as Vista) })
    void leerAjuste('calendario_capas').then((v) => { if (v) try { const xs = JSON.parse(v); if (Array.isArray(xs)) setCapas(xs.filter((x) => TODAS.includes(x))) } catch { /* roto */ } })
  }, [])
  const elegirVista = (v: Vista) => { setVista(v); void fijarAjuste('calendario_vista', v) }
  const alternarCapa = (k: string) => setCapas((xs) => { const n = xs.includes(k) ? xs.filter((x) => x !== k) : [...xs, k]; void fijarAjuste('calendario_capas', JSON.stringify(n)); return n })

  const traer = useCallback(async () => {
    setCargando(true)
    try {
      const r = await traerCalendario(c, desde, hasta, TODAS)
      setDatos(r)
      if (desde === hoy && vista === 'agenda') void fijarAjuste(CACHE, JSON.stringify(r))
    } catch (e) { setDatos((d) => ({ items: d?.items ?? [], puedeCrear: d?.puedeCrear ?? false, aviso: `Sin conexión: ${e instanceof Error ? e.message : String(e)}` })) }
    finally { setCargando(false) }
  }, [c, desde, hasta]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void leerAjuste(CACHE).then((g) => { if (g && !datos) try { setDatos(JSON.parse(g)) } catch { /* roto */ } }); void traer() }, [traer]) // eslint-disable-line react-hooks/exhaustive-deps

  // Lo que se ve: las capas prendidas (lo unido de dos capas se ve si alguna está prendida).
  const items = useMemo(() => (datos?.items ?? []).filter((x) => x.fecha >= desde && x.fecha <= hasta && [x.capa, ...(x.tambien ?? [])].some((k) => capas.includes(k))), [datos, desde, hasta, capas])
  const porDia = useMemo(() => { const m = new Map<string, ItemAgenda[]>(); for (const x of items) m.set(x.fecha, [...(m.get(x.fecha) ?? []), x]); return m }, [items])
  const lista = [...porDia].filter(([, xs]) => xs.some((x) => !x.fondo))

  const tocar = (x: ItemAgenda) => {
    if (x.url) void Linking.openURL(x.url).catch(() => {})
    else Alert.alert(x.titulo, [x.hora ? `${x.hora}${x.fin ? `–${x.fin}` : ''}` : 'Todo el día', x.lugar, x.detalle, `${NOMBRE[x.capa] ?? x.capa}${x.tambien?.length ? ` · también en ${x.tambien.map((k) => NOMBRE[k] ?? k).join(', ')}` : ''}`].filter(Boolean).join('\n'))
  }
  const abrirDia = (f: string) => { setCursor(f); elegirVista('dia') }

  return (
    <View style={[s.raiz, { backgroundColor: t.fondo }]}>
      <View style={[s.vistas, { borderColor: t.linea }]}>
        {VISTAS.map((v) => (
          <Pressable key={v.clave} onPress={() => elegirVista(v.clave)} style={[s.vista, vista === v.clave && { backgroundColor: t.acento }]} accessibilityRole="tab" accessibilityState={{ selected: vista === v.clave }}>
            <Text style={[LETRA.chica, { color: vista === v.clave ? t.sobreAcento : t.texto, fontWeight: '700' }]}>{v.nombre}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.arriba}>
        <Pressable onPress={() => setCursor(mover(vista, cursor, -1))} style={s.flecha} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel="Anterior"><Text style={[LETRA.titulo, { color: t.acento }]}>‹</Text></Pressable>
        <Text style={[LETRA.cuerpo, s.flex, { color: t.texto, fontWeight: '700', textAlign: 'center', textTransform: 'capitalize' }]} numberOfLines={1}>{tituloRango(vista, cursor, hoy)}</Text>
        <Pressable onPress={() => setCursor(mover(vista, cursor, 1))} style={s.flecha} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel="Siguiente"><Text style={[LETRA.titulo, { color: t.acento }]}>›</Text></Pressable>
        {cursor !== hoy ? (
          <Pressable onPress={() => setCursor(hoy)} style={[s.chip, { borderColor: t.acento }]} hitSlop={AREA_EXTRA} accessibilityRole="button">
            <Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>Hoy</Text>
          </Pressable>
        ) : null}
        {datos?.puedeCrear ? (
          <Pressable onPress={() => setCreando(true)} style={[s.mas, { backgroundColor: t.acento }]} accessibilityRole="button" accessibilityLabel="Crear un evento">
            <Text style={[LETRA.titulo, { color: t.sobreAcento, fontWeight: '700' }]}>+</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={s.capas}>
        {CAPAS.map((k) => {
          const on = capas.includes(k.clave)
          return (
            <Pressable key={k.clave} onPress={() => alternarCapa(k.clave)} style={[s.chip, { borderColor: on ? t.acento : t.linea, backgroundColor: on ? t.panel : 'transparent', opacity: on ? 1 : 0.6 }]} hitSlop={AREA_EXTRA} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
              <Text style={[LETRA.chica, { color: on ? t.texto : t.tenue, fontWeight: '700' }]}>{k.icono} {k.nombre}</Text>
            </Pressable>
          )
        })}
      </View>
      {datos?.aviso ? <Text style={[LETRA.chica, s.aviso, { color: t.mal }]} numberOfLines={2}>{datos.aviso}</Text> : null}

      {vista === 'agenda' ? (
        <ScrollView contentContainerStyle={s.lista} refreshControl={<RefreshControl refreshing={cargando} onRefresh={traer} tintColor={t.acento} colors={[t.acento]} />}>
          {!datos ? <Text style={[LETRA.cuerpo, s.vacio, { color: t.tenue }]}>Cargando…</Text> : !lista.length ? <Text style={[LETRA.cuerpo, s.vacio, { color: t.tenue }]}>Nada agendado.</Text> : null}
          {lista.map(([dia, xs]) => (
            <View key={dia} style={s.dia}>
              <Pressable onPress={() => abrirDia(dia)} style={s.renglon} accessibilityRole="button"><Text style={[LETRA.chica, s.nombreDia, { color: dia === hoy ? t.acento : t.tenue }]}>{nombreDia(dia)}</Text></Pressable>
              {xs.filter((x) => !x.fondo).map((x) => (
                <Pressable key={x.id} onPress={() => tocar(x)} style={[s.evento, { backgroundColor: t.panel, borderColor: t.linea }]} accessibilityRole="button">
                  <Text style={[LETRA.chica, s.hora, { color: t.acento, fontWeight: '700' }]}>{x.hora ?? 'día'}</Text>
                  <View style={s.flex}>
                    <Text style={[LETRA.cuerpo, { color: t.texto, fontWeight: '600' }]} numberOfLines={2}>{ICONO[x.capa] ?? '•'} {x.titulo}</Text>
                    {x.lugar || x.tambien?.length ? <Text style={[LETRA.chica, { color: t.tenue }]} numberOfLines={1}>{[x.lugar, x.tambien?.length ? `también ${x.tambien.map((k) => ICONO[k] ?? k).join(' ')}` : null].filter(Boolean).join(' · ')}</Text> : null}
                  </View>
                </Pressable>
              ))}
            </View>
          ))}
        </ScrollView>
      ) : vista === 'mes' ? (
        <Mes cursor={cursor} hoy={hoy} porDia={porDia} abrirDia={abrirDia} cargando={cargando} traer={traer} />
      ) : (
        <Horas dias={vista === 'dia' ? [cursor] : Array.from({ length: 7 }, (_, i) => sumarDias(desde, i))} hoy={hoy} porDia={porDia} tocar={tocar} abrirDia={abrirDia} cargando={cargando} traer={traer} />
      )}
      <NuevoEvento c={c} abierto={creando} fechaInicial={cursor >= hoy ? cursor : hoy} cerrar={(ok) => { setCreando(false); if (ok) { avisar(ok); void traer() } }} />
    </View>
  )
}

/** La grilla del mes: cada día con lo suyo (hasta tres y «+n»); tocar un día lo abre. */
function Mes({ cursor, hoy, porDia, abrirDia, cargando, traer }: { cursor: string; hoy: string; porDia: Map<string, ItemAgenda[]>; abrirDia: (f: string) => void; cargando: boolean; traer: () => void }) {
  const t = useTema()
  const grilla = grillaMes(cursor)
  const mes = cursor.slice(0, 7)
  return (
    <ScrollView contentContainerStyle={s.mes} refreshControl={<RefreshControl refreshing={cargando} onRefresh={traer} tintColor={t.acento} colors={[t.acento]} />}>
      <View style={s.filaMes}>{DIAS_SEMANA.map((d, i) => <Text key={i} style={[LETRA.chica, s.flex, { color: t.tenue, textAlign: 'center' }]}>{d}</Text>)}</View>
      {Array.from({ length: 6 }, (_, f) => (
        <View key={f} style={s.filaMes}>
          {grilla.slice(f * 7, f * 7 + 7).map((d) => {
            const xs = (porDia.get(d) ?? []).filter((x) => !x.fondo)
            const deOtro = d.slice(0, 7) !== mes
            return (
              <Pressable key={d} onPress={() => abrirDia(d)} style={[s.casilla, { borderColor: d === hoy ? t.acento : t.linea, opacity: deOtro ? 0.45 : 1 }]} accessibilityRole="button" accessibilityLabel={`${d}: ${xs.length} cosas`}>
                <Text style={[LETRA.chica, { color: d === hoy ? t.acento : t.texto, fontWeight: '700' }]}>{Number(d.slice(8))}</Text>
                {xs.slice(0, 3).map((x) => (
                  <Text key={x.id} style={[LETRA.chica, { color: t.texto }]} numberOfLines={1}>{ICONO[x.capa] ?? '•'}{x.titulo}</Text>
                ))}
                {xs.length > 3 ? <Text style={[LETRA.chica, { color: t.tenue }]}>+{xs.length - 3}</Text> : null}
              </Pressable>
            )
          })}
        </View>
      ))}
    </ScrollView>
  )
}

/** La grilla de horas de un día o de una semana: cada evento en su hora, lo que se pisa lado a lado, el horario de fondo. */
function Horas({ dias, hoy, porDia, tocar, abrirDia, cargando, traer }: { dias: string[]; hoy: string; porDia: Map<string, ItemAgenda[]>; tocar: (x: ItemAgenda) => void; abrirDia: (f: string) => void; cargando: boolean; traer: () => void }) {
  const t = useTema()
  const ancho = useWindowDimensions().width
  const scroll = useRef<{ scrollTo: (o: { y: number; animated?: boolean }) => void } | null>(null)
  const [ahora, setAhora] = useState(new Date())
  useEffect(() => { const x = setInterval(() => setAhora(new Date()), 60_000); return () => clearInterval(x) }, [])
  useEffect(() => { const h = setTimeout(() => scroll.current?.scrollTo({ y: HORA * 7, animated: false }), 50); return () => clearTimeout(h) }, [dias.length])
  const columna = (ancho - ESP(12) - ESP(4)) / dias.length
  const semana = dias.length > 1
  const todoElDia = dias.map((d) => (porDia.get(d) ?? []).filter((x) => !x.hora && !x.fondo))
  return (
    <View style={s.flex}>
      {semana ? (
        <View style={s.cabezaSemana}>
          {dias.map((d, i) => (
            <Pressable key={d} onPress={() => abrirDia(d)} style={s.diaSemana} accessibilityRole="button" accessibilityLabel={`Abrir ${d}`}>
              <Text style={[LETRA.chica, { color: d === hoy ? t.acento : t.tenue, fontWeight: '700' }]}>{DIAS_SEMANA[i]} {Number(d.slice(8))}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {todoElDia.some((x) => x.length) ? (
        <View style={[s.todoElDia, { borderColor: t.linea }]}>
          {semana ? <View style={s.horaCol} /> : null}
          {todoElDia.map((xs, i) => (
            <View key={i} style={s.flex}>
              {xs.slice(0, semana ? 2 : 6).map((x) => (
                <Pressable key={x.id} onPress={() => tocar(x)} hitSlop={AREA_EXTRA} style={[s.bloqueDia, { backgroundColor: t.panel, borderColor: t.linea }]} accessibilityRole="button" accessibilityLabel={x.titulo}>
                  <Text style={[LETRA.chica, { color: t.texto }]} numberOfLines={1}>{ICONO[x.capa] ?? '•'}{x.titulo}</Text>
                </Pressable>
              ))}
              {semana && xs.length > 2 ? <Text style={[LETRA.chica, { color: t.tenue }]}>+{xs.length - 2}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
      <ScrollView ref={scroll as never} contentContainerStyle={s.grilla} refreshControl={<RefreshControl refreshing={cargando} onRefresh={traer} tintColor={t.acento} colors={[t.acento]} />}>
        <View style={[s.horas, { height: HORA * 24 }]}>
          <View style={s.horaCol}>
            {Array.from({ length: 24 }, (_, h) => <Text key={h} style={[LETRA.chica, s.horaTxt, { top: h * HORA, color: t.tenue }]}>{String(h).padStart(2, '0')}</Text>)}
          </View>
          {dias.map((d) => {
            const xs = (porDia.get(d) ?? []).filter((x) => x.hora)
            const fondo = carriles(xs.filter((x) => x.fondo))
            const frente = carriles(xs.filter((x) => !x.fondo))
            const min = ahora.getHours() * 60 + ahora.getMinutes()
            return (
              <View key={d} style={[s.colDia, { width: columna, borderColor: t.linea }]}>
                {Array.from({ length: 24 }, (_, h) => <View key={h} style={[s.raya, { top: h * HORA, backgroundColor: t.linea }]} />)}
                {fondo.map((x) => (
                  <View key={x.id} style={[s.fondo, { top: (x.ini / 60) * HORA, height: (x.dur / 60) * HORA, backgroundColor: t.linea }]} pointerEvents="none">
                    {!semana ? <Text style={[LETRA.chica, { color: t.tenue }]} numberOfLines={1}>⏱ {x.titulo}</Text> : null}
                  </View>
                ))}
                {frente.map((x) => (
                  <Pressable
                    key={x.id} onPress={() => tocar(x)} hitSlop={AREA_EXTRA}
                    style={[s.bloque, { top: (x.ini / 60) * HORA, height: Math.max(ESP(5), (x.dur / 60) * HORA - 2), left: (columna / x.carriles) * x.carril, width: columna / x.carriles - 2, backgroundColor: t.panel, borderColor: t.acento }]}
                    accessibilityRole="button" accessibilityLabel={`${x.hora} ${x.titulo}`}
                  >
                    <Text style={[LETRA.chica, { color: t.texto, fontWeight: '600' }]} numberOfLines={Math.max(1, Math.floor(((x.dur / 60) * HORA) / 18))}>
                      {semana ? '' : `${x.hora} `}{ICONO[x.capa] ?? ''}{x.titulo}
                    </Text>
                  </Pressable>
                ))}
                {d === hoy ? <View style={[s.ahora, { top: (min / 60) * HORA, backgroundColor: t.mal }]} pointerEvents="none" /> : null}
              </View>
            )
          })}
        </View>
      </ScrollView>
    </View>
  )
}

/** Un evento rápido: qué, qué día (hoy, mañana o una fecha) y a qué hora (o todo el día). */
function NuevoEvento({ c, abierto, fechaInicial, cerrar }: { c: Credenciales; abierto: boolean; fechaInicial: string; cerrar: (mensaje: string | null) => void }) {
  const t = useTema()
  const [titulo, setTitulo] = useState('')
  const [fecha, setFecha] = useState(fechaInicial)
  const [hora, setHora] = useState('')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { if (abierto) { setTitulo(''); setFecha(fechaInicial); setHora(''); setError(null) } }, [abierto]) // eslint-disable-line react-hooks/exhaustive-deps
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
  vistas: { flexDirection: 'row', marginHorizontal: ESP(4), marginTop: ESP(3), borderWidth: 1, borderRadius: 999, padding: ESP(1) },
  vista: { flex: 1, minHeight: TOQUE - ESP(2), alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  arriba: { flexDirection: 'row', alignItems: 'center', gap: ESP(2), paddingHorizontal: ESP(4), paddingTop: ESP(2) },
  flecha: { minWidth: TOQUE, alignItems: 'center' },
  capas: { flexDirection: 'row', flexWrap: 'wrap', gap: ESP(2), paddingHorizontal: ESP(4), paddingTop: ESP(2) },
  arribaHoja: { flexDirection: 'row', alignItems: 'center', gap: ESP(2) },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(3), paddingVertical: ESP(1) },
  mas: { minHeight: TOQUE, minWidth: TOQUE, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  aviso: { paddingHorizontal: ESP(4), paddingTop: ESP(2) },
  lista: { padding: ESP(4), gap: ESP(4), paddingBottom: ESP(10) },
  vacio: { textAlign: 'center', padding: ESP(8) },
  dia: { gap: ESP(2) },
  renglon: { minHeight: TOQUE, justifyContent: 'center' },
  nombreDia: { textTransform: 'capitalize', letterSpacing: 1, fontWeight: '700' },
  evento: { minHeight: TOQUE + ESP(2), flexDirection: 'row', alignItems: 'center', gap: ESP(3), borderWidth: 1, borderRadius: 12, padding: ESP(3) },
  hora: { minWidth: ESP(12) },
  mes: { padding: ESP(2), gap: ESP(1), paddingBottom: ESP(10) },
  filaMes: { flexDirection: 'row', gap: ESP(1) },
  casilla: { flex: 1, minHeight: TOQUE * 2, borderWidth: 1, borderRadius: 8, padding: ESP(1), overflow: 'hidden' },
  cabezaSemana: { flexDirection: 'row', paddingLeft: ESP(14), paddingRight: ESP(2) },
  diaSemana: { flex: 1, minHeight: TOQUE, alignItems: 'center', justifyContent: 'center' },
  todoElDia: { flexDirection: 'row', gap: ESP(1), paddingHorizontal: ESP(2), paddingVertical: ESP(1), borderBottomWidth: 1 },
  bloqueDia: { borderWidth: 1, borderRadius: 6, paddingHorizontal: ESP(1), marginBottom: ESP(1) },
  grilla: { paddingHorizontal: ESP(2), paddingBottom: ESP(10) },
  horas: { flexDirection: 'row' },
  horaCol: { width: ESP(12) },
  horaTxt: { position: 'absolute', left: 0 },
  colDia: { borderLeftWidth: 1 },
  raya: { position: 'absolute', left: 0, right: 0, height: 1, opacity: 0.6 },
  fondo: { position: 'absolute', left: 0, right: 0, opacity: 0.35, paddingHorizontal: ESP(1) },
  bloque: { position: 'absolute', borderLeftWidth: 3, borderRadius: 6, paddingHorizontal: ESP(1), overflow: 'hidden' },
  ahora: { position: 'absolute', left: 0, right: 0, height: 2 },
  velo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  hoja: { borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, padding: ESP(5), gap: ESP(3), paddingBottom: ESP(9) },
  campo: { ...LETRA.cuerpo, minHeight: TOQUE, borderWidth: 1, borderRadius: 10, paddingHorizontal: ESP(3) },
  guardar: { minHeight: TOQUE + ESP(2), justifyContent: 'center', alignItems: 'center', borderRadius: 12 },
})
