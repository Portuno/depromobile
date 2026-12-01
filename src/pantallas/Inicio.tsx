/**
 * Inicio (Mobile 2.13): el tablero al abrir la app. Lo de ahora y lo pendiente, y botones directos.
 * - Ahora: la banda de la run (con su barra que se llena), lo próximo de la agenda y lo que queda de hoy, lo que suena.
 * - Pendiente: lo que espera en Validar, los correos sin leer y las conexiones (todo bien, o cuáles fallan y por qué).
 * - Botones directos. Mantener apretado hace lo rápido: 💬 dicta, 💶 anota un gasto en una línea, 🛒 suma compras.
 * Se dibuja al instante con lo guardado (el tablero de la última vez) y se pone al día solo.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Animated, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { traerTablero, type Credenciales, type RunTelefono, type Tablero } from '../api'
import { encolarEvento, fijarAjuste, leerAjuste, leerChat } from '../almacen'
import { suenoPendiente } from '../manana'
import { alCambiarRun, runGuardada } from '../run'
import { faltan } from '../logica/run'
import { avanceDeBanda, cuandoEs, gastoDe, itemsDeCompra, sonandoAhora } from '../logica/tablero'
import { MODULOS, type Modulo } from '../modulos'
import { ultimoSonando, type UltimoSonando } from '../sonando'
import { alCambiar, sincronizar } from '../sincronizar'
import { AREA_EXTRA, ESP, LETRA, TOQUE, useTema } from '../tema'

const CACHE = 'tablero_cache'
const fechaLarga = (ms: number) => new Date(ms).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })

type Rapida = 'gasto' | 'compras'
const DIRECTOS: { m: Modulo; rapida?: Rapida | 'dictar' }[] = [
  { m: 'hoy', rapida: 'dictar' }, { m: 'plata', rapida: 'gasto' }, { m: 'compras', rapida: 'compras' },
  { m: 'validar' }, { m: 'buscar' }, { m: 'run' },
]

/** Una tarjeta que entra (sube y aparece), escalonada por su lugar. */
function Entra({ i, children }: { i: number; children: ReactNode }) {
  const v = useRef(new Animated.Value(0)).current
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 260, delay: i * 50, useNativeDriver: true }).start() }, [v, i])
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>{children}</Animated.View>
}

