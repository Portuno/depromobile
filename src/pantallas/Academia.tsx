/**
 * La Academia en el teléfono (por ahora, solo la práctica). La misma práctica de la web, sobre el mismo perfil: 12
 * preguntas de un dominio y nivel, se aprueba con 8; lo que aprueba acá aparece en la web y al revés.
 * Siempre en Frutiger Aero (agua y cielo, vidrio y brillo), sea cual sea el tema de la app: pantalla entera, la pregunta
 * arriba al medio, grande, en el 40 % de la pantalla; debajo, las cuatro opciones en una grilla de 2 × 2.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { anotarTanda, traerPractica, traerTemasPx, type CasaPx, type Credenciales, type TandaPx } from '../api'
import { ESP, LETRA, TOQUE } from '../tema'

// Frutiger Aero de noche: el agua profunda, el aqua que brilla, vidrio claro encima.
const A = {
  fondo: '#03202c', texto: '#ebfcff', tenue: '#b5e6f2', aqua: '#41d3ea', vidrio: 'rgba(255,255,255,0.10)', borde: 'rgba(190,245,255,0.38)',
  ok: '#1f9e5a', mal: '#c2413b', sobre: '#022029',
  cielo: 'linear-gradient(180deg, #0b5d80 0%, #06374d 38%, #03202c 72%, #021820 100%)',
  boton: 'linear-gradient(180deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.12) 46%, rgba(255,255,255,0) 52%), linear-gradient(180deg, #23a9cf 0%, #0d6f93 100%)',
  bien: 'linear-gradient(180deg, rgba(255,255,255,0.40) 0%, rgba(255,255,255,0.10) 46%, rgba(255,255,255,0) 52%), linear-gradient(180deg, #3cc97c 0%, #157a43 100%)',
  error: 'linear-gradient(180deg, rgba(255,255,255,0.36) 0%, rgba(255,255,255,0.08) 46%, rgba(255,255,255,0) 52%), linear-gradient(180deg, #e0605a 0%, #9a2a25 100%)',
  brillo: 'linear-gradient(180deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.04) 40%, rgba(255,255,255,0) 60%)',
  sombra: '0 6px 18px rgba(0, 20, 30, 0.55)',
}
const F = { cuerpo: 'IstokWeb_400Regular', negrita: 'IstokWeb_700Bold' }

type Fin = { ok: number; tot: number; paso: boolean; minimo: number; aprobado: boolean }

export function Academia({ c, cerrar }: { c: Credenciales; cerrar: () => void }) {
  const alto = useWindowDimensions().height
  const [t, setT] = useState<TandaPx | null>(null)
  const [i, setI] = useState(0)
  const [ans, setAns] = useState<Record<number, number>>({})
  const [fin, setFin] = useState<Fin | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [elegir, setElegir] = useState(false)
  const pedido = useRef(0)

  const cargar = useCallback(async (o: { dom?: string; n?: number; azar?: boolean } = {}) => {
    const yo = ++pedido.current
    setCargando(true); setError(null); setFin(null); setI(0); setAns({})
    try {
      const x = await traerPractica(c, o)
      if (yo !== pedido.current) return
      setT(x)
    } catch (e) { if (yo === pedido.current) setError(e instanceof Error ? e.message : String(e)) }
    finally { if (yo === pedido.current) setCargando(false) }
  }, [c])
  useEffect(() => { void cargar() }, [cargar])
  // Preparando: la nube escribe las preguntas que faltan; se vuelve a pedir el mismo nivel.
  useEffect(() => {
    if (!t?.preparando) return
    const x = setTimeout(() => void cargar({ dom: t.tema.dom, n: t.tema.n }), 6000)
    return () => clearTimeout(x)
  }, [t, cargar])

  const items = t?.preguntas ?? []
  const it = items[i]
  const elegida = ans[i]
  const contestada = elegida != null

  const terminar = useCallback(async (todas: Record<number, number>) => {
    if (!t) return
    const respuestas = items.map((x, k) => ({ id: x.id, ok: todas[k] === x.c }))
    const ok = respuestas.filter((r) => r.ok).length
    setFin({ ok, tot: items.length, paso: ok >= t.aprueba, minimo: t.aprueba, aprobado: false })
    try {
      const r = await anotarTanda(c, { dom: t.tema.dom, n: t.tema.n, respuestas })
      setFin({ ok: r.ok, tot: r.tot, paso: r.paso, minimo: r.minimo, aprobado: false })
      setT((y) => (y ? { ...y, tema: r.tema } : y))
    } catch (e) { setError(`No se guardó en tu cuenta: ${e instanceof Error ? e.message : String(e)}`) }
  }, [c, t, items])

  const siguiente = () => { if (i + 1 >= items.length) void terminar(ans); else setI(i + 1) }
  const aprobar = async () => {
    if (!t) return
    try { const r = await anotarTanda(c, { dom: t.tema.dom, n: t.tema.n, aprobar: true }); setT({ ...t, tema: r.tema }); setFin((f) => (f ? { ...f, aprobado: true } : f)) }
    catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }

  const tema = t?.tema
  return (
    <Modal visible animationType="fade" onRequestClose={cerrar} statusBarTranslucent>
      <View style={[s.raiz, { backgroundImage: A.cielo }]}>
        <View style={[s.burbuja, { top: ESP(20), left: -ESP(10), width: ESP(40), height: ESP(40) }]} />
        <View style={[s.burbuja, { top: ESP(52), right: -ESP(8), width: ESP(28), height: ESP(28) }]} />
        <View style={[s.burbuja, { bottom: ESP(30), left: ESP(12), width: ESP(16), height: ESP(16) }]} />
        <SafeAreaView edges={['top', 'bottom']} style={s.cuerpo}>
          <View style={s.arriba}>
            <Pressable onPress={cerrar} hitSlop={ESP(3)} accessibilityRole="button" accessibilityLabel="Cerrar la Academia">
              <Text style={[LETRA.titulo, { color: A.tenue, fontFamily: F.negrita }]}>‹</Text>
            </Pressable>
            <Pressable onPress={() => setElegir(true)} style={s.chip} accessibilityRole="button" accessibilityLabel="Elegir tema y nivel">
              <Text style={[LETRA.chica, { color: A.texto, fontFamily: F.negrita }]} numberOfLines={1}>{tema ? `${tema.nombre} · N${tema.n}` : 'Academia'}</Text>
            </Pressable>
            <Text style={[LETRA.chica, { color: A.tenue, fontFamily: F.cuerpo }]}>{items.length && !fin ? `${i + 1}/${items.length}` : ''}</Text>
            <Pressable onPress={() => void cargar({ azar: true })} hitSlop={ESP(3)} accessibilityRole="button" accessibilityLabel="Tema al azar">
              <Text style={[LETRA.titulo, { color: A.tenue }]}>🎲</Text>
            </Pressable>
          </View>
          {items.length && !fin ? <View style={s.progreso}><View style={[s.barra, { width: `${(100 * (i + (contestada ? 1 : 0))) / items.length}%` }]} /></View> : null}

          {error ? <Text style={[LETRA.chica, s.aviso, { color: '#ffd0cc', fontFamily: F.cuerpo }]}>{error}</Text> : null}

          {cargando && !t ? <View style={s.centro}><ActivityIndicator color={A.aqua} size="large" /></View>
            : t?.preparando || (!items.length && t) ? (
              <View style={s.centro}>
                {t.preparando ? <ActivityIndicator color={A.aqua} size="large" /> : null}
                <Text style={[LETRA.titulo, { color: A.texto, fontFamily: F.negrita, textAlign: 'center' }]}>{t.preparando ? 'Preparando preguntas' : 'Este nivel no tiene preguntas'}</Text>
                <Pressable onPress={() => setElegir(true)} style={[s.accion, { backgroundImage: A.boton, boxShadow: A.sombra }]} accessibilityRole="button">
                  <Text style={[LETRA.cuerpo, s.textoBoton]}>Otro tema</Text>
                </Pressable>
              </View>
            ) : fin && t ? (
              <ScrollView contentContainerStyle={s.fin}>
                <Text style={[LETRA.grande, { color: A.texto, fontFamily: F.negrita, textAlign: 'center' }]}>{fin.ok} de {fin.tot}</Text>
                <Text style={[LETRA.titulo, { color: fin.paso ? '#9ff0bf' : '#ffc2bd', fontFamily: F.negrita, textAlign: 'center' }]}>
                  {fin.paso ? (fin.aprobado || t.tema.verificado >= t.tema.n ? `Nivel ${t.tema.n} aprobado` : 'Pasaste') : `Hacen falta ${fin.minimo}`}
                </Text>
                {fin.paso && !fin.aprobado && t.tema.verificado < t.tema.n ? (
                  <Pressable onPress={() => void aprobar()} style={[s.accion, { backgroundImage: A.bien, boxShadow: A.sombra }]} accessibilityRole="button">
                    <Text style={[LETRA.cuerpo, s.textoBoton]}>Dar el nivel {t.tema.n} por aprobado</Text>
                  </Pressable>
                ) : null}
                <View style={s.filaFin}>
                  <Pressable onPress={() => void cargar({ dom: t.tema.dom, n: t.tema.n })} style={[s.accion, s.mitad, { backgroundImage: A.boton, boxShadow: A.sombra }]} accessibilityRole="button">
                    <Text style={[LETRA.cuerpo, s.textoBoton]}>Otra tanda</Text>
                  </Pressable>
                  {fin.paso && t.tema.n < 6 ? (
                    <Pressable onPress={() => void cargar({ dom: t.tema.dom, n: t.tema.n + 1 })} style={[s.accion, s.mitad, { backgroundImage: A.boton, boxShadow: A.sombra }]} accessibilityRole="button">
                      <Text style={[LETRA.cuerpo, s.textoBoton]}>Nivel {t.tema.n + 1}</Text>
                    </Pressable>
                  ) : null}
                </View>
                {items.map((x, k) => (ans[k] !== x.c ? (
                  <View key={x.id} style={s.repaso}>
                    <Text style={[LETRA.cuerpo, { color: A.texto, fontFamily: F.negrita }]}>{x.q}</Text>
                    <Text style={[LETRA.chica, { color: '#9ff0bf', fontFamily: F.cuerpo }]}>{x.ops[x.c]}</Text>
                    {x.ex ? <Text style={[LETRA.chica, { color: A.tenue, fontFamily: F.cuerpo }]}>{x.ex}</Text> : null}
                  </View>
                ) : null))}
              </ScrollView>
            ) : it ? (
              <View style={s.juego}>
                <View style={[s.pregunta, { height: alto * 0.4, backgroundImage: A.brillo }]}>
                  <Text style={[LETRA.grande, s.textoPregunta]} adjustsFontSizeToFit minimumFontScale={0.55} numberOfLines={9}>{it.q}</Text>
                </View>
                <View style={s.grilla}>
                  {[0, 2].map((fila) => (
                    <View key={fila} style={s.fila}>
                      {it.ops.slice(fila, fila + 2).map((o, j) => {
                        const k = fila + j
                        const fondo = !contestada ? A.boton : k === it.c ? A.bien : k === elegida ? A.error : A.boton
                        const apagada = contestada && k !== it.c && k !== elegida
                        return (
                          <Pressable key={k} disabled={contestada} onPress={() => setAns({ ...ans, [i]: k })}
                            style={[s.opcion, { backgroundImage: fondo, boxShadow: A.sombra, opacity: apagada ? 0.45 : 1 }]}
                            accessibilityRole="button" accessibilityLabel={`Opción ${k + 1}: ${o}`}>
                            <Text style={[LETRA.cuerpo, s.textoOpcion]} adjustsFontSizeToFit minimumFontScale={0.6} numberOfLines={6}>{o}</Text>
                          </Pressable>
                        )
                      })}
                    </View>
                  ))}
                </View>
                <View style={s.pie}>
                  {contestada ? (
                    <>
                      {elegida !== it.c && it.ex ? <Text style={[LETRA.chica, { color: A.tenue, fontFamily: F.cuerpo }]} numberOfLines={3}>{it.ex}</Text> : null}
                      <Pressable onPress={siguiente} style={[s.accion, { backgroundImage: A.boton, boxShadow: A.sombra }]} accessibilityRole="button">
                        <Text style={[LETRA.cuerpo, s.textoBoton]}>{i + 1 >= items.length ? 'Ver resultado' : 'Siguiente'}</Text>
                      </Pressable>
                    </>
                  ) : null}
                </View>
              </View>
            ) : null}
        </SafeAreaView>
      </View>
      {elegir ? <Elegir c={c} actual={tema ?? null} cerrar={() => setElegir(false)} elegido={(dom, n) => { setElegir(false); void cargar({ dom, n }) }} /> : null}
    </Modal>
  )
}

/** Elegir qué practicar: el nivel del tema de ahora y todos los dominios por casa (con su nivel aprobado). */
function Elegir({ c, actual, cerrar, elegido }: { c: Credenciales; actual: { dom: string; n: number; nombre: string } | null; cerrar: () => void; elegido: (dom: string, n?: number) => void }) {
  const [casas, setCasas] = useState<CasaPx[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { traerTemasPx(c).then((x) => setCasas(x.casas)).catch((e) => setError(e instanceof Error ? e.message : String(e))) }, [c])
  return (
    <Modal visible transparent animationType="slide" onRequestClose={cerrar}>
      <View style={[s.hoja, { backgroundImage: A.cielo }]}>
        <View style={s.arriba}>
          <Text style={[LETRA.titulo, { color: A.texto, fontFamily: F.negrita }]}>Practicar</Text>
          <Pressable onPress={cerrar} hitSlop={ESP(3)} accessibilityRole="button" accessibilityLabel="Cerrar">
            <Text style={[LETRA.titulo, { color: A.tenue }]}>✕</Text>
          </Pressable>
        </View>
        {actual ? (
          <View style={s.niveles}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <Pressable key={n} onPress={() => elegido(actual.dom, n)} style={[s.nivel, { backgroundImage: n === actual.n ? A.boton : undefined }]} accessibilityRole="button" accessibilityLabel={`Nivel ${n}`}>
                <Text style={[LETRA.cuerpo, { color: A.texto, fontFamily: F.negrita }]}>{n}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {error ? <Text style={[LETRA.chica, { color: '#ffd0cc' }]}>{error}</Text> : null}
        {!casas && !error ? <ActivityIndicator color={A.aqua} /> : null}
        <ScrollView contentContainerStyle={{ gap: ESP(4), paddingBottom: ESP(8) }}>
          {(casas ?? []).map((k) => (
            <View key={k.id} style={{ gap: ESP(2) }}>
              <Text style={[LETRA.chica, { color: A.tenue, fontFamily: F.negrita, letterSpacing: 1 }]}>{k.nombre.toUpperCase()}</Text>
              {k.dominios.map((d) => (
                <Pressable key={d.id} onPress={() => elegido(d.id)} style={[s.dominio, d.id === actual?.dom ? { borderColor: A.aqua } : null]} accessibilityRole="button">
                  <Text style={[LETRA.cuerpo, { color: A.texto, fontFamily: F.cuerpo, flex: 1 }]} numberOfLines={1}>{d.nombre}</Text>
                  {d.verificado ? <Text style={[LETRA.chica, { color: '#9ff0bf', fontFamily: F.negrita }]}>✓{d.verificado}</Text> : null}
                </Pressable>
              ))}
            </View>
          ))}
        </ScrollView>
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: A.fondo, overflow: 'hidden' },
  burbuja: { position: 'absolute', borderRadius: 999, borderWidth: 1, borderColor: 'rgba(200,250,255,0.18)', backgroundColor: 'rgba(160,240,255,0.06)' },
  cuerpo: { flex: 1, paddingHorizontal: ESP(4), gap: ESP(2) },
  arriba: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: ESP(3), paddingTop: ESP(2) },
  chip: { flex: 1, minHeight: TOQUE, justifyContent: 'center', alignItems: 'center', paddingHorizontal: ESP(3), borderRadius: 999, borderWidth: 1, borderColor: A.borde, backgroundColor: A.vidrio },
  progreso: { height: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  barra: { height: 4, borderRadius: 999, backgroundColor: A.aqua },
  aviso: { textAlign: 'center' },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: ESP(4) },
  juego: { flex: 1, gap: ESP(3) },
  pregunta: { justifyContent: 'center', alignItems: 'center', padding: ESP(4), borderRadius: 24, borderWidth: 1, borderColor: A.borde, backgroundColor: A.vidrio },
  textoPregunta: { color: A.texto, fontFamily: F.negrita, textAlign: 'center', textShadowColor: 'rgba(0,40,60,0.6)', textShadowRadius: 8 },
  grilla: { flex: 1, gap: ESP(3) },
  fila: { flex: 1, flexDirection: 'row', gap: ESP(3) },
  opcion: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: ESP(3), borderRadius: 20, borderWidth: 1, borderColor: 'rgba(220,252,255,0.55)' },
  textoOpcion: { color: '#ffffff', fontFamily: F.negrita, textAlign: 'center', textShadowColor: 'rgba(0,30,45,0.7)', textShadowRadius: 4 },
  pie: { minHeight: TOQUE + ESP(8), gap: ESP(2), justifyContent: 'flex-end', paddingBottom: ESP(2) },
  accion: { minHeight: TOQUE, alignItems: 'center', justifyContent: 'center', paddingHorizontal: ESP(5), borderRadius: 999, borderWidth: 1, borderColor: 'rgba(220,252,255,0.55)' },
  mitad: { flex: 1, minHeight: TOQUE },
  textoBoton: { color: '#ffffff', fontFamily: F.negrita, textShadowColor: 'rgba(0,30,45,0.7)', textShadowRadius: 4 },
  fin: { gap: ESP(4), paddingVertical: ESP(6) },
  filaFin: { flexDirection: 'row', gap: ESP(3) },
  repaso: { gap: ESP(1), padding: ESP(3), borderRadius: 16, borderWidth: 1, borderColor: A.borde, backgroundColor: A.vidrio },
  hoja: { flex: 1, marginTop: ESP(16), padding: ESP(4), gap: ESP(4), borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: A.borde, backgroundColor: A.fondo },
  niveles: { flexDirection: 'row', gap: ESP(2) },
  nivel: { flex: 1, minHeight: TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: A.borde, backgroundColor: A.vidrio },
  dominio: { minHeight: TOQUE, flexDirection: 'row', alignItems: 'center', gap: ESP(2), paddingHorizontal: ESP(3), borderRadius: 14, borderWidth: 1, borderColor: A.borde, backgroundColor: A.vidrio },
})
