/**
 * Validar en 5 minutos: lo que espera tu ok, de a una tarjeta. Deslizá a la derecha para sí y a la izquierda para no
 * (un gesto marcado: no hay deshacer), o usá los botones; «Después» la deja para otra tanda. Tandas de 12.
 * Mobile 2.11: sin «Después»; «Comentar» deja una nota que nombra personas, proyectos o lo que sea (@Ana, #Huerta: se
 * sugieren al escribir) y queda vinculada; las casi iguales vienen con la tarjeta («×N parecidas») y, si querés, se
 * responden juntas. Sin vibraciones.
 * Mobile 2.10: por defecto «Variado» (mezcla tipos, no repite lo que viste en las últimas 12 horas ni junta dos casi iguales).
 *
 * Mobile 2.19 (Fragua #367): la tarjeta entera se lee (scroll adentro, letra más chica si es larga), las piezas que cita
 * (A y B de un puente del Soñador) son dos bloques que se tocan y abren la pieza, el contador no se corta y los botones
 * tienen aire.
 *
 * Mobile 2.7: arriba, «Filtros» abre un menú para elegir qué tipos ver (uno o varios: lo que soñó, lo que anotó de vos,
 * montos…) y el orden (lo que más pesa, lo más nuevo, lo más viejo o al azar); queda guardado. Desde ahí también se
 * exporta todo: lo ya cribado (con lo que se mostró y qué respondiste) y lo que falta, en un archivo para compartir.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Animated, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { exportarYAvisar } from '../exportar'
import { buscarEntidades, responderTarjeta, traerTanda, type Credenciales, type FiltroTanda, type OrdenTanda, type Tanda, type Tarjeta } from '../api'
import { encolarEvento, fijarAjuste, leerAjuste } from '../almacen'
import { sincronizar } from '../sincronizar'
import { cierreDeTanda, decidirDeslizar, piezasDeTarjeta } from '../logica/validar'
import { LeerPieza } from './Buscar'
import { AREA_EXTRA, ESP, LETRA, TOQUE, useTema } from '../tema'

const ORDENES: { clave: OrdenTanda; nombre: string }[] = [
  { clave: 'variado', nombre: 'Variado' }, { clave: 'peso', nombre: 'Lo que más pesa' }, { clave: 'nuevo', nombre: 'Más nuevo' }, { clave: 'viejo', nombre: 'Más viejo' }, { clave: 'azar', nombre: 'Al azar' },
]
const FILTRO_INICIAL: FiltroTanda = { tipos: [], orden: 'variado' }
// Otra clave (2.10): así el orden por defecto pasa a «Variado» aunque hubieras guardado otro.
const CLAVE = 'validar_filtro2'
const cuando = (t: number | null | undefined) => (t ? new Date(t).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: '2-digit' }) : null)

export function Validar({ c, alCambiar }: { c: Credenciales; alCambiar?: (quedan: number) => void }) {
  const t = useTema()
  const [tanda, setTanda] = useState<Tarjeta[] | null>(null)
  const [tipos, setTipos] = useState<Tanda['tipos']>([])
  const [filtro, setFiltro] = useState<FiltroTanda | null>(null)
  const [verFiltros, setVerFiltros] = useState(false)
  const [i, setI] = useState(0)
  const [quedan, setQuedan] = useState(0)
  const [respondidas, setRespondidas] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [leyendo, setLeyendo] = useState<number | null>(null)
  const [mandando, setMandando] = useState(false)
  // Mobile 2.11: responder también las parecidas (por defecto sí), verlas, y comentar.
  const [juntas, setJuntas] = useState(true)
  const [verParecidas, setVerParecidas] = useState(false)
  const [comentando, setComentando] = useState(false)
  const juntasRef = useRef(true)
  juntasRef.current = juntas
  const pos = useRef(new Animated.ValueXY()).current
  const actual = useRef<{ tarjeta: Tarjeta | null; mandando: boolean }>({ tarjeta: null, mandando: false })

  // El filtro guardado (la primera vez, el de siempre).
  useEffect(() => { void leerAjuste(CLAVE).then((g) => { try { setFiltro(g ? { ...FILTRO_INICIAL, ...JSON.parse(g) } : FILTRO_INICIAL) } catch { setFiltro(FILTRO_INICIAL) } }) }, [])

  const cargar = useCallback(async () => {
    if (!filtro) return
    setError(null)
    setTanda(null)
    try {
      const r = await traerTanda(c, 12, filtro)
      setTanda(r.tarjetas)
      setTipos(r.tipos ?? [])
      const q = filtro.tipos.length && r.filtrado != null ? r.filtrado : r.total
      setQuedan(q)
      setI(0)
      setRespondidas(0)
      alCambiar?.(r.total)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); setTanda([]) }
  }, [c, alCambiar, filtro])
  useEffect(() => { void cargar() }, [cargar])

  const aplicar = (f: FiltroTanda) => { setFiltro(f); void fijarAjuste(CLAVE, JSON.stringify(f)); setVerFiltros(false) }

  const tarjeta = tanda?.[i] ?? null
  actual.current.tarjeta = tarjeta
  actual.current.mandando = mandando

  const siguiente = useCallback(() => { pos.setValue({ x: 0, y: 0 }); setI((x) => x + 1); setJuntas(true) }, [pos])

  const responder = useCallback(async (accion: 'aceptar' | 'descartar' | null) => {
    const x = actual.current.tarjeta
    if (!x || actual.current.mandando) return
    if (!accion) return siguiente()
    setMandando(true)
    try {
      const otras = juntasRef.current ? (x.parecidas ?? []).map((p) => p.id) : []
      await responderTarjeta(c, x, accion, otras)
      setRespondidas((n) => n + 1 + otras.length)
      setQuedan((n) => { const q = Math.max(0, n - 1 - otras.length); alCambiar?.(q); return q })
      siguiente()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      Animated.spring(pos, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start()
    } finally { setMandando(false) }
  }, [c, alCambiar, pos, siguiente])

  const volar = useCallback((accion: 'aceptar' | 'descartar') => {
    Animated.timing(pos, { toValue: { x: accion === 'aceptar' ? 500 : -500, y: 0 }, duration: 180, useNativeDriver: false }).start(() => { void responder(accion) })
  }, [pos, responder])

  const gestos = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderMove: Animated.event([null, { dx: pos.x }], { useNativeDriver: false }),
    onPanResponderRelease: (_, g) => {
      const d = actual.current.mandando ? null : decidirDeslizar(g.dx, g.vx)
      if (d) volar(d)
      else Animated.spring(pos, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start()
    },
    onPanResponderTerminate: () => Animated.spring(pos, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start(),
  })).current

  const nombreFiltro = filtro ? [filtro.tipos.length ? `${filtro.tipos.length} tipo${filtro.tipos.length === 1 ? '' : 's'}` : 'Todo', ORDENES.find((o) => o.clave === filtro.orden)?.nombre].filter(Boolean).join(' · ') : ''
  const cabecera = (
    <View style={s.cabecera}>
      <Text style={[LETRA.chica, { color: t.tenue, flex: 1 }]}>{tarjeta ? `${i + 1}/${tanda!.length} · ` : ''}quedan {quedan.toLocaleString('es-AR')}</Text>
      <Pressable onPress={() => setVerFiltros(true)} style={[s.filtros, { borderColor: filtro && (filtro.tipos.length || filtro.orden !== 'variado') ? t.acento : t.linea }]} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel="Filtros y orden">
        <Text style={[LETRA.chica, { color: t.texto, fontWeight: '700' }]} numberOfLines={1}>⚙ {nombreFiltro}</Text>
      </Pressable>
    </View>
  )
  const menu = filtro ? <MenuFiltros visible={verFiltros} c={c} filtro={filtro} tipos={tipos ?? []} cerrar={() => setVerFiltros(false)} aplicar={aplicar} /> : null

  if (tanda == null) return <View style={s.centro}><ActivityIndicator color={t.acento} />{menu}</View>

  if (!tarjeta) {
    return (
      <View style={s.raiz}>
        {cabecera}
        <View style={[s.centro, { gap: ESP(4) }]}>
          <Text style={[LETRA.titulo, { color: t.texto, textAlign: 'center' }]}>{tanda.length ? 'Listo' : 'Nada para validar'}</Text>
          <Text style={[LETRA.cuerpo, { color: t.tenue, textAlign: 'center' }]}>{tanda.length ? cierreDeTanda(respondidas, quedan) : filtro?.tipos.length ? 'Nada de esos tipos. Probá con otros en ⚙.' : quedan ? 'Lo que espera necesita la pantalla grande (pesar quántomos, nombres del archivo).' : 'Cuando Mastropiero proponga algo, aparece acá.'}</Text>
          {error ? <Text style={[LETRA.chica, { color: t.mal, textAlign: 'center' }]}>{error}</Text> : null}
          <Pressable onPress={() => void cargar()} style={[s.boton, s.ancho, { backgroundColor: t.acento }]} accessibilityRole="button">
            <Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]}>{tanda.length ? 'Otra tanda' : 'Buscar de nuevo'}</Text>
          </Pressable>
        </View>
        {menu}
      </View>
    )
  }

  const citadas = piezasDeTarjeta(tarjeta.sub)
  const giro = pos.x.interpolate({ inputRange: [-240, 0, 240], outputRange: ['-8deg', '0deg', '8deg'] })
  const si = pos.x.interpolate({ inputRange: [0, 110], outputRange: [0, 1], extrapolate: 'clamp' })
  const no = pos.x.interpolate({ inputRange: [-110, 0], outputRange: [1, 0], extrapolate: 'clamp' })
  return (
    <View style={s.raiz}>
      {cabecera}
      <Animated.View {...gestos.panHandlers} style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea, transform: [{ translateX: pos.x }, { rotate: giro }] }]} accessibilityHint="Deslizá a la derecha para sí, a la izquierda para no">
        <Animated.Text style={[LETRA.chica, s.sello, { color: t.ok, borderColor: t.ok, opacity: si, right: ESP(4) }]}>{tarjeta.si.toUpperCase()}</Animated.Text>
        <Animated.Text style={[LETRA.chica, s.sello, { color: t.mal, borderColor: t.mal, opacity: no, left: ESP(4) }]}>{tarjeta.no.toUpperCase()}</Animated.Text>
        <ScrollView style={s.flex} contentContainerStyle={s.contenido} showsVerticalScrollIndicator>
        <Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>{tarjeta.grupo}{cuando(tarjeta.en) ? ` · ${cuando(tarjeta.en)}` : ''}</Text>
        <Text style={[tarjeta.texto.length > 160 ? LETRA.cuerpo : LETRA.titulo, { color: t.texto }]}>{tarjeta.texto}</Text>
        {citadas.resto ? <Text style={[LETRA.cuerpo, { color: t.tenue }]}>{citadas.resto}</Text> : null}
        {citadas.piezas.map((p) => (
          <Pressable key={`${p.lado}-${p.id}`} onPress={() => setLeyendo(p.id)} style={({ pressed }) => [s.pieza, { borderColor: t.linea, backgroundColor: pressed ? t.linea : t.fondo }]} accessibilityRole="button" accessibilityLabel={`Abrir la pieza ${p.lado ?? ''} ${p.titulo}`}>
            {p.lado ? <Text style={[LETRA.cuerpo, s.lado, { color: t.acento }]}>{p.lado}</Text> : null}
            <Text style={[LETRA.chica, s.flex, { color: t.texto }]} numberOfLines={3}>{p.titulo}</Text>
            <Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>Abrir ›</Text>
          </Pressable>
        ))}
        {tarjeta.parecidas?.length ? (
          <View style={s.parecidas}>
            <Pressable onPress={() => setVerParecidas(true)} style={[s.chip, { borderColor: t.acento }]} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel={`Ver las ${tarjeta.parecidas.length} parecidas`}>
              <Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>×{tarjeta.parecidas.length} parecidas</Text>
            </Pressable>
            <Pressable onPress={() => setJuntas((v) => !v)} style={[s.chip, { borderColor: t.linea, backgroundColor: juntas ? t.acento : 'transparent' }]} hitSlop={AREA_EXTRA} accessibilityRole="checkbox" accessibilityState={{ checked: juntas }}>
              <Text style={[LETRA.chica, { color: juntas ? t.sobreAcento : t.texto, fontWeight: '700' }]}>{juntas ? '✓ Responder juntas' : 'Solo esta'}</Text>
            </Pressable>
          </View>
        ) : null}
        </ScrollView>
      </Animated.View>
      {error ? <Text style={[LETRA.chica, { color: t.mal }]}>{error}</Text> : null}
      <View style={s.botones}>
        <Pressable disabled={mandando} onPress={() => volar('descartar')} style={[s.boton, { borderColor: t.mal, borderWidth: 1 }]} accessibilityRole="button" accessibilityLabel={`No: ${tarjeta.no}`}>
          <Text style={[LETRA.cuerpo, { color: t.mal, fontWeight: '700' }]} numberOfLines={1}>✕ {tarjeta.no}</Text>
        </Pressable>
        <Pressable disabled={mandando} onPress={() => setComentando(true)} style={[s.boton, { borderColor: t.linea, borderWidth: 1 }]} accessibilityRole="button" accessibilityLabel="Comentar">
          <Text style={[LETRA.cuerpo, { color: t.texto }]}>💬 Comentar</Text>
        </Pressable>
        <Pressable disabled={mandando} onPress={() => volar('aceptar')} style={[s.boton, { backgroundColor: t.ok }]} accessibilityRole="button" accessibilityLabel={`Sí: ${tarjeta.si}`}>
          <Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]} numberOfLines={1}>✓ {tarjeta.si}</Text>
        </Pressable>
      </View>
      {menu}
      <Comentar c={c} tarjeta={comentando ? tarjeta : null} cerrar={() => setComentando(false)} />
      <LeerPieza c={c} id={leyendo} cerrar={() => setLeyendo(null)} />
      <Modal visible={verParecidas} transparent animationType="slide" onRequestClose={() => setVerParecidas(false)}>
        <Pressable style={s.velo} onPress={() => setVerParecidas(false)} />
        <View style={[s.hoja, { backgroundColor: t.panel, borderColor: t.linea }]}>
          <Text style={[LETRA.chica, s.sub, { color: t.tenue }]}>PARECIDAS · {juntas ? 'SE RESPONDEN JUNTAS' : 'SE RESPONDE SOLO LA TARJETA'}</Text>
          <ScrollView contentContainerStyle={{ gap: ESP(2), paddingTop: ESP(2) }}>
            {tarjeta.parecidas?.map((p) => <Text key={String(p.id)} style={[LETRA.cuerpo, { color: t.texto }]}>· {p.texto}</Text>)}
          </ScrollView>
        </View>
      </Modal>
    </View>
  )
}

/**
 * Comentar una tarjeta: el texto, con sugerencias al escribir @ o # (personas, proyectos, empresas, lugares…); lo
 * elegido queda vinculado. Se guarda sin red (cola) y no responde la tarjeta: después va el sí o el no.
 */
