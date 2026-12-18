/**
 * El Menú (Mobile 2.18, Fragua #356 y #352): todo a la vista, sin submenús ni «más». Arriba, La Fragua como entrada
 * propia; después cada tema con sus módulos, y debajo de cada módulo lo que se puede hacer adentro (lo rápido se hace
 * desde acá mismo: un gasto, compras, una comida, una nota, la banda, el informe, dictar o adjuntar). Al final, lo que vive
 * en la web (Corpus, Liga, Plan, Salud, Aprender, Mente, Crear, Clientes, Informe), cada acción a su vista.
 *
 * Antes (Mobile 2.13): por tema (Mente, Cuerpo, Plata, Gente, Lugar, Teléfono), de a tres por fila.
 * Mobile 2.0: todos los módulos a un toque, cada uno con su estado en una línea (lo que
 * importa de un vistazo: si escucha, si anota el recorrido, cuántos pasos, cuánto espera tu ok). Abajo, lo del
 * teléfono: cuándo sincronizó, lo que espera salir, y desvincular.
 */
import { useCallback, useEffect, useState } from 'react'
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import type { Credenciales } from '../api'
import { archivosEnCola, cuantoEnCola, estadoSincro, leerChat, resumenAudios } from '../almacen'
import { useEscuchaGlobal } from '../escuchaGlobal'
import { ACCIONES, FRAGUA, GRUPOS, MODULOS, WEB, urlWeb, type Accion, type EnWeb, type Modulo, type Rapida } from '../modulos'
import { AccionRapida, pedirInforme } from '../acciones'
import { pasosDeHoy } from '../pasos'
import { recorridoPrendido } from '../recorrido'
import { alCambiar, sincronizar } from '../sincronizar'
import { AREA_EXTRA, ESP, LETRA, TEMAS, TOQUE, fijarTema, useNombreTema, useTema, type NombreTema } from '../tema'
import { fijarAjuste } from '../almacen'
import { buscarActualizacion, versionActual } from '../actualizar'

