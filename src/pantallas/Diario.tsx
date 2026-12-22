/**
 * Diario del día (Mobile 2.2): todo lo capturado de un día en una línea, como en la web. Arriba los números, los pasos
 * por hora y la línea (sueño, agenda, paradas y trayectos, fotos, charlas, comidas, ánimo y gastos). ‹ › cambia de día.
 * Lo arma el servidor (/api/dispositivo/diario); sin red, se ve el último que se trajo de ese día.
 *
 * Mobile 2.21 (Fragua #375): mantener apretado una entrada (o su ⋯) la saca: «Ocultar» la deja registrada pero no se ve;
 * «Borrar» la borra también donde vive y dice qué (el gasto, el registro de salud, la foto y su pieza, los puntos de la
 * parada…). Las charlas se borran enteras o turno por turno. Unos segundos para deshacer antes de que salga. Lo oculto
 * se ve abajo y se devuelve. Lo sacado no vuelve con la próxima sincronización.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { cabeceraDe, devolverAlDiario, quitarDelDiario, traerDiario, traerOcultosDiario, urlAdjunto, type ComoQuitar, type Credenciales, type DiarioDia, type MomentoDiario, type OcultoDiario } from '../api'
import { fijarAjuste, leerAjuste } from '../almacen'
import { abrirAdjunto } from '../archivos'
import type { Modulo } from '../modulos'
import { AREA_EXTRA, ESP, LETRA, TOQUE, useTema } from '../tema'

const dos = (n: number) => String(n).padStart(2, '0')
const fechaDe = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
const correr = (f: string, dias: number) => { const [a, m, d] = f.split('-').map(Number); return fechaDe(new Date(a, m - 1, d + dias, 12)) }
const hm = (t: number) => new Date(t).toTimeString().slice(0, 5)
const dur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}` : `${m} min`)
const coma = (n: number) => String(n).replace('.', ',')

type Pendiente = { m: MomentoDiario; parte: string | null; como: ComoQuitar; previo: DiarioDia }
const ESPERA = 5000

export function Diario({ c, irA, avisar = () => {} }: { c: Credenciales; irA: (m: Modulo) => void; avisar?: (t: string) => void }) {
  const t = useTema()
  const hoy = fechaDe(new Date())
  const [fecha, setFecha] = useState(hoy)
  const [d, setD] = useState<DiarioDia | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tirando, setTirando] = useState(false)

  const traer = useCallback(async () => {
    // Lo último guardado de ese día, al instante; después, lo del servidor.
    try { const g = await leerAjuste(`diario_${fecha}`); setD(g ? JSON.parse(g) : null) } catch { setD(null) }
    try {
      const r = await traerDiario(c, fecha)
      setD(r); setError(null)
      void fijarAjuste(`diario_${fecha}`, JSON.stringify(r))
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }, [c, fecha])
  useEffect(() => { void traer() }, [traer])

  // Sacar una entrada: se va al instante, con unos segundos para deshacer; después sale al servidor.
  const [hoja, setHoja] = useState<MomentoDiario | null>(null)
  const [pendiente, setPendiente] = useState<Pendiente | null>(null)
  const [verOcultos, setVerOcultos] = useState(false)
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null)
  const enCurso = useRef<Pendiente | null>(null)
  const enviar = useCallback(async (p: Pendiente) => {
    if (reloj.current) clearTimeout(reloj.current)
    reloj.current = null; enCurso.current = null; setPendiente(null)
    const clave = p.parte ?? p.m.clave!
    try {
      const r = await quitarDelDiario(c, { clave, como: p.como, fecha: p.previo.fecha, tipo: p.m.tipo, titulo: p.m.titulo, desde: p.m.en, hasta: p.m.hasta ?? null })
      if (r.borrado.length) avisar(`Borrado: ${r.borrado.join(', ')}`)
    } catch (e) {
      setD(p.previo); void fijarAjuste(`diario_${p.previo.fecha}`, JSON.stringify(p.previo))
      avisar(`No se pudo sacar: ${e instanceof Error ? e.message : String(e)}`)
    }
  }, [c, avisar])
  useEffect(() => () => { if (enCurso.current) void enviar(enCurso.current) }, [enviar])
  const sacar = (m: MomentoDiario, como: ComoQuitar, parte: string | null = null) => {
    setHoja(null)
    if (!d || !m.clave) return
    if (enCurso.current) void enviar(enCurso.current)
    const sinEsta = parte
      ? d.momentos.flatMap((x) => (x !== m ? [x] : (x.partes ?? []).filter((y) => y.clave !== parte).length ? [{ ...x, partes: x.partes!.filter((y) => y.clave !== parte) }] : []))
      : d.momentos.filter((x) => x !== m)
    const nuevo = { ...d, momentos: sinEsta, ocultos: (d.ocultos ?? 0) + (como === 'ocultar' ? 1 : 0) }
    setD(nuevo); void fijarAjuste(`diario_${d.fecha}`, JSON.stringify(nuevo))
    const p = { m, parte, como, previo: d }
    enCurso.current = p; setPendiente(p)
    reloj.current = setTimeout(() => void enviar(p), ESPERA)
  }
  const deshacer = () => {
    const p = enCurso.current
    if (!p) return
    if (reloj.current) clearTimeout(reloj.current)
    reloj.current = null; enCurso.current = null; setPendiente(null)
    setD(p.previo); void fijarAjuste(`diario_${p.previo.fecha}`, JSON.stringify(p.previo))
  }

  const r = d?.resumen
  const nums = r ? ([
    r.pasos ? [r.pasos.toLocaleString('es-AR'), 'pasos'] : null,
    r.km ? [`${coma(r.km)} km`, 'recorridos'] : null,
    r.suenoHoras ? [`${coma(r.suenoHoras)} h`, 'de sueño'] : null,
    r.animo ? [`${coma(r.animo)}/5`, 'ánimo'] : null,
    r.pantallaMin != null ? [dur(r.pantallaMin), 'pantalla'] : null,
    r.gastos ? [`${coma(r.gastos)} €`, 'gastados'] : null,
    r.fotos ? [String(r.fotos), r.fotos === 1 ? 'foto' : 'fotos'] : null,
    r.charlas ? [String(r.charlas), r.charlas === 1 ? 'charla' : 'charlas'] : null,
  ].filter(Boolean) as [string, string][]) : []
  const max = Math.max(1, ...(d?.pasosPorHora ?? [0]))

  return (
    <View style={[s.pantalla, { backgroundColor: t.fondo }]}>
    <ScrollView style={{ backgroundColor: t.fondo }} contentContainerStyle={s.raiz} refreshControl={<RefreshControl refreshing={tirando} onRefresh={async () => { setTirando(true); await traer(); setTirando(false) }} tintColor={t.acento} colors={[t.acento]} />}>
      <View style={s.cab}>
        <Pressable onPress={() => setFecha(correr(fecha, -1))} style={s.flecha} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel="Día anterior"><Text style={[LETRA.titulo, { color: t.acento }]}>‹</Text></Pressable>
        <Text style={[LETRA.titulo, { color: t.texto, fontWeight: '700', flex: 1, textAlign: 'center' }]}>
          {fecha === hoy ? 'Hoy' : new Date(`${fecha}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'short' })}
        </Text>
        <Pressable onPress={() => fecha < hoy && setFecha(correr(fecha, 1))} style={[s.flecha, { opacity: fecha < hoy ? 1 : 0.3 }]} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel="Día siguiente"><Text style={[LETRA.titulo, { color: t.acento }]}>›</Text></Pressable>
      </View>
      {error && !d ? <Text style={[LETRA.chica, { color: t.mal, textAlign: 'center' }]}>Sin conexión: {error}</Text> : null}

      {nums.length ? (
        <View style={s.nums}>
          {nums.map(([v, que]) => (
            <View key={que} style={[s.num, { backgroundColor: t.panel, borderColor: t.linea }]}>
              <Text style={[LETRA.titulo, { color: t.texto, fontWeight: '700' }]}>{v}</Text>
              <Text style={[LETRA.chica, { color: t.tenue }]}>{que}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {d?.pasosPorHora.some((x) => x) ? (
        <View>
          <View style={s.horas}>{d.pasosPorHora.map((x, i) => <View key={i} style={[s.hora, { backgroundColor: x ? t.acento : t.linea, height: Math.max(ESP(1), Math.round((x / max) * ESP(12))) }]} />)}</View>
          <View style={s.eje}>{['0', '6', '12', '18', '24 h'].map((x) => <Text key={x} style={[LETRA.chica, { color: t.tenue }]}>{x}</Text>)}</View>
        </View>
      ) : null}

      {d?.momentos.length ? d.momentos.map((m, i) => (
        <Pressable key={m.clave ?? i} onPress={() => m.lat != null && irA('mapa')} onLongPress={() => m.clave && setHoja(m)} delayLongPress={350} style={[s.momento, { borderColor: t.linea }]} accessibilityRole={m.lat != null ? 'button' : 'text'} accessibilityHint="Mantené apretado para sacarlo del diario">
          <Text style={[LETRA.chica, s.hm, { color: t.tenue }]}>{hm(m.en)}</Text>
          <Text style={LETRA.titulo}>{m.icono}</Text>
          <View style={{ flex: 1 }}>
            <Text style={[LETRA.cuerpo, { color: m.tipo === 'parada' || m.tipo === 'trayecto' ? t.acento : t.texto, fontWeight: '600' }]}>{m.titulo}</Text>
            {m.sub ? <Text style={[LETRA.chica, { color: t.tenue }]} numberOfLines={4}>{m.sub}</Text> : null}
            {m.foto ? <Image source={{ uri: urlAdjunto(c, m.foto.replace(/^\/adjuntos\//, ''), 480), headers: cabeceraDe(c) }} style={[s.foto, { backgroundColor: t.linea }]} resizeMode="cover" /> : null}
            {m.archivo ? (
              <Pressable onPress={() => void abrirAdjunto(c, m.archivo!.url.replace(/^\/adjuntos\//, ''), m.archivo!.nombre).catch((e) => Alert.alert('No pude abrirlo', e instanceof Error ? e.message : String(e)))} hitSlop={AREA_EXTRA} style={[s.pdf, { borderColor: t.linea }]} accessibilityRole="button" accessibilityLabel={`Abrir ${m.archivo.nombre}`}>
                <Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>PDF</Text>
              </Pressable>
            ) : null}
          </View>
          {m.clave ? (
            <Pressable onPress={() => setHoja(m)} hitSlop={AREA_EXTRA} style={s.mas} accessibilityRole="button" accessibilityLabel={`Sacar «${m.titulo}» del diario`}>
              <Text style={[LETRA.cuerpo, { color: t.tenue }]}>⋯</Text>
            </Pressable>
          ) : null}
        </Pressable>
      )) : <Text style={[LETRA.cuerpo, s.vacio, { color: t.tenue }]}>{d ? 'Nada capturado este día.' : 'Cargando…'}</Text>}

      {d?.ocultos ? (
        <Pressable onPress={() => setVerOcultos(true)} style={s.renglon} accessibilityRole="button">
          <Text style={[LETRA.chica, { color: t.tenue, textAlign: 'center' }]}>{d.ocultos} oculto{d.ocultos === 1 ? '' : 's'} · ver</Text>
        </Pressable>
      ) : null}
      </ScrollView>

      {pendiente ? (
        <View style={[s.deshacer, { backgroundColor: t.panel, borderColor: t.linea }]}>
          <Text style={[LETRA.chica, { color: t.texto, flex: 1 }]} numberOfLines={1}>{pendiente.como === 'borrar' ? 'Borrado' : 'Oculto'} · {pendiente.m.titulo}</Text>
          <Pressable onPress={deshacer} style={s.botonDeshacer} accessibilityRole="button"><Text style={[LETRA.cuerpo, { color: t.acento, fontWeight: '700' }]}>Deshacer</Text></Pressable>
        </View>
      ) : null}

      <HojaSacar m={hoja} cerrar={() => setHoja(null)} sacar={sacar} />
      <Ocultos c={c} fecha={fecha} visible={verOcultos} cerrar={(cambio) => { setVerOcultos(false); if (cambio) void traer() }} />
    </View>
  )
}

/** Qué hacer con una entrada: ocultarla, borrarla (y qué más borra) o, en una charla, borrar un turno. */
function HojaSacar({ m, cerrar, sacar }: { m: MomentoDiario | null; cerrar: () => void; sacar: (m: MomentoDiario, como: ComoQuitar, parte?: string | null) => void }) {
  const t = useTema()
  if (!m) return null
  return (
    <Modal visible transparent animationType="slide" onRequestClose={cerrar}>
      <Pressable style={s.velo} onPress={cerrar} accessibilityLabel="Cerrar" />
      <View style={[s.hoja, { backgroundColor: t.panel, borderColor: t.linea }]}>
        <ScrollView contentContainerStyle={s.contenidoHoja}>
          <Text style={[LETRA.titulo, { color: t.texto, fontWeight: '700' }]} numberOfLines={2}>{m.icono} {m.titulo}</Text>
          <Text style={[LETRA.chica, { color: t.tenue }]}>{hm(m.en)}{m.sub ? ` · ${m.sub}` : ''}</Text>
          <Pressable onPress={() => sacar(m, 'ocultar')} style={[s.opcion, { borderColor: t.linea }]} accessibilityRole="button">
            <Text style={[LETRA.cuerpo, { color: t.texto, fontWeight: '700' }]}>Ocultar del diario</Text>
            <Text style={[LETRA.chica, { color: t.tenue }]}>Queda registrado, no se ve acá.</Text>
          </Pressable>
          {m.borra ? (
            <Pressable onPress={() => sacar(m, 'borrar')} style={[s.opcion, { borderColor: t.mal }]} accessibilityRole="button">
              <Text style={[LETRA.cuerpo, { color: t.mal, fontWeight: '700' }]}>Borrar{m.tipo === 'charla' ? ' la charla entera' : ''}</Text>
              <Text style={[LETRA.chica, { color: t.tenue }]}>También borra {m.borra}.</Text>
            </Pressable>
          ) : <Text style={[LETRA.chica, { color: t.tenue }]}>Vive afuera de Deprocast: solo se oculta.</Text>}
          {m.partes?.length ? <Text style={[LETRA.chica, s.seccion, { color: t.tenue }]}>UN TURNO</Text> : null}
          {m.partes?.map((x) => (
            <View key={x.clave} style={[s.turno, { borderColor: t.linea }]}>
              <View style={{ flex: 1 }}>
                <Text style={[LETRA.chica, { color: t.tenue }]}>{hm(x.en)}{x.quien ? ` · ${x.quien}` : ''}</Text>
                <Text style={[LETRA.chica, { color: t.texto }]} numberOfLines={3}>{x.texto}</Text>
              </View>
              <Pressable onPress={() => sacar(m, 'borrar', x.clave)} hitSlop={AREA_EXTRA} style={s.mas} accessibilityRole="button" accessibilityLabel="Borrar este turno">
                <Text style={[LETRA.chica, { color: t.mal, fontWeight: '700' }]}>Borrar</Text>
              </Pressable>
            </View>
          ))}
          <Pressable onPress={cerrar} style={s.renglon} accessibilityRole="button"><Text style={[LETRA.cuerpo, { color: t.tenue, textAlign: 'center' }]}>Cancelar</Text></Pressable>
        </ScrollView>
      </View>
    </Modal>
  )
}