function Comentar({ c, tarjeta, cerrar }: { c: Credenciales; tarjeta: Tarjeta | null; cerrar: () => void }) {
  const t = useTema()
  const [texto, setTexto] = useState('')
  const [elegidas, setElegidas] = useState<{ id: number; nombre: string }[]>([])
  const [sugeridas, setSugeridas] = useState<{ id: number; tipo: string; nombre: string }[]>([])
  useEffect(() => { if (tarjeta) { setTexto(''); setElegidas([]); setSugeridas([]) } }, [tarjeta])
  // La palabra que se está escribiendo, si empieza con @ o #.
  const m = /(?:^|\s)([@#])([^\s@#]{2,})$/.exec(texto)
  const consulta = m ? m[2].replace(/_/g, ' ') : ''
  useEffect(() => {
    if (consulta.length < 2) { setSugeridas([]); return }
    const x = setTimeout(() => { void buscarEntidades(c, consulta).then((r) => setSugeridas(r.entidades.slice(0, 6))).catch(() => {}) }, 250)
    return () => clearTimeout(x)
  }, [consulta, c])
  const elegir = (e: { id: number; nombre: string }) => {
    setTexto((x) => x.replace(/([@#])[^\s@#]{2,}$/, (_, signo) => `${signo}${e.nombre.replace(/\s+/g, '_')} `))
    setElegidas((xs) => (xs.some((y) => y.id === e.id) ? xs : [...xs, e]))
    setSugeridas([])
  }
  const guardar = async () => {
    if (!tarjeta || !texto.trim()) return
    await encolarEvento('validar/comentario', { tipo: tarjeta.tipo, id: tarjeta.id, texto: texto.trim(), sobre: tarjeta.texto, entidades: elegidas.map((e) => e.id) })
    void sincronizar(c)
    cerrar()
  }
  return (
    <Modal visible={!!tarjeta} transparent animationType="slide" onRequestClose={cerrar}>
      <Pressable style={s.velo} onPress={cerrar} />
      <View style={[s.hoja, { backgroundColor: t.panel, borderColor: t.linea, gap: ESP(3) }]}>
        <Text style={[LETRA.chica, { color: t.tenue }]} numberOfLines={2}>Sobre: {tarjeta?.texto}</Text>
        <TextInput value={texto} onChangeText={setTexto} placeholder="Tu comentario… (@persona, #proyecto)" placeholderTextColor={t.tenue} multiline autoFocus style={[LETRA.cuerpo, s.campo, { color: t.texto, borderColor: t.linea }]} />
        {sugeridas.length ? (
          <View style={s.chips}>
            {sugeridas.map((e) => (
              <Pressable key={e.id} onPress={() => elegir(e)} style={[s.chip, { borderColor: t.acento }]} hitSlop={AREA_EXTRA} accessibilityRole="button">
                <Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>{e.nombre} · {e.tipo}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {elegidas.length ? <Text style={[LETRA.chica, { color: t.tenue }]}>Vinculado a: {elegidas.map((e) => e.nombre).join(', ')}</Text> : null}
        <Pressable onPress={guardar} style={[s.boton, { backgroundColor: texto.trim() ? t.acento : t.linea, flex: 0 }]} accessibilityRole="button">
          <Text style={[LETRA.cuerpo, { color: texto.trim() ? t.sobreAcento : t.tenue, fontWeight: '700' }]}>Guardar comentario</Text>
        </Pressable>
      </View>
    </Modal>
  )
}

/** El menú: qué tipos (uno o varios; ninguno = todos), en qué orden, y exportar. */
function MenuFiltros({ visible, c, filtro, tipos, cerrar, aplicar }: { visible: boolean; c: Credenciales; filtro: FiltroTanda; tipos: { tipo: string; nombre: string; n: number }[]; cerrar: () => void; aplicar: (f: FiltroTanda) => void }) {
  const t = useTema()
  const [f, setF] = useState(filtro)
  const [exportando, setExportando] = useState(false)
  useEffect(() => { if (visible) setF(filtro) }, [visible, filtro])
  const alternar = (tipo: string) => setF((x) => ({ ...x, tipos: x.tipos.includes(tipo) ? x.tipos.filter((y) => y !== tipo) : [...x.tipos, tipo] }))
  // Un tipo elegido que hoy no tiene nada igual se muestra (para poder sacarlo).
  const lista = [...tipos, ...f.tipos.filter((x) => !tipos.some((y) => y.tipo === x)).map((x) => ({ tipo: x, nombre: x, n: 0 }))]

  // Mobile 2.16: a tu Drive (dos CSV: lo cribado y lo que falta), no al compartir del teléfono.
  const exportar = async () => {
    setExportando(true)
    try { await exportarYAvisar(c, 'validar') } finally { setExportando(false) }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={cerrar}>
      <Pressable style={s.velo} onPress={cerrar} />
      <View style={[s.hoja, { backgroundColor: t.panel, borderColor: t.linea }]}>
        <ScrollView contentContainerStyle={{ gap: ESP(3) }}>
          <Text style={[LETRA.chica, s.sub, { color: t.tenue }]}>QUÉ VER {f.tipos.length ? '' : '· TODO'}</Text>
          <View style={s.chips}>
            {lista.map((x) => {
              const on = f.tipos.includes(x.tipo)
              return (
                <Pressable key={x.tipo} onPress={() => alternar(x.tipo)} style={[s.chip, { borderColor: on ? t.acento : t.linea, backgroundColor: on ? t.acento : 'transparent' }]} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                  <Text style={[LETRA.chica, { color: on ? t.sobreAcento : t.texto, fontWeight: '600' }]}>{x.nombre} · {x.n}</Text>
                </Pressable>
              )
            })}
          </View>
          {f.tipos.length ? (
            <Pressable onPress={() => setF((x) => ({ ...x, tipos: [] }))} style={s.enlace} accessibilityRole="button">
              <Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>Ver todo</Text>
            </Pressable>
          ) : null}
          <Text style={[LETRA.chica, s.sub, { color: t.tenue }]}>ORDEN</Text>
          <View style={s.chips}>
            {ORDENES.map((o) => (
              <Pressable key={o.clave} onPress={() => setF((x) => ({ ...x, orden: o.clave }))} style={[s.chip, { borderColor: f.orden === o.clave ? t.acento : t.linea, backgroundColor: f.orden === o.clave ? t.acento : 'transparent' }]} accessibilityRole="radio" accessibilityState={{ selected: f.orden === o.clave }}>
                <Text style={[LETRA.chica, { color: f.orden === o.clave ? t.sobreAcento : t.texto, fontWeight: '600' }]}>{o.nombre}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={() => aplicar(f)} style={[s.boton, { backgroundColor: t.acento }]} accessibilityRole="button">
            <Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]}>Aplicar</Text>
          </Pressable>
          <Pressable onPress={exportar} disabled={exportando} style={[s.boton, { borderColor: t.linea, borderWidth: 1 }]} accessibilityRole="button">
            <Text style={[LETRA.cuerpo, { color: t.texto }]}>{exportando ? 'Exportando…' : '⤓ A tu Drive: lo cribado y lo que falta'}</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  raiz: { flex: 1, padding: ESP(4), gap: ESP(4) },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: ESP(6) },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: ESP(2) },
  filtros: { borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(3), paddingVertical: ESP(1), maxWidth: '50%' },
  tarjeta: { flex: 1, borderWidth: 1, borderRadius: 16, paddingHorizontal: ESP(5), paddingTop: ESP(10), paddingBottom: ESP(3) },
  flex: { flex: 1 },
  contenido: { flexGrow: 1, justifyContent: 'center', gap: ESP(3), paddingBottom: ESP(2) },
  pieza: { minHeight: TOQUE + ESP(2), flexDirection: 'row', alignItems: 'center', gap: ESP(3), borderWidth: 1, borderRadius: 12, padding: ESP(3) },
  lado: { fontWeight: '800', minWidth: ESP(4), textAlign: 'center' },
  sello: { position: 'absolute', top: ESP(4), borderWidth: 2, borderRadius: 8, paddingVertical: ESP(1), paddingHorizontal: ESP(2), fontWeight: '800', letterSpacing: 1 },
  botones: { flexDirection: 'row', gap: ESP(3), paddingBottom: ESP(2) },
  boton: { flex: 1, minHeight: TOQUE + ESP(2), borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: ESP(2) },
  ancho: { alignSelf: 'stretch' },
  velo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  hoja: { maxHeight: '80%', borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, padding: ESP(5), paddingBottom: ESP(9) },
  sub: { letterSpacing: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: ESP(2) },
  chip: { minHeight: TOQUE - ESP(2), justifyContent: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(3) },
  enlace: { minHeight: TOQUE, justifyContent: 'center' },
  parecidas: { flexDirection: 'row', flexWrap: 'wrap', gap: ESP(2), marginTop: ESP(2) },
  campo: { minHeight: TOQUE * 2, maxHeight: 200, borderWidth: 1, borderRadius: 12, padding: ESP(3), textAlignVertical: 'top' },
})