/** La barra que se llena (la banda de la run). */
function Barra({ avance, color, fondo }: { avance: number; color: string; fondo: string }) {
  const v = useRef(new Animated.Value(0)).current
  useEffect(() => { Animated.timing(v, { toValue: avance, duration: 700, useNativeDriver: false }).start() }, [v, avance])
  return (
    <View style={[s.barra, { backgroundColor: fondo }]}>
      <Animated.View style={[s.relleno, { backgroundColor: color, width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
    </View>
  )
}

export function Inicio({ c, irA, dictar, avisar }: { c: Credenciales; irA: (m: Modulo) => void; dictar: () => void; avisar: (t: string) => void }) {
  const t = useTema()
  const [tb, setTb] = useState<Tablero | null>(null)
  const [run, setRun] = useState<RunTelefono | null>(null)
  const [validar, setValidar] = useState(0)
  const [sueno, setSueno] = useState(false)
  const [suena, setSuena] = useState<UltimoSonando | null>(null)
  const [ahora, setAhora] = useState(Date.now())
  const [tirando, setTirando] = useState(false)
  const [verConexiones, setVerConexiones] = useState(false)
  const [rapida, setRapida] = useState<Rapida | null>(null)

  const local = useCallback(async () => {
    setValidar((await leerChat()).paraValidar)
    setSueno(await suenoPendiente())
    setSuena(await ultimoSonando())
    setAhora(Date.now())
  }, [])
  const traer = useCallback(async () => {
    try { const x = await traerTablero(c); setTb(x); void fijarAjuste(CACHE, JSON.stringify(x)) } catch { /* sin red: lo guardado */ }
  }, [c])
  useEffect(() => {
    void leerAjuste(CACHE).then((g) => { if (g) try { setTb(JSON.parse(g)) } catch { /* roto */ } })
    void runGuardada().then(setRun)
    void local()
    void traer()
    const sacarRun = alCambiarRun(setRun)
    const sacar = alCambiar(() => { void local() })
    const x = setInterval(() => { void local(); void traer() }, 60_000)
    return () => { sacarRun(); sacar(); clearInterval(x) }
  }, [local, traer])

  const actualizar = async () => { setTirando(true); try { await sincronizar(c); await Promise.all([traer(), local()]) } finally { setTirando(false) } }

  const banda = run?.run ? run.bandas.find((b) => b.id === run.ahora) ?? null : null
  const proximo = tb?.agenda.proximo ?? null
  const restoHoy = (tb?.agenda.hoy ?? []).filter((e) => e !== proximo && !(proximo && e.titulo === proximo.titulo && e.hora === proximo.hora)).slice(0, 3)
  const sonando = sonandoAhora(suena, ahora)
  const fallan = (tb?.conexiones ?? []).filter((x) => !x.ok)
  let n = 0

  return (
    <ScrollView style={{ backgroundColor: t.fondo }} contentContainerStyle={s.raiz} refreshControl={<RefreshControl refreshing={tirando} onRefresh={actualizar} tintColor={t.acento} colors={[t.acento]} />}>
      <Text style={[LETRA.chica, s.fecha, { color: t.tenue }]}>{fechaLarga(ahora)}</Text>

      {banda && run?.run ? (
        <Entra i={n++}>
          <Pressable onPress={() => irA('run')} style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.acento }]} accessibilityRole="button">
            <View style={s.fila}>
              <Text style={LETRA.titulo}>⏱</Text>
              <Text style={[LETRA.cuerpo, s.flex, { color: t.texto, fontWeight: '700' }]} numberOfLines={2}>{banda.titulo}</Text>
              <Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>{faltan(run.run.fecha, banda.fin, ahora)}</Text>
            </View>
            <Barra avance={avanceDeBanda(run.run.fecha, banda.inicio, banda.fin, ahora)} color={t.acento} fondo={t.linea} />
          </Pressable>
        </Entra>
      ) : null}

      {proximo || restoHoy.length ? (
        <Entra i={n++}>
          <Pressable onPress={() => { if (proximo?.url) void Linking.openURL(proximo.url).catch(() => {}) }} style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea }]} accessibilityRole="button">
            {proximo ? (
              <View style={s.fila}>
                <Text style={LETRA.titulo}>📅</Text>
                <View style={s.flex}>
                  <Text style={[LETRA.cuerpo, { color: t.texto, fontWeight: '700' }]} numberOfLines={2}>{proximo.titulo}</Text>
                  {proximo.lugar ? <Text style={[LETRA.chica, { color: t.tenue }]} numberOfLines={1}>{proximo.lugar}</Text> : null}
                </View>
                <Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>{cuandoEs(proximo, ahora)}</Text>
              </View>
            ) : null}
            {restoHoy.map((e, i) => (
              <View key={i} style={s.fila}>
                <Text style={[LETRA.chica, s.hora, { color: t.tenue }]}>{e.hora ?? 'día'}</Text>
                <Text style={[LETRA.chica, s.flex, { color: t.texto }]} numberOfLines={1}>{e.titulo}</Text>
              </View>
            ))}
          </Pressable>
        </Entra>
      ) : null}

      {sonando ? (
        <Entra i={n++}>
          <View style={[s.tarjeta, s.fila, { backgroundColor: t.panel, borderColor: t.linea }]}>
            <Text style={LETRA.titulo}>🎵</Text>
            <View style={s.flex}>
              <Text style={[LETRA.cuerpo, { color: t.texto, fontWeight: '700' }]} numberOfLines={1}>{sonando.tema}</Text>
              <Text style={[LETRA.chica, { color: t.tenue }]} numberOfLines={1}>{sonando.artista}</Text>
            </View>
          </View>
        </Entra>
      ) : null}

      {sueno ? (
        <Entra i={n++}>
          <Pressable onPress={() => irA('sueno')} style={[s.tarjeta, s.fila, { backgroundColor: t.panel, borderColor: t.linea }]} accessibilityRole="button">
            <Text style={LETRA.titulo}>🌙</Text>
            <Text style={[LETRA.cuerpo, s.flex, { color: t.texto, fontWeight: '700' }]}>¿Soñaste algo?</Text>
            <Text style={[LETRA.chica, { color: t.acento }]}>›</Text>
          </Pressable>
        </Entra>
      ) : null}

      <Entra i={n++}>
        <View style={s.pendientes}>
          <Pressable onPress={() => irA('validar')} style={[s.cuadro, { backgroundColor: t.panel, borderColor: validar ? t.acento : t.linea }]} accessibilityRole="button" accessibilityLabel={`Validar: ${validar} esperan`}>
            <Text style={[LETRA.grande, { color: validar ? t.acento : t.tenue, fontWeight: '700' }]}>{validar.toLocaleString('es-AR')}</Text>
            <Text style={[LETRA.chica, { color: t.tenue }]}>✅ validar</Text>
          </Pressable>
          <Pressable onPress={() => void Linking.openURL('https://mail.google.com/mail/u/0/#inbox').catch(() => {})} disabled={!tb?.correo.conectado} style={[s.cuadro, { backgroundColor: t.panel, borderColor: tb?.correo.noLeidos ? t.acento : t.linea }]} accessibilityRole="button" accessibilityLabel={`Correo: ${tb?.correo.noLeidos ?? 0} sin leer`}>
            <Text style={[LETRA.grande, { color: tb?.correo.noLeidos ? t.acento : t.tenue, fontWeight: '700' }]}>{tb?.correo.conectado ? tb.correo.noLeidos : '–'}</Text>
            <Text style={[LETRA.chica, { color: t.tenue }]}>✉️ sin leer</Text>
          </Pressable>
          <Pressable onPress={() => setVerConexiones((v) => !v)} style={[s.cuadro, { backgroundColor: t.panel, borderColor: fallan.length ? t.mal : t.linea }]} accessibilityRole="button" accessibilityLabel={fallan.length ? `${fallan.length} conexiones fallan` : 'Conexiones bien'}>
            <Text style={[LETRA.grande, { color: fallan.length ? t.mal : t.ok, fontWeight: '700' }]}>{tb ? (fallan.length ? fallan.length : '✓') : '–'}</Text>
            <Text style={[LETRA.chica, { color: t.tenue }]}>🔌 conexiones</Text>
          </Pressable>
        </View>
      </Entra>
      {verConexiones && tb ? (
        <View style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea }]}>
          {tb.conexiones.map((x) => (
            <View key={x.id} style={s.fila}>
              <Text style={[LETRA.cuerpo, { color: x.ok ? t.ok : t.mal }]}>{x.ok ? '●' : '○'}</Text>
              <Text style={[LETRA.cuerpo, { color: t.texto, fontWeight: '600' }]}>{x.nombre}</Text>
              <Text style={[LETRA.chica, s.flex, { color: t.tenue, textAlign: 'right' }]} numberOfLines={2}>{x.detalle ?? ''}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Entra i={n++}>
        <View style={s.directos}>
          {DIRECTOS.map((d) => (
            <Pressable
              key={d.m}
              onPress={() => irA(d.m)}
              onLongPress={d.rapida ? () => (d.rapida === 'dictar' ? dictar() : setRapida(d.rapida as Rapida)) : undefined}
              delayLongPress={350}
              style={({ pressed }) => [s.directo, { backgroundColor: t.panel, borderColor: t.linea, transform: [{ scale: pressed ? 0.96 : 1 }] }]}
              accessibilityRole="button"
              accessibilityLabel={MODULOS[d.m].nombre}
              accessibilityHint={d.rapida === 'dictar' ? 'Mantené apretado para dictar' : d.rapida === 'gasto' ? 'Mantené apretado para anotar un gasto' : d.rapida === 'compras' ? 'Mantené apretado para sumar a compras' : undefined}
            >
              <Text style={LETRA.titulo}>{MODULOS[d.m].icono}</Text>
              <Text style={[LETRA.chica, { color: t.texto, fontWeight: '700' }]}>{MODULOS[d.m].nombre}</Text>
            </Pressable>
          ))}
        </View>
      </Entra>

      <AccionRapida c={c} tipo={rapida} cerrar={(m) => { setRapida(null); if (m) avisar(m) }} />
    </ScrollView>
  )
}

/** Lo rápido de mantener apretado: un gasto («12,50 café») o compras («pan, leche y huevos») en una línea. */
function AccionRapida({ c, tipo, cerrar }: { c: Credenciales; tipo: Rapida | null; cerrar: (mensaje: string | null) => void }) {
  const t = useTema()
  const [texto, setTexto] = useState('')
  useEffect(() => { if (tipo) setTexto('') }, [tipo])
  const gasto = tipo === 'gasto' ? gastoDe(texto) : null
  const items = tipo === 'compras' ? itemsDeCompra(texto) : []
  const valido = tipo === 'gasto' ? !!gasto : items.length > 0
  const guardar = async () => {
    if (!valido) return
    if (gasto) await encolarEvento('plata', { monto: -gasto.monto, descripcion: gasto.descripcion || 'Gasto', categoria: null })
    else await encolarEvento('compras', { items: items.map((item) => ({ item })) })
    void sincronizar(c)
    cerrar(gasto ? `Anotado: −${gasto.monto.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : `A compras: ${items.join(', ')}`)
  }
  return (
    <Modal visible={!!tipo} transparent animationType="slide" onRequestClose={() => cerrar(null)}>
      <Pressable style={s.velo} onPress={() => cerrar(null)} />
      <View style={[s.hoja, { backgroundColor: t.panel, borderColor: t.linea }]}>
        <Text style={[LETRA.titulo, { color: t.texto, fontWeight: '700' }]}>{tipo === 'gasto' ? '💶 Gasto' : '🛒 Compras'}</Text>
        <TextInput value={texto} onChangeText={setTexto} autoFocus onSubmitEditing={guardar} returnKeyType="done" placeholder={tipo === 'gasto' ? '12,50 café' : 'pan, leche y huevos'} placeholderTextColor={t.tenue} style={[s.campo, { color: t.texto, borderColor: t.linea }]} />
        <Pressable onPress={guardar} disabled={!valido} style={[s.guardar, { backgroundColor: valido ? t.acento : t.linea }]} accessibilityRole="button">
          <Text style={[LETRA.cuerpo, { color: valido ? t.sobreAcento : t.tenue, fontWeight: '700' }]}>Guardar</Text>
        </Pressable>
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  raiz: { padding: ESP(4), gap: ESP(3), paddingBottom: ESP(8) },
  fecha: { textTransform: 'capitalize', letterSpacing: 1 },
  flex: { flex: 1 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: ESP(3) },
  hora: { minWidth: ESP(10) },
  tarjeta: { minHeight: TOQUE, borderWidth: 1, borderRadius: 16, padding: ESP(4), gap: ESP(2) },
  barra: { height: 4, borderRadius: 2, overflow: 'hidden' },
  relleno: { height: 4, borderRadius: 2 },
  pendientes: { flexDirection: 'row', gap: ESP(3) },
  cuadro: { flex: 1, minHeight: TOQUE * 2, borderWidth: 1, borderRadius: 16, padding: ESP(3), justifyContent: 'space-between' },
  directos: { flexDirection: 'row', flexWrap: 'wrap', gap: ESP(3) },
  directo: { flexBasis: '30%', flexGrow: 1, minHeight: TOQUE * 2, borderWidth: 1, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: ESP(1) },
  velo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  hoja: { borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, padding: ESP(5), gap: ESP(3), paddingBottom: ESP(9) },
  campo: { ...LETRA.cuerpo, minHeight: TOQUE, borderWidth: 1, borderRadius: 10, paddingHorizontal: ESP(3) },
  guardar: { minHeight: TOQUE + ESP(2), justifyContent: 'center', alignItems: 'center', borderRadius: 12 },
})
