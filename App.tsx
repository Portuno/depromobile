/**
 * Deprocast en el teléfono. Mobile 2.0: la navegación se rehace alrededor de un menú directo.
 * - Abajo, cuatro botones fijos: Hoy (el chat), Mapa, Escucha y Menú.
 * - El Menú tiene todos los módulos a un toque, cada uno con su estado en una línea (Validar, Actividad, Audios,
 *   Captura y permisos…) y lo del teléfono (sincronización, desvincular).
 * La escucha sigue siendo de la app (EscuchaGlobal): no se apaga al cambiar de módulo, y el botón de Escucha lo dice con
 * un punto (dorado escuchando, rojo grabando).
 * Sin vincular: Vincular; recién vinculado: Rescate; lo que llega por «Compartir → Deprocast», Compartir.
 *
 * Mobile 2.13: al abrir, Inicio (el tablero). Abajo, cinco: Inicio, Hoy, Mapa, Escucha y Menú; deslizando de costado se
 * pasa de uno al vecino (menos en el Mapa, que se arrastra). Cada cambio de módulo entra con una transición corta.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Animated, Linking, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native'
import { esPedidoDeDictado, pestanaDelLink } from './src/logica/atajo'
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import type { ReactNode } from 'react'
import { useAltoTeclado } from './src/teclado'
import { StatusBar } from 'expo-status-bar'
import { useIncomingShare } from 'expo-sharing'
import { estadoRescate, leerCredenciales, olvidarCredenciales, type Credenciales } from './src/api'
import { borrarTodo, cuantoEnCola } from './src/almacen'
import { sincronizar, useSincronizacion } from './src/sincronizar'
import { recuperarTramos } from './src/tramos'
import { registrarCapas } from './src/capas'
import { registrarCaptura } from './src/captura'
import { registrarRecorrido } from './src/recorrido'
import { registrarArchivos } from './src/archivos'
import { registrarPasos } from './src/pasos'
import { registrarFondo } from './src/fondo'
import { registrarAvisos } from './src/avisos'
import { registrarPagos } from './src/pagos'
import { subirUsoTelefono } from './src/uso'
import { borrarCarpetaAudios } from './src/audios'
import * as Notifications from 'expo-notifications'
import { registrarCarga } from './src/carga'
import { revisarFotosNuevas } from './src/fotos'
import { atenderRespuesta, registrarManana } from './src/manana'
import { registrarContexto } from './src/contexto'
import { registrarSonando } from './src/sonando'
import { registrarComunicaciones } from './src/comunicaciones'
import { registrarSitios } from './src/sitios'
import { Animo } from './src/pantallas/Animo'
import { Sueno } from './src/pantallas/Sueno'
import { Diario } from './src/pantallas/Diario'
import { Run } from './src/pantallas/Run'
import { Compras } from './src/pantallas/Compras'
import { Estado } from './src/pantallas/Estado'
import { Plata } from './src/pantallas/Plata'
import { Semana } from './src/pantallas/Semana'
import { Buscar } from './src/pantallas/Buscar'
import { Gente } from './src/pantallas/Gente'
import { Respirar } from './src/pantallas/Respirar'
import { Gasto } from './src/pantallas/Gasto'
import { registrarRun } from './src/run'
import { refrescarGeovallas } from './src/geovallas'
import { instalarReporteDeErrores } from './src/errores'
import { Captura } from './src/pantallas/Captura'
import { Mapa } from './src/pantallas/Mapa'
import { Compartir } from './src/pantallas/Compartir'
import { publicarDestino } from './modules/compartir-directo'
import { Validar } from './src/pantallas/Validar'
import { Vincular } from './src/pantallas/Vincular'
import { Hoy } from './src/pantallas/Hoy'
import { Escucha } from './src/pantallas/Escucha'
import { Rescate } from './src/pantallas/Rescate'
import { Menu } from './src/pantallas/Menu'
import { Actividad } from './src/pantallas/Actividad'
import { Audios } from './src/pantallas/Audios'
import { Inicio } from './src/pantallas/Inicio'
import { Calendario } from './src/pantallas/Calendario'
import { Correo } from './src/pantallas/Correo'
import { Musica } from './src/pantallas/Musica'
import { Voces } from './src/pantallas/Voces'
import { Academia } from './src/pantallas/Academia'
import { Llamada } from './src/pantallas/Llamada'
import { Conexiones } from './src/pantallas/Conexiones'
import { Metricas } from './src/pantallas/Metricas'
import { anotarModulo, registrarUsoApp } from './src/uso-app'
import { Cartel } from './src/cartel'
import { EscuchaGlobal, useEscuchaGlobal } from './src/escuchaGlobal'
import { type Modulo, MODULOS, BARRA, vecinoEnBarra } from './src/modulos'
import { ESP, LETRA, TOQUE, fijarTema, fuentesCargadas, useTema, type NombreTema } from './src/tema'
import { useFonts } from 'expo-font'
import { Cinzel_700Bold } from '@expo-google-fonts/cinzel/700Bold'
import { EBGaramond_400Regular } from '@expo-google-fonts/eb-garamond/400Regular'
import { EBGaramond_700Bold } from '@expo-google-fonts/eb-garamond/700Bold'
import { IstokWeb_400Regular } from '@expo-google-fonts/istok-web/400Regular'
import { IstokWeb_700Bold } from '@expo-google-fonts/istok-web/700Bold'
import { leerAjuste } from './src/almacen'
import { Navegador } from './src/navegador'

// Los errores sin atrapar se reportan a Deprocast (Mobile 2.5): se arregla sin tener el teléfono en la mano.
instalarReporteDeErrores()

export default function App() {
  const t = useTema()
  const [c, setC] = useState<Credenciales | null | undefined>(undefined)
  // Mobile 2.15: el tema elegido (guardado en el teléfono) y las fuentes de los temas.
  const [fuentes] = useFonts({ Cinzel_700Bold, EBGaramond_400Regular, EBGaramond_700Bold, IstokWeb_400Regular, IstokWeb_700Bold })
  useEffect(() => { if (fuentes) fuentesCargadas() }, [fuentes])
  useEffect(() => { void leerAjuste('tema').then((n) => { if (n) fijarTema(n as NombreTema) }).catch(() => {}) }, [])
  const [modulo, setModulo] = useState<Modulo>('inicio')
  // La transición (Mobile 2.13): el módulo nuevo entra desde el lado hacia el que te moviste en la barra.
  const entrada = useRef(new Animated.Value(1)).current
  const lado = useRef(0)
  const anterior = useRef<Modulo>('inicio')
  // El lado se decide en el mismo render que cambia el módulo (así la primera imagen ya sale corrida).
  if (anterior.current !== modulo) {
    const a = BARRA.indexOf(anterior.current)
    const b = BARRA.indexOf(modulo)
    lado.current = a >= 0 && b >= 0 ? Math.sign(b - a) : 0
    anterior.current = modulo
    entrada.setValue(0)
  }
  useEffect(() => { anotarModulo(modulo) }, [modulo])
  useEffect(() => {
    Animated.timing(entrada, { toValue: 1, duration: 180, useNativeDriver: true }).start()
  }, [modulo, entrada])
  // Deslizar de costado: al vecino de la barra.
  const moduloRef = useRef(modulo)
  moduloRef.current = modulo
  const deslizar = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => moduloRef.current !== 'mapa' && moduloRef.current !== 'validar' && Math.abs(g.dx) > 48 && Math.abs(g.dy) < Math.abs(g.dx) / 3,
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) < 80 && Math.abs(g.vx) < 0.5) return
      const m = vecinoEnBarra(moduloRef.current, g.dx < 0 ? 1 : -1)
      if (m) setModulo(m)
    },
    onPanResponderTerminationRequest: () => true,
  }), [])
  const [rescate, setRescate] = useState(false)
  // La confirmación de lo compartido (Fragua #313): un cartel arriba que se va solo, no un diálogo que tapa Hoy.
  const [cartel, setCartel] = useState<string | null>(null)
  const cerrarCartel = useCallback(() => setCartel(null), [])
  // Lo que llega por «Compartir → Deprocast» (con los archivos ya copiados a la caché de la app).
  const compartido = useIncomingShare()
  // El icono rápido «Dictar a Deprocast» (Fragua #300): abre la app por deprocast://dictar → Hoy con la escucha prendida.
  const [dictar, setDictar] = useState(0)
  // Mobile 2.18: «Adjuntar» desde el Menú abre Hoy con la bandeja abierta.
  const [bandeja, setBandeja] = useState(0)
  useEffect(() => {
    const ver = (url: string | null | undefined) => {
      if (esPedidoDeDictado(url)) { setModulo('hoy'); setDictar(Date.now()); return }
      // El widget: Validar abre la tanda; tocarlo, Hoy.
      const p = pestanaDelLink(url)
      if (p) setModulo(p)
    }
    void Linking.getInitialURL().then(ver).catch(() => {})
    const x = Linking.addEventListener('url', (e) => ver(e.url))
    return () => x.remove()
  }, [])
  const items = compartido.resolvedSharedPayloads.length ? compartido.resolvedSharedPayloads : compartido.sharedPayloads
  useEffect(() => { void leerCredenciales().then(setC) }, [])
  // Un teléfono recién vinculado (o que quedó a mitad) pasa primero por el rescate. Sin red, se sigue y se pregunta después.
  useEffect(() => { if (c) void estadoRescate(c).then((r) => setRescate(r.estado === 'rescate')).catch(() => {}) }, [c])
  // La sincronización es de la app, no de una pantalla (Mobile 1.0).
  const hayPendientes = useCallback(async () => { const n = await cuantoEnCola(); return n.textos + n.voces > 0 }, [])
  useSincronizacion(c && !rescate ? c : null, hayPendientes)
  // Al abrir: lo que quedó a medias (la app se cerró grabando) vuelve a la cola, y las capas salen con cada sincronización.
  useEffect(() => {
    if (!c) return
    registrarCapas()
    registrarCaptura()
    registrarRecorrido()
    registrarArchivos()
    publicarDestino()
    void registrarPasos().then(() => registrarFondo())
    void registrarAvisos(c).catch(() => {})
    registrarPagos()
    void subirUsoTelefono(c).catch(() => null)
    void recuperarTramos().then((n) => { if (n) void sincronizar(c) }).catch(() => {})
    // Mobile 2.1: la carga (para el sueño), los avisos de ánimo y las fotos nuevas de la galería.
    void registrarCarga()
    registrarManana()
    registrarContexto()
    registrarSonando()
    registrarComunicaciones()
    registrarSitios()
    registrarUsoApp()
    registrarRun(c)
    void refrescarGeovallas(c, { forzar: true }).catch(() => {})
    void revisarFotosNuevas().then((n) => { if (n) void sincronizar(c) }).catch(() => {})
  }, [c])

  // Lo que hiciste con un aviso: un botón de ánimo lo anota; tocar el aviso abre su módulo (también si abrió la app).
  useEffect(() => {
    if (!c) return
    const atender = (r: Notifications.NotificationResponse | null) => { if (r) void atenderRespuesta(r, c, setModulo).then((m) => { if (m) setCartel(m) }) }
    void Notifications.getLastNotificationResponseAsync().then(atender).catch(() => {})
    const x = Notifications.addNotificationResponseReceivedListener(atender)
    return () => x.remove()
  }, [c])

  const desvincular = () => Alert.alert('¿Desvincular este teléfono?', 'Se borra el token y todo lo guardado acá, audios incluidos. En Deprocast, revocalo también en Apps conectadas.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Desvincular', style: 'destructive', onPress: async () => { await olvidarCredenciales(); await borrarTodo(); borrarCarpetaAudios(); setC(null) } },
  ])

  if (c === undefined) return <View style={{ flex: 1, backgroundColor: t.fondo }} />
  // La pantalla respeta las barras del sistema arriba y abajo (en Android, la de estado y la de navegación la tapaban).
  return (
    <SafeAreaProvider>
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={[s.raiz, { backgroundColor: t.fondo }]}>
      <StatusBar style="light" />
      {!c ? <Vincular alVincular={(x) => { setC(x); setRescate(true) }} /> : rescate ? <Rescate c={c} alTerminar={() => setRescate(false)} /> : items.length ? (
        <Compartir c={c} items={items} resolviendo={compartido.isResolving} listo={(m) => { compartido.clearSharedPayloads(); setModulo('hoy'); setCartel(m) }} />
      ) : (
        <EscuchaGlobal c={c}>
          <ConTeclado>
          <Animated.View style={[s.cuerpo, { opacity: entrada, transform: [{ translateX: entrada.interpolate({ inputRange: [0, 1], outputRange: [lado.current * 32, 0] }) }] }]} {...deslizar.panHandlers}>
            {modulo === 'inicio' ? <Inicio c={c} irA={setModulo} dictar={() => { setModulo('hoy'); setDictar(Date.now()) }} avisar={setCartel} />
              : modulo === 'hoy' ? <Hoy c={c} irA={setModulo} dictar={dictar} bandeja={bandeja} />
              : modulo === 'calendario' ? <Calendario c={c} avisar={setCartel} />
              : modulo === 'correo' ? <Correo c={c} avisar={setCartel} />
              : modulo === 'musica' ? <Musica c={c} />
              : modulo === 'voces' ? <Voces c={c} avisar={setCartel} />
              : modulo === 'academia' ? <Academia c={c} cerrar={() => setModulo('menu')} />
              : modulo === 'conexiones' ? <Conexiones c={c} />
              : modulo === 'metricas' ? <Metricas c={c} />
              : modulo === 'diario' ? <Diario c={c} irA={setModulo} avisar={setCartel} />
              : modulo === 'run' ? <Run c={c} irA={setModulo} />
              : modulo === 'compras' ? <Compras c={c} />
              : modulo === 'estado' ? <Estado c={c} irA={setModulo} />
              : modulo === 'plata' ? <Plata c={c} avisar={setCartel} />
              : modulo === 'semana' ? <Semana c={c} irA={setModulo} />
              : modulo === 'buscar' ? <Buscar c={c} />
              : modulo === 'gente' ? <Gente c={c} />
              : modulo === 'respirar' ? <Respirar c={c} avisar={setCartel} />
              : modulo === 'gasto' ? <Gasto c={c} avisar={setCartel} />
              : modulo === 'animo' ? <Animo c={c} irA={setModulo} avisar={setCartel} />
              : modulo === 'sueno' ? <Sueno c={c} irA={setModulo} avisar={setCartel} />
              : modulo === 'mapa' ? <Mapa c={c} avisar={setCartel} />
              : modulo === 'escucha' ? <Escucha c={c} />
              : modulo === 'validar' ? <Validar c={c} />
              : modulo === 'actividad' ? <Actividad irA={setModulo} />
              : modulo === 'audios' ? <Audios />
              : modulo === 'captura' ? <Captura cerrar={() => { setModulo('menu'); void registrarFondo(); void registrarAvisos(c).catch(() => {}) }} />
              : <Menu c={c} irA={setModulo} desvincular={desvincular} avisar={setCartel} dictar={() => { setModulo('hoy'); setDictar(Date.now()) }} adjuntar={() => { setModulo('hoy'); setBandeja(Date.now()) }} />}
          </Animated.View>
          <Llamada />
          <Barra actual={modulo} irA={setModulo} />
          </ConTeclado>
        </EscuchaGlobal>
      )}
    </SafeAreaView>
    <Cartel texto={cartel} cerrar={cerrarCartel} />
    <Navegador />
    </SafeAreaProvider>
  )
}

/**
 * El lugar del teclado (Mobile 2.18, Fragua #352): lo deja la app entera, no cada pantalla, así la barra de abajo queda
 * a la vista (arriba del teclado) con el chat abierto y nada desaparece al escribir.
 */
