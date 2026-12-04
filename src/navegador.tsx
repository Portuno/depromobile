/**
 * El navegador de adentro (Fragua #385, APK 1.9.0): los links de la app (el chat, las piezas, el corpus) se abren en una
 * vista propia sin salir de Deprocast.
 * - Arriba: cerrar, la dirección (se toca y se escribe otra, o una búsqueda) y recargar o parar; una barrita de carga.
 * - Abajo: atrás, adelante y «Abrir afuera» (el navegador del sistema). El botón atrás del teléfono va atrás en la página
 *   y, al principio, cierra.
 * - Las sesiones de los sitios quedan (cookies guardadas). Lo que el WebView no puede (el login de Google, pagos, las apps
 *   de Google, las descargas, mailto/tel) sale solo al navegador o a su app, y lo dice.
 * - Sin red o si la página no carga: lo dice, con «Reintentar» y «Abrir afuera».
 */
import { useEffect, useRef, useState, type ComponentType, type Ref } from 'react'
import { Linking, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { WebView, type WebViewNavigation, type WebViewProps } from 'react-native-webview'
import { corta, destinoDe, direccionDe } from './logica/navegador'
import { AREA_EXTRA, ESP, LETRA, TOQUE, useTema } from './tema'

/** Los tipos de react-native-webview 14 no cierran con los de React de este SDK: el componente, con sus props a mano. */
const Web = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>

let abrirAca: ((url: string) => void) | null = null

/** Abrir un link: adentro si se puede, si no en el navegador del sistema (o su app). */
export function abrirLink(url: string) {
  if (abrirAca && destinoDe(url) === 'adentro') abrirAca(url)
  else void Linking.openURL(url).catch(() => {})
}

type Estado = { url: string; titulo: string; atras: boolean; adelante: boolean; cargando: boolean; progreso: number }

export function Navegador() {
  const t = useTema()
  const bordes = useSafeAreaInsets()
  const web = useRef<WebView>(null)
  const [inicio, setInicio] = useState<string | null>(null)
  const [e, setE] = useState<Estado>({ url: '', titulo: '', atras: false, adelante: false, cargando: true, progreso: 0 })
  const [escribiendo, setEscribiendo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  useEffect(() => { abrirAca = (u) => { setInicio(u); setE({ url: u, titulo: '', atras: false, adelante: false, cargando: true, progreso: 0 }); setError(null); setEscribiendo(null) }; return () => { abrirAca = null } }, [])
  useEffect(() => { if (!aviso) return; const x = setTimeout(() => setAviso(null), 2500); return () => clearTimeout(x) }, [aviso])
  if (!inicio) return null

  const cerrar = () => { setInicio(null); setError(null) }
  const afuera = (u = e.url || inicio) => void Linking.openURL(u).catch(() => setAviso('No pude abrirlo afuera'))
  const ir = () => {
    const u = escribiendo != null ? direccionDe(escribiendo) : null
    setEscribiendo(null)
    if (!u) return
    if (destinoDe(u) === 'afuera') { afuera(u); return }
    setError(null); setInicio(u); setE((x) => ({ ...x, url: u }))
  }
  const cambio = (n: WebViewNavigation) => setE((x) => ({ ...x, url: n.url, titulo: n.title ?? '', atras: n.canGoBack, adelante: n.canGoForward, cargando: n.loading }))

  return (
    <Modal visible animationType="slide" onRequestClose={() => (e.atras ? web.current?.goBack() : cerrar())} statusBarTranslucent>
      <View style={[s.raiz, { backgroundColor: t.fondo, paddingTop: bordes.top, paddingBottom: bordes.bottom }]}>
        <View style={[s.barra, { borderColor: t.linea }]}>
          <Pressable onPress={cerrar} style={s.boton} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel="Cerrar el navegador">
            <Text style={[LETRA.titulo, { color: t.texto }]}>✕</Text>
          </Pressable>
          <TextInput
            value={escribiendo ?? corta(e.url)}
            onFocus={() => setEscribiendo(e.url)}
            onBlur={() => setEscribiendo(null)}
            onChangeText={setEscribiendo}
            onSubmitEditing={ir}
            selectTextOnFocus autoCapitalize="none" autoCorrect={false} keyboardType="url" returnKeyType="go" keyboardAppearance="dark"
            style={[s.direccion, { color: t.texto, backgroundColor: t.panel, borderColor: t.linea }]}
            accessibilityLabel="Dirección"
          />
          <Pressable onPress={() => (e.cargando ? web.current?.stopLoading() : (setError(null), web.current?.reload()))} style={s.boton} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel={e.cargando ? 'Parar' : 'Recargar'}>
            <Text style={[LETRA.titulo, { color: t.acento }]}>{e.cargando ? '■' : '↻'}</Text>
          </Pressable>
        </View>
        {e.cargando ? <View style={[s.progreso, { width: `${Math.max(5, Math.round(e.progreso * 100))}%`, backgroundColor: t.acento }]} /> : <View style={s.progresoVacio} />}

        {error ? (
          <View style={s.error}>
            <Text style={[LETRA.titulo, { color: t.texto, textAlign: 'center' }]}>No cargó</Text>
            <Text style={[LETRA.chica, { color: t.tenue, textAlign: 'center' }]}>{corta(e.url || inicio)} · {error}</Text>
            <Pressable onPress={() => { setError(null); web.current?.reload() }} style={[s.grande, { backgroundColor: t.acento }]} accessibilityRole="button"><Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]}>Reintentar</Text></Pressable>
            <Pressable onPress={() => afuera()} style={[s.grande, { borderColor: t.linea, borderWidth: 1 }]} accessibilityRole="button"><Text style={[LETRA.cuerpo, { color: t.texto }]}>Abrir afuera ↗</Text></Pressable>
          </View>
        ) : null}
        <Web
          ref={web}
          source={{ uri: inicio }}
          style={[s.flex, error ? s.oculto : null, { backgroundColor: t.fondo }]}
          originWhitelist={['*']}
          javaScriptEnabled domStorageEnabled sharedCookiesEnabled thirdPartyCookiesEnabled
          setSupportMultipleWindows={false}
          allowsBackForwardNavigationGestures
          allowsInlineMediaPlayback
          pullToRefreshEnabled
          forceDarkOn
          onNavigationStateChange={cambio}
          onLoadProgress={(x) => setE((y) => ({ ...y, progreso: x.nativeEvent.progress }))}
          onLoadStart={() => setE((y) => ({ ...y, cargando: true }))}
          onLoadEnd={() => setE((y) => ({ ...y, cargando: false }))}
          onError={(x) => setError(x.nativeEvent.description || 'sin conexión')}
          onShouldStartLoadWithRequest={(r) => {
            if (destinoDe(r.url) === 'adentro') return true
            if (r.isTopFrame === false) return false // un recuadro de la página (publicidad): no sale solo
            void Linking.openURL(r.url).then(() => setAviso('Se abrió afuera (acá no se puede)')).catch(() => setAviso('No hay app para abrir eso'))
            return false
          }}
        />

        <View style={[s.abajo, { borderColor: t.linea }]}>
          <Pressable onPress={() => web.current?.goBack()} disabled={!e.atras} style={[s.boton, { opacity: e.atras ? 1 : 0.35 }]} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel="Atrás"><Text style={[LETRA.titulo, { color: t.acento }]}>‹</Text></Pressable>
          <Pressable onPress={() => web.current?.goForward()} disabled={!e.adelante} style={[s.boton, { opacity: e.adelante ? 1 : 0.35 }]} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel="Adelante"><Text style={[LETRA.titulo, { color: t.acento }]}>›</Text></Pressable>
          <Text style={[LETRA.chica, s.flex, { color: t.tenue }]} numberOfLines={1}>{aviso ?? e.titulo}</Text>
          <Pressable onPress={() => afuera()} style={s.afuera} hitSlop={AREA_EXTRA} accessibilityRole="button" accessibilityLabel="Abrir en el navegador del sistema">
            <Text style={[LETRA.chica, { color: t.acento, fontWeight: '700' }]}>Abrir afuera ↗</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  raiz: { flex: 1 },
  flex: { flex: 1 },
  oculto: { height: 0, flex: 0 },
  barra: { flexDirection: 'row', alignItems: 'center', gap: ESP(2), paddingHorizontal: ESP(2), paddingVertical: ESP(2), borderBottomWidth: 1 },
  boton: { minWidth: TOQUE, minHeight: TOQUE, alignItems: 'center', justifyContent: 'center' },
  direccion: { ...LETRA.chica, flex: 1, minHeight: TOQUE - ESP(2), borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(4) },
  progreso: { height: 2 },
  progresoVacio: { height: 2 },
  error: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: ESP(3), padding: ESP(6) },
  grande: { minHeight: TOQUE + ESP(2), alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  abajo: { flexDirection: 'row', alignItems: 'center', gap: ESP(2), paddingHorizontal: ESP(2), borderTopWidth: 1 },
  afuera: { minHeight: TOQUE, justifyContent: 'center', paddingHorizontal: ESP(2) },
})