const hora = (ms: number) => new Date(ms).toTimeString().slice(0, 5)
const mb = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(0, Math.round(b / 1e6))} MB`)

type Estado = { validar: number; pasos: number; recorrido: boolean; audios: { n: number; bytes: number }; sincro: number | null; error: string | null; espera: number }

export function Menu({ c, irA, desvincular, avisar, dictar, adjuntar }: { c: Credenciales; irA: (m: Modulo) => void; desvincular: () => void; avisar: (t: string) => void; dictar: () => void; adjuntar: () => void }) {
  const t = useTema()
  const e = useEscuchaGlobal()
  const tema = useNombreTema()
  const [x, setX] = useState<Estado | null>(null)
  const [sincronizando, setSincronizando] = useState(false)
  const [actualizando, setActualizando] = useState<string | null>(null)
  const [rapida, setRapida] = useState<Rapida | null>(null)

  const leer = useCallback(async () => {
    const [chat, pasos, recorrido, audios, sincro, cola, archivos] = await Promise.all([leerChat(), pasosDeHoy(), recorridoPrendido(), resumenAudios(), estadoSincro(), cuantoEnCola(), archivosEnCola()])
    setX({ validar: chat.paraValidar, pasos, recorrido, audios, sincro: sincro.sincronizadoEn, error: sincro.error, espera: cola.textos + cola.voces + archivos.length })
  }, [])
  useEffect(() => { void leer(); return alCambiar(() => { void leer() }) }, [leer])

  const estadoDe = (m: Modulo): string => {
    if (!x) return ''
    switch (m) {
      case 'hoy': return 'Charlar'
      case 'mapa': return x.recorrido ? 'Anotando' : 'Recorrido apagado'
      case 'escucha': return e.llamada ? '☎ En llamada' : e.activa ? (e.pausada ? 'En pausa' : e.tomado ? 'Sin sonido' : e.grabando ? '● Grabando' : 'Escuchando') : 'Apagada'
      case 'voces': return 'Tu voz y la de cada agente'
      case 'academia': return 'Practicar'
      case 'validar': return x.validar ? `${x.validar} esperan` : 'Nada pendiente'
      case 'actividad': return `${x.pasos.toLocaleString('es-AR')} pasos`
      case 'audios': return x.audios.n ? `${x.audios.n} · ${mb(x.audios.bytes)}` : 'Ninguno todavía'
      case 'captura': return 'Qué capta'
      case 'diario': return 'Tu día en una línea'
      case 'run': return 'La banda de ahora'
      case 'compras': return 'La lista'
      case 'estado': return 'Qué está captando'
      case 'plata': return 'Anotar y firmar'
      case 'semana': return 'Tus 7 días'
      case 'buscar': return 'Todo Deprocast'
      case 'gente': return 'A quién le toca'
      case 'respirar': return 'Ejercicios guiados'
      case 'animo': return 'Cómo venís'
      case 'calendario': return 'Tu agenda'
      case 'correo': return 'Lo importante'
      case 'musica': return 'Lo que escuchás'
      case 'conexiones': return 'Qué anda'
      case 'metricas': return 'Tu uso'
      case 'sueno': return 'Lo que soñaste'
      default: return ''
    }
  }
  const resaltar = (m: Modulo) => (m === 'escucha' && e.activa) || (m === 'mapa' && !!x?.recorrido) || (m === 'validar' && !!x?.validar)

  const accion = (m: Modulo, a: Accion) => {
    if (!a.hacer) return irA(m)
    if (a.hacer === 'dictar') return dictar()
    if (a.hacer === 'adjuntar') return adjuntar()
    if (a.hacer === 'informe') { void pedirInforme(c); avisar('Informe pedido: llega a Hoy'); return }
    setRapida(a.hacer)
  }
  const abrirWeb = (vista: string) => void Linking.openURL(urlWeb(c.servidor, vista)).catch(() => avisar('No pude abrir la web'))

  const Chip = ({ texto, rapido, onPress }: { texto: string; rapido: boolean; onPress: () => void }) => (
    <Pressable onPress={onPress} hitSlop={AREA_EXTRA} style={({ pressed }) => [s.chip, { borderColor: rapido ? t.acento : t.linea, backgroundColor: pressed ? t.linea : 'transparent' }]} accessibilityRole="button" accessibilityLabel={texto}>
      <Text style={[LETRA.chica, { color: rapido ? t.acento : t.texto, fontWeight: rapido ? '700' : '500' }]}>{texto}</Text>
    </Pressable>
  )
  const TarjetaWeb = ({ w, destacada = false }: { w: EnWeb; destacada?: boolean }) => (
    <View style={[s.tarjeta, { backgroundColor: t.panel, borderColor: destacada ? t.acento : t.linea }]}>
      <Pressable onPress={() => abrirWeb(w.vista)} style={s.cabeza} accessibilityRole="link" accessibilityLabel={`${w.nombre}, en la web`}>
        <Text style={LETRA.titulo}>{w.icono}</Text>
        <Text style={[LETRA.cuerpo, s.flex, { color: t.texto, fontWeight: '700' }]}>{w.nombre}</Text>
        <Text style={[LETRA.chica, { color: t.tenue }]}>web ↗</Text>
      </Pressable>
      <View style={s.chips}>{w.acciones.map(([nombre, vista]) => <Chip key={nombre} texto={nombre} rapido={false} onPress={() => abrirWeb(vista)} />)}</View>
    </View>
  )

  const actualizar = async () => { setSincronizando(true); try { await sincronizar(c) } finally { setSincronizando(false); void leer() } }

  return (
    <ScrollView style={{ backgroundColor: t.fondo }} contentContainerStyle={s.raiz}>
      <TarjetaWeb w={FRAGUA} destacada />

      {GRUPOS.map((g) => (
        <View key={g.nombre} style={s.grupo}>
          <Text style={[LETRA.chica, s.tema, { color: t.tenue }]}>{g.nombre.toUpperCase()}</Text>
          {g.modulos.map((m) => (
            <View key={m} style={[s.tarjeta, { backgroundColor: t.panel, borderColor: resaltar(m) ? t.acento : t.linea }]}>
              <Pressable onPress={() => irA(m)} style={s.cabeza} accessibilityRole="button" accessibilityLabel={`${MODULOS[m].nombre}: ${estadoDe(m)}`}>
                <Text style={LETRA.titulo}>{MODULOS[m].icono}</Text>
                <Text style={[LETRA.cuerpo, s.flex, { color: t.texto, fontWeight: '700' }]} numberOfLines={1}>{MODULOS[m].nombre}</Text>
                <Text style={[LETRA.chica, { color: resaltar(m) ? t.acento : t.tenue }]} numberOfLines={1}>{estadoDe(m)}</Text>
              </Pressable>
              {ACCIONES[m].length ? (
                <View style={s.chips}>{ACCIONES[m].map((a) => <Chip key={a.nombre} texto={a.icono ? `${a.icono} ${a.nombre}` : a.nombre} rapido={!!a.hacer} onPress={() => accion(m, a)} />)}</View>
              ) : null}
            </View>
          ))}
        </View>
      ))}

      <View style={s.grupo}>
        <Text style={[LETRA.chica, s.tema, { color: t.tenue }]}>EN LA WEB</Text>
        {WEB.map((w) => <TarjetaWeb key={w.id} w={w} />)}
      </View>

      <Text style={[LETRA.chica, s.seccion, { color: t.tenue }]}>ESTE TELÉFONO · {c.nombre}</Text>
      <View style={[s.caja, { backgroundColor: t.panel, borderColor: t.linea }]}>
        <Pressable onPress={actualizar} style={s.renglon} accessibilityRole="button" accessibilityLabel="Sincronizar ahora">
          <View style={{ flex: 1 }}>
            <Text style={[LETRA.cuerpo, { color: x?.error ? t.mal : t.texto }]} numberOfLines={1}>
              {sincronizando ? 'Sincronizando…' : x?.error ? 'Sin conexión con Deprocast' : x?.sincro ? `Al día · ${hora(x.sincro)}` : 'Sin sincronizar'}
            </Text>
            {x?.espera ? <Text style={[LETRA.chica, { color: t.tenue }]}>{x.espera} esperando salir</Text> : null}
          </View>
          <Text style={[LETRA.cuerpo, { color: t.acento, fontWeight: '700' }]}>↻</Text>
        </Pressable>
        <View style={[s.separador, { backgroundColor: t.linea }]} />
        <Pressable onPress={async () => { setActualizando('Buscando…'); setActualizando(await buscarActualizacion()) }} style={s.renglon} accessibilityRole="button" accessibilityLabel="Buscar actualización">
          <View style={{ flex: 1 }}>
            <Text style={[LETRA.cuerpo, { color: t.texto }]}>Buscar actualización</Text>
            <Text style={[LETRA.chica, { color: t.tenue }]} numberOfLines={2}>{actualizando ?? `Versión ${versionActual()}`}</Text>
          </View>
          <Text style={[LETRA.cuerpo, { color: t.acento, fontWeight: '700' }]}>⤓</Text>
        </Pressable>
        <View style={[s.separador, { backgroundColor: t.linea }]} />
        <View style={s.temas}>
          {(Object.keys(TEMAS) as NombreTema[]).map((n) => (
            <Pressable key={n} onPress={() => fijarTema(n, (x) => void fijarAjuste('tema', x))} style={[s.temaChip, { borderColor: tema === n ? t.acento : t.linea, backgroundColor: tema === n ? t.acento : 'transparent' }]} hitSlop={AREA_EXTRA} accessibilityRole="radio" accessibilityState={{ selected: tema === n }}>
              <Text style={[LETRA.chica, { color: tema === n ? t.sobreAcento : t.texto, fontWeight: '700' }]}>{TEMAS[n].nombre}</Text>
            </Pressable>
          ))}
        </View>
        <View style={[s.separador, { backgroundColor: t.linea }]} />
        <Pressable onPress={desvincular} style={s.renglon} accessibilityRole="button">
          <Text style={[LETRA.cuerpo, { color: t.mal }]}>Desvincular</Text>
        </Pressable>
      </View>
      <AccionRapida c={c} tipo={rapida} cerrar={(m) => { setRapida(null); if (m) avisar(m) }} />
    </ScrollView>
  )
}

const s = StyleSheet.create({
  raiz: { padding: ESP(4), gap: ESP(3) },
  grupo: { gap: ESP(2) },
  tema: { letterSpacing: 1 },
  flex: { flex: 1 },
  tarjeta: { borderWidth: 1, borderRadius: 16, paddingHorizontal: ESP(3), paddingBottom: ESP(3), gap: ESP(1) },
  cabeza: { minHeight: TOQUE, flexDirection: 'row', alignItems: 'center', gap: ESP(3) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: ESP(2) },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(3), paddingVertical: ESP(1) },
  seccion: { marginTop: ESP(4), letterSpacing: 1 },
  caja: { borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  renglon: { minHeight: TOQUE + ESP(2), flexDirection: 'row', alignItems: 'center', paddingHorizontal: ESP(4), gap: ESP(3) },
  separador: { height: 1 },
  temas: { flexDirection: 'row', flexWrap: 'wrap', gap: ESP(2), padding: ESP(4) },
  temaChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(3), paddingVertical: ESP(2) },
})
