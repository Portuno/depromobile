/**
 * Hoy, en el teléfono (local-first): se dibuja al instante con lo guardado; la sincronización de la app la mantiene al
 * día y esta pantalla se redibuja cuando termina. Tirando hacia abajo se sincroniza a mano. Lo que escribís aparece
 * enseguida; sin red, queda «en cola». Estados explícitos: cargando la primera vez, vacío, y el error con «Reintentar».
 *
 * Mobile 2.0:
 * - Lo adjunto se ve (logica/adjuntos.ts): las fotos como foto (tocala y se ve entera), los documentos como una ficha
 *   que se abre con la app que elijas. Lo que mandaste y todavía sube, como miniatura sobre la caja de texto.
 * - Arriba, nada más que lo necesario: el error de conexión (si hay), lo que espera tu ok y la charla en vivo si está
 *   prendida. Los pasos y el uso del teléfono se fueron a Actividad.
 * - En la caja: 📎 para fotos y videos, y 🎙 para charlar en vivo (hablás y te contesto en voz) cuando no escribiste nada.
 *
 * Mobile 2.12 (conversar de primera):
 * - Las respuestas con formato (markdown.tsx): títulos, listas, negritas, tablas, código y links que se tocan; el
 *   borrador de Gmail y los documentos de Drive como ficha que abre la app de Google; las fuentes de una investigación
 *   como chips.
 * - Mantener apretado 🎙 graba un audio, como en WhatsApp: al soltar se manda (Mastropiero lo lee como un mensaje). Un
 *   toque sigue siendo la charla en vivo.
 * - Con la caja vacía y el teclado abierto, los pedidos rápidos: Doc, Mail, Investigar.
 *
 * Mobile 2.18 (Fragua #354, #355):
 * - Un botón grande, «Acciones», que al apretarlo despliega seis chicas: audio (un toque graba, otro manda), gasto,
 *   comida, nota, la banda de ahora e informe.
 * - ＋ en la fila de escritura abre la bandeja de adjuntar, en su lugar (empuja el chat, no lo tapa): galería, foto,
 *   video, documento, audio y ubicación. Lo escrito va como nota.
 * - El lugar del teclado lo deja la app entera (App.tsx), así la barra de abajo sigue a la vista con el chat abierto.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react'
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio'
import { Alert, FlatList, Image, Modal, Pressable, RefreshControl, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View } from 'react-native'
import { File, Paths } from 'expo-file-system'
import { shareAsync } from 'expo-sharing'
import { useAltoTeclado } from '../teclado'
import { cabeceraDe, traerAnteriores, urlAdjunto, type Credenciales } from '../api'
import { archivosEnCola, encolar, encolarVoz, estadoSincro, leerChat, type ArchivoEnCola, type EstadoSincro, type MensajeLocal } from '../almacen'
import { elegirArchivos, type Origen } from '../archivos'
import { AccionRapida, pedirInforme } from '../acciones'
import { iconoArchivo, partesDe } from '../logica/adjuntos'
import { PEDIDOS } from '../logica/markdown'
import { Markdown } from '../markdown'
import { alCambiar, sincronizar } from '../sincronizar'
import { VIEJO_MS } from '../logica/sincro'
import type { Modulo, Rapida } from '../modulos'
import { AREA_EXTRA, ESP, LETRA, TOQUE, useTema } from '../tema'
import { useEscuchaGlobal } from '../escuchaGlobal'
import { callar, decir } from '../voz'
import { suenoPendiente } from '../manana'
import { alCambiarRun, runGuardada } from '../run'
import { faltan } from '../logica/run'
import type { RunTelefono } from '../api'

const hora = (ms: number) => new Date(ms).toTimeString().slice(0, 5)

/** Baja un adjunto a la caché (con el token) y lo ofrece para abrir con otra app. */
async function abrirAdjunto(c: Credenciales, archivo: string, nombre: string) {
  const limpio = (nombre || archivo).replace(/[^\w.\- ]+/g, '_').slice(-80) || 'adjunto'
  const ext = /\.[a-z0-9]+$/i.exec(archivo)?.[0] ?? ''
  const destino = new File(Paths.cache, /\.[a-z0-9]+$/i.test(limpio) ? limpio : limpio + ext)
  const f = await File.downloadFileAsync(urlAdjunto(c, archivo), destino, { headers: cabeceraDe(c), idempotent: true })
  await shareAsync(f.uri, { dialogTitle: nombre })
}