/** Lo oculto de ese día, para devolverlo (lo borrado se lista, pero ya no tiene de dónde volver). */
function Ocultos({ c, fecha, visible, cerrar }: { c: Credenciales; fecha: string; visible: boolean; cerrar: (cambio: boolean) => void }) {
  const t = useTema()
  const [xs, setXs] = useState<OcultoDiario[] | null>(null)
  const [cambio, setCambio] = useState(false)
  useEffect(() => { if (visible) { setXs(null); setCambio(false); void traerOcultosDiario(c, fecha).then((r) => setXs(r.ocultos)).catch(() => setXs([])) } }, [visible, c, fecha])
  const devolver = async (x: OcultoDiario) => { try { await devolverAlDiario(c, x.clave); setXs((a) => a?.filter((y) => y.clave !== x.clave) ?? null); setCambio(true) } catch { /* sin red */ } }
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => cerrar(cambio)}>
      <Pressable style={s.velo} onPress={() => cerrar(cambio)} accessibilityLabel="Cerrar" />
      <View style={[s.hoja, { backgroundColor: t.panel, borderColor: t.linea }]}>
        <ScrollView contentContainerStyle={s.contenidoHoja}>
          <Text style={[LETRA.titulo, { color: t.texto, fontWeight: '700' }]}>Sacado del diario</Text>
          {!xs ? <Text style={[LETRA.chica, { color: t.tenue }]}>Cargando…</Text> : !xs.length ? <Text style={[LETRA.chica, { color: t.tenue }]}>Nada.</Text> : null}
          {xs?.map((x) => (
            <View key={x.clave} style={[s.turno, { borderColor: t.linea }]}>
              <Text style={[LETRA.cuerpo, { color: t.texto, flex: 1 }]} numberOfLines={2}>{x.titulo || x.tipo}</Text>
              {x.como === 'ocultar' ? (
                <Pressable onPress={() => void devolver(x)} hitSlop={AREA_EXTRA} style={s.mas} accessibilityRole="button" accessibilityLabel={`Devolver «${x.titulo}» al diario`}>
                  <Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>Devolver</Text>
                </Pressable>
              ) : <Text style={[LETRA.chica, { color: t.tenue }]}>borrado</Text>}
            </View>
          ))}
        </ScrollView>
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  pantalla: { flex: 1 },
  raiz: { padding: ESP(4), gap: ESP(3), paddingBottom: ESP(20) },
  cab: { flexDirection: 'row', alignItems: 'center', gap: ESP(2) },
  flecha: { minWidth: TOQUE, alignItems: 'center' },
  nums: { flexDirection: 'row', flexWrap: 'wrap', gap: ESP(2) },
  num: { minWidth: '30%', flexGrow: 1, borderWidth: 1, borderRadius: 12, padding: ESP(3) },
  horas: { flexDirection: 'row', alignItems: 'flex-end', gap: ESP(1), height: ESP(12) },
  hora: { flex: 1, borderRadius: 2 },
  eje: { flexDirection: 'row', justifyContent: 'space-between' },
  momento: { minHeight: TOQUE, flexDirection: 'row', gap: ESP(2), borderBottomWidth: 1, paddingVertical: ESP(2) },
  hm: { width: ESP(11), paddingTop: ESP(1), fontVariant: ['tabular-nums'] },
  foto: { width: '100%', height: 180, borderRadius: 12, marginTop: ESP(2) },
  pdf: { alignSelf: 'flex-start', marginTop: ESP(2), paddingHorizontal: ESP(3), paddingVertical: ESP(1), borderWidth: 1, borderRadius: 8 },
  vacio: { textAlign: 'center', padding: ESP(6) },
  mas: { minWidth: ESP(8), alignItems: 'center', justifyContent: 'center', paddingHorizontal: ESP(1) },
  renglon: { minHeight: TOQUE, justifyContent: 'center' },
  deshacer: { position: 'absolute', left: ESP(3), right: ESP(3), bottom: ESP(3), flexDirection: 'row', alignItems: 'center', gap: ESP(2), borderWidth: 1, borderRadius: 12, paddingLeft: ESP(4), elevation: 6 },
  botonDeshacer: { minHeight: TOQUE, justifyContent: 'center', paddingHorizontal: ESP(4) },
  velo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  hoja: { maxHeight: '80%', borderTopLeftRadius: 16, borderTopRightRadius: 16, borderWidth: 1 },
  contenidoHoja: { padding: ESP(5), gap: ESP(3), paddingBottom: ESP(9) },
  opcion: { minHeight: TOQUE + ESP(4), justifyContent: 'center', borderWidth: 1, borderRadius: 12, paddingHorizontal: ESP(4), paddingVertical: ESP(2), gap: ESP(1) },
  seccion: { letterSpacing: 1, marginTop: ESP(2) },
  turno: { minHeight: TOQUE, flexDirection: 'row', alignItems: 'center', gap: ESP(2), borderBottomWidth: 1, paddingVertical: ESP(2) },
})