function ConTeclado({ children }: { children: ReactNode }) {
  const teclado = useAltoTeclado()
  const bordes = useSafeAreaInsets()
  return <View style={[s.cuerpo, { paddingBottom: teclado ? Math.max(0, teclado - bordes.bottom) : 0 }]}>{children}</View>
}

/** Los cuatro botones de abajo. Un módulo que no está en la barra ilumina «Menú». */
function Barra({ actual, irA }: { actual: Modulo; irA: (m: Modulo) => void }) {
  const t = useTema()
  const e = useEscuchaGlobal()
  return (
    <View style={[s.barra, { borderColor: t.linea, backgroundColor: t.panel }]} accessibilityRole="tablist">
      {BARRA.map((m) => {
        const activo = actual === m || (m === 'menu' && !BARRA.includes(actual))
        const punto = m === 'escucha' && e.activa ? (e.grabando ? t.mal : t.acento) : null
        return (
          <Pressable key={m} onPress={() => irA(m)} style={s.boton} accessibilityRole="tab" accessibilityState={{ selected: activo }} accessibilityLabel={MODULOS[m].nombre}>
            <View>
              <Text style={[LETRA.titulo, s.icono, { opacity: activo ? 1 : 0.55 }]}>{MODULOS[m].icono}</Text>
              {punto ? <View style={[s.punto, { backgroundColor: punto, borderColor: t.panel }]} /> : null}
            </View>
            <Text style={[LETRA.chica, { color: activo ? t.acento : t.tenue, fontWeight: activo ? '700' : '500' }]}>{MODULOS[m].nombre}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const s = StyleSheet.create({
  raiz: { flex: 1 },
  cuerpo: { flex: 1 },
  barra: { flexDirection: 'row', borderTopWidth: 1 },
  boton: { flex: 1, minHeight: TOQUE + ESP(4), alignItems: 'center', justifyContent: 'center', paddingVertical: ESP(1) },
  icono: { textAlign: 'center' },
  punto: { position: 'absolute', top: 0, right: -ESP(2), width: ESP(3), height: ESP(3), borderRadius: ESP(2), borderWidth: 2 },
})