export function Hoy({ c, irA, dictar = 0, bandeja: abrirBandeja = 0 }: { c: Credenciales; irA: (m: Modulo) => void; dictar?: number; bandeja?: number }) {
  const t = useTema()
  const escucha = useEscuchaGlobal()
  const [enVoz, setEnVoz] = useState(false)
  // Desde el icono rápido de la barra (Fragua #300): la escucha se prende sola, lista para hablar.
  useEffect(() => { if (dictar && !escucha.activa) { setEnVoz(true); void escucha.empezar() } }, [dictar]) // eslint-disable-line react-hooks/exhaustive-deps
  // Lo que ya estaba al abrir no se lee: solo lo que llega de acá en más.
  const leidos = useRef<Set<string> | null>(null)
  const vozRef = useRef(false)
  // En una llamada (Fragua #457) la respuesta la dice la llamada, con la voz del agente: acá ni se repite ni se calla.
  const enLlamada = !!escucha.llamada
  useEffect(() => { vozRef.current = enVoz && escucha.activa && !enLlamada; if (!vozRef.current && !enLlamada) callar() }, [enVoz, escucha.activa, enLlamada])
  const escuchaRef = useRef(escucha.silenciar)
  useEffect(() => { escuchaRef.current = escucha.silenciar }, [escucha.silenciar])
  const [mensajes, setMensajes] = useState<MensajeLocal[] | null>(null)
  const [paraValidar, setParaValidar] = useState(0)
  const [texto, setTexto] = useState('')
  const [sincro, setSincro] = useState<EstadoSincro>({ sincronizadoEn: null, error: null, marca: null })
  const [tirando, setTirando] = useState(false)
  const [subiendo, setSubiendo] = useState<ArchivoEnCola[]>([])
  const [foto, setFoto] = useState<{ archivo: string; descripcion: string } | null>(null)
  // Mobile 2.1: a la mañana, «¿soñaste algo?» (hasta que lo anotes o digas que no te acordás).
  const [sueno, setSueno] = useState(false)
  // Mobile 2.5: la banda de ahora, arriba (tocándola, el módulo Run).
  const [run, setRun] = useState<RunTelefono | null>(null)
  useEffect(() => { void runGuardada().then(setRun); return alCambiarRun(setRun) }, [])
  const lista = useRef<FlatList<MensajeLocal>>(null)
  // Fragua #390 y #391: el hilo largo, los de antes al subir y bajar solo al mandar (o si ya estabas abajo).
  const [anteriores, setAnteriores] = useState<MensajeLocal[]>([])
  const [hayMas, setHayMas] = useState(false)
  const [cargandoAnt, setCargandoAnt] = useState(false)
  const alFinal = useRef(true)
  const forzar = useRef(false)
  const vistos = useRef<Set<string> | null>(null)
  const listo = useRef(false)
  const hayMasAnt = useRef(true)
  const bajar = (animado = true) => { lista.current?.scrollToEnd({ animated: animado }); setTimeout(() => lista.current?.scrollToEnd({ animated: animado }), 250) }
  const entrada = useRef<ComponentRef<typeof TextInput>>(null)
  const [enfocada, setEnfocada] = useState(false)
  // Mobile 2.12: el audio de mantener apretado 🎙 (m4a, en el teléfono hasta que sube; después queda en Audios).
  const grabadora = useAudioRecorder(RecordingPresets.HIGH_QUALITY)
  const nota = useRef<{ inicio: number; listo: Promise<boolean> } | null>(null)
  const [grabando, setGrabando] = useState<number | null>(null)
  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => { if (grabando == null) return; const x = setInterval(() => setAhora(Date.now()), 250); return () => clearInterval(x) }, [grabando])
  // El teclado (1.0.1): la app le deja su lugar abajo (App.tsx); acá solo se baja al último mensaje.
  const teclado = useAltoTeclado()
  // Mobile 2.18: la bandeja de adjuntar, el botón de acciones y su hoja.
  const [bandeja, setBandeja] = useState(false)
  const [acciones, setAcciones] = useState(false)
  const [rapida, setRapida] = useState<Rapida | null>(null)
  useEffect(() => { if (abrirBandeja) setBandeja(true) }, [abrirBandeja])
  const [aviso, setAviso] = useState<string | null>(null)
  useEffect(() => { if (!aviso) return; const x = setTimeout(() => setAviso(null), 2500); return () => clearTimeout(x) }, [aviso])
  useEffect(() => { if (teclado && alFinal.current) setTimeout(() => lista.current?.scrollToEnd({ animated: true }), 50) }, [teclado])

  const pintar = useCallback(async () => {
    const l = await leerChat()
    // Las respuestas nuevas de Mastropiero, en voz (si está la charla en vivo con «Voz» prendida).
    const nuevas = leidos.current ? l.mensajes.filter((m) => m.rol === 'asistente' && !leidos.current!.has(m.id)) : []
    leidos.current = new Set(l.mensajes.map((m) => m.id))
    if (vozRef.current) for (const m of nuevas) void decir(m.texto, escuchaRef.current)
    // Lo que mandaste (de acá, dictado o una acción rápida) baja el chat aunque estuvieras leyendo arriba.
    if (vistos.current && l.mensajes.some((m) => m.rol === 'operador' && m.pendiente && !vistos.current!.has(m.id))) forzar.current = true
    vistos.current = new Set(l.mensajes.map((m) => m.id))
    setMensajes(l.mensajes)
    setHayMas(l.hayMas)
    setParaValidar(l.paraValidar)
    setSincro(await estadoSincro())
    setSubiendo((await archivosEnCola()).filter((a) => !a.auto))
    setSueno(await suenoPendiente())
  }, [])

  useEffect(() => {
    void pintar() // lo guardado, al instante
    return alCambiar(() => { void pintar() })
  }, [pintar])

  const actualizar = async () => {
    setTirando(true)
    try { await sincronizar(c) } finally { setTirando(false); void pintar() }
  }

  const mandar = async () => {
    const x = texto.trim()
    if (!x) return
    setTexto('')
    forzar.current = true
    await encolar(x)
    await pintar()
    bajar()
    void sincronizar(c)
  }

  // Los de antes de lo que hay (al subir hasta arriba): del servidor, sin guardarlos.
  const todos = useMemo(() => { const ids = new Set((mensajes ?? []).map((m) => m.id)); return [...anteriores.filter((m) => !ids.has(m.id)), ...(mensajes ?? [])] }, [anteriores, mensajes])
  const masViejo = todos.find((m) => m.id.startsWith('s'))
  const puedeMas = anteriores.length ? hayMasAnt.current : hayMas
  const cargarAnteriores = async () => {
    if (!listo.current || cargandoAnt || !masViejo || !puedeMas) return
    setCargandoAnt(true)
    try {
      const r = await traerAnteriores(c, Number(masViejo.id.slice(1)), 60)
      hayMasAnt.current = r.hayMas
      setAnteriores((a) => [...r.mensajes.map((m) => ({ id: `s${m.id}`, rol: m.rol, texto: m.texto, en: m.en, pendiente: false })), ...a])
    } catch { /* sin red: se reintenta al volver a subir */ } finally { setCargandoAnt(false) }
  }

  const [aToque, setAToque] = useState(false)
  const empezarNota = (toque = false) => {
    if (escucha.activa || nota.current) return
    setAToque(toque)
    const inicio = Date.now()
    const listo = (async () => {
      const p = await requestRecordingPermissionsAsync()
      if (!p.granted) { Alert.alert('Micrófono', 'Deprocast necesita el micrófono para grabar el audio.'); return false }
      await setAudioModeAsync({ allowsRecording: true })
      await grabadora.prepareToRecordAsync()
      grabadora.record()
      return true
    })().catch(() => false)
    nota.current = { inicio, listo }
    setGrabando(inicio)
  }
  const soltarNota = async (mandarla = true) => {
    const n = nota.current
    if (!n) return
    nota.current = null
    setGrabando(null)
    setAToque(false)
    if (!(await n.listo)) return
    await grabadora.stop().catch(() => {})
    if (!mandarla) return
    const uri = grabadora.uri
    const fin = Date.now()
    // Menos de un segundo es un toque que se estiró: no se manda.
    if (!uri || fin - n.inicio < 1000) return
    await encolarVoz(uri, { modo: 'dictado', nota: true, nombre: 'audio.m4a', inicio: n.inicio, fin, caminando: false, id: `audio-${n.inicio}` })
    await pintar()
    void sincronizar(c)
  }

  const charlar = async () => {
    if (escucha.activa) { void escucha.parar(); setEnVoz(false); return }
    setEnVoz(true)
    await escucha.empezar()
  }

  /** ＋: lo elegido entra a la cola; lo escrito va como nota del archivo (no como mensaje aparte). */
  const adjuntar = async (de: Origen | 'lugar') => {
    setBandeja(false)
    const nota = texto.trim() || null
    if (de === 'lugar') {
      try {
        const L = await import('expo-location')
        if (!(await L.requestForegroundPermissionsAsync()).granted) return void setAviso('Sin permiso de ubicación')
        const p = await L.getCurrentPositionAsync({ accuracy: L.Accuracy.Balanced })
        await encolar(`📍 Estoy acá: https://maps.google.com/?q=${p.coords.latitude.toFixed(5)},${p.coords.longitude.toFixed(5)}${nota ? `\n${nota}` : ''}`)
        if (nota) setTexto('')
        void pintar(); void sincronizar(c)
      } catch { setAviso('No encontré dónde estás') }
      return
    }
    const res = await elegirArchivos(c, { de, nota })
    if (res.encolados && nota) setTexto('')
    if (res.aviso) setAviso(res.aviso)
    void pintar()
  }

  const hacer = (h: 'audio' | Rapida | 'informe') => {
    setAcciones(false)
    if (h === 'audio') return empezarNota(true)
    if (h === 'informe') { void pedirInforme(c).then(pintar); return setAviso('Informe pedido') }
    setRapida(h)
  }

  const viejo = sincro.sincronizadoEn != null && Date.now() - sincro.sincronizadoEn > VIEJO_MS
  const abrir = useCallback((archivo: string, nombre: string) => { void abrirAdjunto(c, archivo, nombre).catch((e) => Alert.alert('No pude abrirlo', e instanceof Error ? e.message : String(e))) }, [c])

  return (
    <View style={[s.raiz, { backgroundColor: t.fondo }]}>
      {sincro.error ? (
        <View style={[s.franja, { borderColor: t.linea }]}>
          <Text style={[LETRA.chica, { color: t.mal, flex: 1 }]} numberOfLines={1}>Sin conexión{sincro.sincronizadoEn ? ` · lo de las ${hora(sincro.sincronizadoEn)}` : ''}</Text>
          <Pressable onPress={actualizar} style={s.accion} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel="Reintentar"><Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>Reintentar</Text></Pressable>
        </View>
      ) : null}
      {escucha.activa ? (
        <View style={[s.franja, { borderColor: t.linea }]}>
          <Text style={[LETRA.chica, { color: escucha.grabando ? t.mal : t.acento, fontWeight: '700', flex: 1 }]} numberOfLines={1}>{escucha.grabando ? '● Te escucho…' : '● Charla en vivo'}</Text>
          <Text style={[LETRA.chica, { color: t.tenue }]}>Voz</Text>
          <Switch value={enVoz} onValueChange={(v) => { setEnVoz(v); if (!v) callar() }} trackColor={{ true: t.acento }} accessibilityLabel="Contestar en voz alta" />
        </View>
      ) : null}
      {escucha.retorno ? (
        <Pressable onPress={escucha.cerrarRetorno} style={[s.franja, { borderColor: t.linea }]} accessibilityRole="button" accessibilityLabel="Cerrar el aviso de la escucha">
          <Text style={[LETRA.chica, { color: t.texto, flex: 1 }]} numberOfLines={2}>{escucha.retorno}</Text>
        </Pressable>
      ) : null}
      {(() => {
        const b = run?.run && run.bandas.find((x) => x.id === run.ahora)
        return b && run?.run ? (
          <Pressable onPress={() => irA('run')} style={[s.franja, { borderColor: t.linea }]} accessibilityRole="button">
            <Text style={[LETRA.chica, { color: t.acento, fontWeight: '700', flex: 1 }]} numberOfLines={1}>⏱ {b.titulo}</Text>
            <Text style={[LETRA.chica, { color: t.tenue }]}>faltan {faltan(run.run.fecha, b.fin, Date.now())} ›</Text>
          </Pressable>
        ) : null
      })()}
      {sueno ? (
        <Pressable onPress={() => irA('sueno')} style={[s.franja, { borderColor: t.linea }]} accessibilityRole="button">
          <Text style={[LETRA.chica, { color: t.acento, fontWeight: '700', flex: 1 }]}>🌙 ¿Soñaste algo?</Text>
          <Text style={[LETRA.chica, { color: t.tenue }]}>Anotar ›</Text>
        </Pressable>
      ) : null}
      {paraValidar ? (
        <Pressable onPress={() => irA('validar')} style={[s.franja, { borderColor: t.linea }]} accessibilityRole="button">
          <Text style={[LETRA.chica, { color: t.acento, fontWeight: '700', flex: 1 }]}>✅ {paraValidar} esperan tu ok</Text>
          <Text style={[LETRA.chica, { color: t.tenue }]}>Validar ›</Text>
        </Pressable>
      ) : null}
      <FlatList
        ref={lista}
        data={todos}
        keyExtractor={(m) => m.id}
        contentContainerStyle={[s.lista, !todos.length && s.listaVacia]}
        initialNumToRender={30}
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        scrollEventThrottle={100}
        onScroll={(e) => { const { contentOffset: o, contentSize: t_, layoutMeasurement: l } = e.nativeEvent; alFinal.current = t_.height - (o.y + l.height) < 120 }}
        onScrollBeginDrag={() => { listo.current = true }}
        onStartReached={() => void cargarAnteriores()}
        onStartReachedThreshold={0.3}
        onContentSizeChange={() => {
          if (!forzar.current && !alFinal.current) return
          lista.current?.scrollToEnd({ animated: !!vistos.current && forzar.current })
          forzar.current = false
        }}
        refreshControl={<RefreshControl refreshing={tirando} onRefresh={actualizar} tintColor={t.acento} colors={[t.acento]} />}
        ListHeaderComponent={
          <>
            {cargandoAnt ? <Text style={[LETRA.chica, s.centrado, { color: t.tenue }]}>Cargando los anteriores…</Text>
              : todos.length && masViejo && puedeMas ? <Pressable onPress={() => { listo.current = true; void cargarAnteriores() }} style={s.renglonCentro} accessibilityRole="button"><Text style={[LETRA.chica, s.centrado, { color: t.acento }]}>↑ Ver los anteriores</Text></Pressable>
              : todos.length > 8 ? <Text style={[LETRA.chica, s.centrado, { color: t.tenue }]}>Principio de hoy</Text> : null}
            {!sincro.error && viejo ? <Text style={[LETRA.chica, s.centrado, { color: t.tenue }]}>Actualizado {hora(sincro.sincronizadoEn!)} · tirá para actualizar</Text> : null}
          </>
        }
        ListEmptyComponent={
          <Text style={[s.vacio, { color: t.tenue }]}>
            {mensajes == null || (!sincro.sincronizadoEn && !sincro.error) ? 'Cargando…' : sincro.error && !sincro.sincronizadoEn ? 'No pude traer Hoy. Tirá hacia abajo para reintentar.' : 'Todavía no hay nada hoy. Escribile a Mastropiero.'}
          </Text>
        }
        renderItem={({ item }) => <Burbuja m={item} c={c} verFoto={setFoto} abrir={abrir} />}
      />
      {grabando != null ? (
        <View style={[s.franja, { borderColor: t.linea }]}>
          <Text style={[LETRA.chica, { color: t.mal, fontWeight: '700', flex: 1 }]}>● {Math.max(0, Math.floor((ahora - grabando) / 1000))} s{aToque ? '' : ' · soltá para mandar'}</Text>
          {aToque ? (
            <>
              <Pressable onPress={() => void soltarNota(false)} style={s.accion} hitSlop={AREA_EXTRA} accessibilityRole="button"><Text style={[LETRA.chica, { color: t.tenue, fontWeight: '700' }]}>Descartar</Text></Pressable>
              <Pressable onPress={() => void soltarNota(true)} style={[s.mandarAudio, { backgroundColor: t.acento }]} accessibilityRole="button"><Text style={[LETRA.chica, { color: t.sobreAcento, fontWeight: '700' }]}>■ Mandar</Text></Pressable>
            </>
          ) : null}
        </View>
      ) : null}
      {aviso ? <Text style={[LETRA.chica, s.avisoLinea, { color: t.tenue }]}>{aviso}</Text> : null}
      {bandeja ? (
        <View style={[s.bandeja, { borderColor: t.linea, backgroundColor: t.panel }]}>
          {([['galeria', '🖼', 'Galería'], ['foto', '📷', 'Foto'], ['video', '🎥', 'Video'], ['documento', '📄', 'Documento'], ['audio', '🎧', 'Audio'], ['lugar', '📍', 'Ubicación']] as const).map(([de, icono, nombre]) => (
            <Pressable key={de} onPress={() => void adjuntar(de)} style={({ pressed }) => [s.opcion, { borderColor: t.linea, backgroundColor: pressed ? t.linea : t.fondo }]} accessibilityRole="button" accessibilityLabel={nombre}>
              <Text style={LETRA.titulo}>{icono}</Text>
              <Text style={[LETRA.chica, { color: t.texto, fontWeight: '700' }]}>{nombre}</Text>
            </Pressable>
          ))}
          {texto.trim() ? <Text style={[LETRA.chica, s.notaBandeja, { color: t.tenue }]}>con tu nota</Text> : null}
        </View>
      ) : !enfocada && grabando == null ? (
        acciones ? (
          <View style={s.acciones}>
            {([['audio', '🎙', 'Audio'], ['gasto', '💶', 'Gasto'], ['comida', '🍽', 'Comida'], ['nota', '📝', 'Nota'], ['banda', '⏱', 'Banda'], ['informe', '📋', 'Informe']] as const).map(([h, icono, nombre]) => (
              <Pressable key={h} onPress={() => hacer(h)} style={({ pressed }) => [s.chica, { borderColor: t.linea, backgroundColor: pressed ? t.linea : t.panel }]} accessibilityRole="button" accessibilityLabel={nombre}>
                <Text style={LETRA.cuerpo}>{icono}</Text>
                <Text style={[LETRA.chica, { color: t.texto, fontWeight: '700' }]}>{nombre}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => setAcciones(false)} style={s.plegar} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel="Cerrar acciones">
              <Text style={[LETRA.chica, { color: t.tenue, fontWeight: '700' }]}>▾</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={() => setAcciones(true)} style={({ pressed }) => [s.grande, { backgroundColor: t.acento, opacity: pressed ? 0.85 : 1 }]} accessibilityRole="button" accessibilityLabel="Acciones: audio, gasto, comida, nota, banda, informe">
            <Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]}>⚡ Acciones</Text>
          </Pressable>
        )
      ) : null}
      {enfocada && !texto ? (
        <View style={s.pedidos}>
          {PEDIDOS.map((p) => (
            <Pressable key={p.nombre} onPress={() => { setTexto(p.frase); entrada.current?.focus() }} style={[s.pedido, { borderColor: t.linea, backgroundColor: t.panel }]} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel={p.frase.trim()}>
              <Text style={[LETRA.chica, { color: t.texto, fontWeight: '700' }]}>{p.icono} {p.nombre}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {subiendo.length ? (
        <View style={s.subiendo}>
          {subiendo.slice(0, 6).map((a) => (
            <View key={a.id} style={[s.mini, { borderColor: t.linea, backgroundColor: t.panel }]}>
              {a.tipo.startsWith('image/') ? <Image source={{ uri: a.uri }} style={s.miniImagen} /> : <Text style={LETRA.titulo}>{iconoArchivo(a.nombre)}</Text>}
            </View>
          ))}
          <Text style={[LETRA.chica, { color: t.tenue, flex: 1 }]} numberOfLines={1}>Subiendo {subiendo.length}…</Text>
        </View>
      ) : null}
      <View style={[s.compositor, { borderColor: t.linea, backgroundColor: t.panel }]}>
        <Pressable onPress={() => { setBandeja((b) => !b); setAcciones(false) }} style={[s.mas, { backgroundColor: bandeja ? t.acento : t.fondo, borderColor: t.linea }]} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityState={{ expanded: bandeja }} accessibilityLabel="Adjuntar">
          <Text style={[LETRA.titulo, { color: bandeja ? t.sobreAcento : t.acento, fontWeight: '700' }]}>{bandeja ? '✕' : '＋'}</Text>
        </Pressable>
        <TextInput ref={entrada} onFocus={() => setEnfocada(true)} onBlur={() => setEnfocada(false)} style={[s.entrada, { color: t.texto }]} value={texto} onChangeText={setTexto} placeholder="Escribile a Mastropiero…" placeholderTextColor={t.tenue} multiline keyboardAppearance="dark" />
        {texto.trim() ? (
          <Pressable onPress={mandar} style={[s.enviar, { backgroundColor: t.acento }]} accessibilityRole="button" accessibilityLabel="Enviar">
            <Text style={[LETRA.titulo, { color: t.sobreAcento, fontWeight: '700' }]}>↑</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => { if (!nota.current) void charlar() }} onLongPress={() => empezarNota(false)} onPressOut={() => void soltarNota()} delayLongPress={250} style={[s.enviar, { backgroundColor: escucha.activa || grabando != null ? t.mal : t.fondo, borderColor: t.linea }]} accessibilityRole="button" accessibilityLabel={escucha.activa ? 'Dejar de charlar en vivo' : 'Charlar en vivo (mantené apretado para grabar un audio)'}>
            <Text style={[LETRA.titulo, { color: escucha.activa || grabando != null ? t.sobreAcento : t.acento }]}>{escucha.activa ? '■' : grabando != null ? '●' : '🎙'}</Text>
          </Pressable>
        )}
      </View>
      <VerFoto c={c} foto={foto} cerrar={() => setFoto(null)} />
      <AccionRapida c={c} tipo={rapida} cerrar={(m) => { setRapida(null); if (m) setAviso(m); void pintar() }} />
    </View>
  )
}

/** Un mensaje: su texto, sus fotos (miniatura que se toca) y sus documentos (una ficha que se abre). */
const Burbuja = memo(function Burbuja({ m, c, verFoto, abrir }: { m: MensajeLocal; c: Credenciales; verFoto: (f: { archivo: string; descripcion: string }) => void; abrir: (archivo: string, nombre: string) => void }) {
  const t = useTema()
  const ancho = Math.min(280, useWindowDimensions().width * 0.7)
  const mia = m.rol === 'operador'
  const color = mia ? t.sobreAcento : t.texto
  const partes = partesDe(m.texto)
  return (
    <View style={[s.burbuja, mia ? [s.mia, { backgroundColor: t.acento }] : [s.suya, { backgroundColor: t.panel, borderColor: t.linea }]]}>
      {partes.map((p, i) => p.tipo === 'texto' ? (
        mia ? <Text key={i} style={[LETRA.cuerpo, { color }]} selectable>{p.texto}</Text> : <Markdown key={i} texto={p.texto} color={color} />
      ) : p.tipo === 'imagen' ? (
        <Pressable key={i} onPress={() => verFoto(p)} style={s.foto} accessibilityRole="imagebutton" accessibilityLabel={p.descripcion || 'Imagen adjunta'}>
          <Image source={{ uri: urlAdjunto(c, p.archivo, 640), headers: cabeceraDe(c) }} style={[s.imagen, { width: ancho, backgroundColor: t.linea }]} resizeMode="cover" />
        </Pressable>
      ) : (
        <Pressable key={i} onPress={() => abrir(p.archivo, p.nombre)} style={[s.ficha, { borderColor: mia ? t.sobreAcento : t.linea }]} accessibilityRole="button" accessibilityLabel={`Abrir ${p.nombre}`}>
          <Text style={LETRA.titulo}>{iconoArchivo(p.archivo)}</Text>
          <View style={{ flex: 1 }}>
            <Text style={[LETRA.cuerpo, { color, fontWeight: '600' }]} numberOfLines={2}>{p.nombre}</Text>
            {p.detalle ? <Text style={[LETRA.chica, { color, opacity: 0.75 }]}>{p.detalle}</Text> : null}
          </View>
        </Pressable>
      ))}
      {m.pendiente ? <Text style={[LETRA.chica, s.pendiente, { color: t.sobreAcento }]}>en cola</Text> : null}
    </View>
  )
})

/** Una foto del chat, entera. */
function VerFoto({ c, foto, cerrar }: { c: Credenciales; foto: { archivo: string; descripcion: string } | null; cerrar: () => void }) {
  const t = useTema()
  return (
    <Modal visible={!!foto} transparent animationType="fade" onRequestClose={cerrar}>
      <View style={s.visor}>
        {foto ? <Image source={{ uri: urlAdjunto(c, foto.archivo), headers: cabeceraDe(c) }} style={s.entera} resizeMode="contain" /> : null}
        {foto?.descripcion ? <Text style={[LETRA.chica, s.pie]} numberOfLines={3}>{foto.descripcion}</Text> : null}
        <View style={s.botonesVisor}>
          <Pressable onPress={() => foto && void abrirAdjunto(c, foto.archivo, foto.archivo).catch(() => {})} style={[s.botonVisor, { borderColor: t.linea }]} accessibilityRole="button"><Text style={[LETRA.cuerpo, s.blanco]}>Compartir</Text></Pressable>
          <Pressable onPress={cerrar} style={[s.botonVisor, { borderColor: t.linea }]} accessibilityRole="button"><Text style={[LETRA.cuerpo, s.blanco]}>Cerrar</Text></Pressable>
        </View>
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  raiz: { flex: 1 },
  franja: { flexDirection: 'row', alignItems: 'center', gap: ESP(2), paddingHorizontal: ESP(4), borderBottomWidth: 1, minHeight: TOQUE },
  accion: { paddingHorizontal: ESP(1) },
  lista: { padding: ESP(3), gap: ESP(2) },
  listaVacia: { flexGrow: 1, justifyContent: 'center' },
  centrado: { textAlign: 'center', paddingBottom: ESP(2) },
  renglonCentro: { minHeight: TOQUE, justifyContent: 'center' },
  vacio: { ...LETRA.cuerpo, textAlign: 'center', padding: ESP(6) },
  burbuja: { maxWidth: '86%', borderRadius: 16, paddingHorizontal: ESP(3), paddingVertical: ESP(2), gap: ESP(2) },
  mia: { alignSelf: 'flex-end' },
  suya: { alignSelf: 'flex-start', borderWidth: 1 },
  pendiente: { opacity: 0.8 },
  foto: { minHeight: TOQUE, borderRadius: 12, overflow: 'hidden' },
  imagen: { height: 200, borderRadius: 12 },
  ficha: { minHeight: TOQUE, flexDirection: 'row', alignItems: 'center', gap: ESP(3), borderWidth: 1, borderRadius: 12, padding: ESP(3) },
  pedidos: { flexDirection: 'row', gap: ESP(2), paddingHorizontal: ESP(3), paddingTop: ESP(2) },
  pedido: { borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(3), paddingVertical: ESP(2) },
  subiendo: { flexDirection: 'row', alignItems: 'center', gap: ESP(2), paddingHorizontal: ESP(3), paddingTop: ESP(2) },
  mini: { width: 44, height: 44, borderRadius: 8, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', opacity: 0.7 },
  miniImagen: { width: '100%', height: '100%' },
  compositor: { flexDirection: 'row', alignItems: 'flex-end', gap: ESP(2), margin: ESP(3), borderWidth: 1, borderRadius: 24, padding: ESP(1) },
  mas: { minHeight: TOQUE, minWidth: TOQUE, justifyContent: 'center', alignItems: 'center', borderRadius: 22, borderWidth: 1 },
  bandeja: { flexDirection: 'row', flexWrap: 'wrap', gap: ESP(3), marginHorizontal: ESP(3), marginTop: ESP(2), padding: ESP(3), borderWidth: 1, borderRadius: 16 },
  opcion: { flexBasis: '30%', flexGrow: 1, minHeight: TOQUE * 2, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: ESP(1) },
  notaBandeja: { width: '100%', textAlign: 'center' },
  grande: { minHeight: TOQUE, marginHorizontal: ESP(3), marginTop: ESP(2), borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: ESP(2), marginHorizontal: ESP(3), marginTop: ESP(2) },
  chica: { flexBasis: '30%', flexGrow: 1, minHeight: TOQUE, flexDirection: 'row', gap: ESP(1), borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  plegar: { width: '100%', minHeight: TOQUE / 2, alignItems: 'center', justifyContent: 'center' },
  mandarAudio: { minHeight: TOQUE - ESP(2), justifyContent: 'center', borderRadius: 999, paddingHorizontal: ESP(3) },
  avisoLinea: { textAlign: 'center', paddingTop: ESP(2) },
  entrada: { ...LETRA.cuerpo, flex: 1, maxHeight: 140, minHeight: TOQUE, paddingHorizontal: ESP(1), paddingVertical: ESP(2) },
  enviar: { minHeight: TOQUE, minWidth: TOQUE, justifyContent: 'center', alignItems: 'center', borderRadius: 22, borderWidth: 1, borderColor: 'transparent' },
  visor: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', justifyContent: 'center', padding: ESP(3), gap: ESP(3) },
  entera: { flex: 1, width: '100%' },
  pie: { color: '#ececee', textAlign: 'center' },
  botonesVisor: { flexDirection: 'row', gap: ESP(3), justifyContent: 'center', paddingBottom: ESP(4) },
  botonVisor: { minHeight: TOQUE, justifyContent: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(5) },
  blanco: { color: '#ececee' },
})
