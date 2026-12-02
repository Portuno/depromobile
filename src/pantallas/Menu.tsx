/**
 * El Menú (Mobile 2.13): por tema (Mente, Cuerpo, Plata, Gente, Lugar, Teléfono), de a tres por fila.
 * Mobile 2.0: todos los módulos a un toque, cada uno con su estado en una línea (lo que
 * importa de un vistazo: si escucha, si anota el recorrido, cuántos pasos, cuánto espera tu ok). Abajo, lo del
 * teléfono: cuándo sincronizó, lo que espera salir, y desvincular.
 */
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import type { Credenciales } from '../api'
import { archivosEnCola, cuantoEnCola, estadoSincro, leerChat, resumenAudios } from '../almacen'
import { useEscuchaGlobal } from '../escuchaGlobal'
import { GRUPOS, MODULOS, type Modulo } from '../modulos'
import { pasosDeHoy } from '../pasos'
import { recorridoPrendido } from '../recorrido'
import { alCambiar, sincronizar } from '../sincronizar'
import { AREA_EXTRA, ESP, LETRA, TEMAS, TOQUE, fijarTema, useNombreTema, useTema, type NombreTema } from '../tema'
import { fijarAjuste } from '../almacen'
import { buscarActualizacion, versionActual } from '../actualizar'

const hora = (ms: number) => new Date(ms).toTimeString().slice(0, 5)
const mb = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(0, Math.round(b / 1e6))} MB`)

type Estado = { validar: number; pasos: number; recorrido: boolean; audios: { n: number; bytes: number }; sincro: number | null; error: string | null; espera: number }

export function Menu({ c, irA, desvincular }: { c: Credenciales; irA: (m: Modulo) => void; desvincular: () => void }) {
  const t = useTema()
  const e = useEscuchaGlobal()
  const tema = useNombreTema()
  const [x, setX] = useState<Estado | null>(null)
  const [sincronizando, setSincronizando] = useState(false)
  const [actualizando, setActualizando] = useState<string | null>(null)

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
      case 'escucha': return e.activa ? (e.grabando ? '● Grabando' : 'Escuchando') : 'Apagada'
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

  // Cada tema, de a tres por fila.
  const enFilas = (ms: Modulo[]) => { const f: Modulo[][] = []; for (let i = 0; i < ms.length; i += 3) f.push(ms.slice(i, i + 3)); return f }

  const actualizar = async () => { setSincronizando(true); try { await sincronizar(c) } finally { setSincronizando(false); void leer() } }

  return (
    <ScrollView style={{ backgroundColor: t.fondo }} contentContainerStyle={s.raiz}>
      {GRUPOS.map((g) => (
        <View key={g.nombre} style={s.grupo}>
          <Text style={[LETRA.chica, s.tema, { color: t.tenue }]}>{g.nombre.toUpperCase()}</Text>
          {enFilas(g.modulos).map((fila, i) => (
            <View key={i} style={s.fila}>
              {fila.map((m) => (
                <Pressable key={m} onPress={() => irA(m)} style={({ pressed }) => [s.modulo, { backgroundColor: t.panel, borderColor: resaltar(m) ? t.acento : t.linea, transform: [{ scale: pressed ? 0.96 : 1 }] }]} accessibilityRole="button" accessibilityLabel={`${MODULOS[m].nombre}: ${estadoDe(m)}`}>
                  <Text style={LETRA.titulo}>{MODULOS[m].icono}</Text>
                  <Text style={[LETRA.chica, { color: t.texto, fontWeight: '700' }]} numberOfLines={1}>{MODULOS[m].nombre}</Text>
                  {resaltar(m) ? <Text style={[LETRA.chica, { color: t.acento }]} numberOfLines={1}>{estadoDe(m)}</Text> : null}
                </Pressable>
              ))}
              {fila.length < 3 ? [...Array(3 - fila.length)].map((_, k) => <View key={k} style={s.hueco} />) : null}
            </View>
          ))}
        </View>
      ))}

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
    </ScrollView>
  )
}

const s = StyleSheet.create({
  raiz: { padding: ESP(4), gap: ESP(3) },
  grupo: { gap: ESP(2) },
  tema: { letterSpacing: 1 },
  fila: { flexDirection: 'row', gap: ESP(2) },
  modulo: { flex: 1, minHeight: TOQUE * 2, borderWidth: 1, borderRadius: 16, padding: ESP(3), gap: ESP(1), alignItems: 'center', justifyContent: 'center' },
  hueco: { flex: 1 },
  seccion: { marginTop: ESP(4), letterSpacing: 1 },
  caja: { borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  renglon: { minHeight: TOQUE + ESP(2), flexDirection: 'row', alignItems: 'center', paddingHorizontal: ESP(4), gap: ESP(3) },
  separador: { height: 1 },
  temas: { flexDirection: 'row', flexWrap: 'wrap', gap: ESP(2), padding: ESP(4) },
  temaChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(3), paddingVertical: ESP(2) },
})
