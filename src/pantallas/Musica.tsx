/**
 * Música (Mobile 2.14): lo que suena, lo que escuchaste en 24 horas, tu semana (horas, artistas con su barra y temas) y
 * tu gusto de fondo (lo de siempre y lo que sube). Sale de las escuchas del teléfono, Spotify y YouTube.
 */
import { useCallback, useEffect, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { traerMusica, type Credenciales, type Musica as MusicaApi } from '../api'
import { fijarAjuste, leerAjuste } from '../almacen'
import { sonandoAhora } from '../logica/tablero'
import { ultimoSonando, type UltimoSonando } from '../sonando'
import { ESP, LETRA, useTema } from '../tema'

const CACHE = 'musica_cache'
const hora = (ms: number) => new Date(ms).toTimeString().slice(0, 5)

export function Musica({ c }: { c: Credenciales }) {
  const t = useTema()
  const [m, setM] = useState<MusicaApi | null>(null)
  const [suena, setSuena] = useState<UltimoSonando | null>(null)
  const [cargando, setCargando] = useState(false)
  const traer = useCallback(async () => {
    setCargando(true)
    setSuena(sonandoAhora(await ultimoSonando(), Date.now()))
    try { const x = await traerMusica(c); setM(x); void fijarAjuste(CACHE, JSON.stringify(x)) } catch { /* sin red: lo guardado */ } finally { setCargando(false) }
  }, [c])
  useEffect(() => { void leerAjuste(CACHE).then((g) => { if (g) try { setM(JSON.parse(g)) } catch { /* roto */ } }); void traer() }, [traer])

  const maxHoras = Math.max(0.1, ...(m?.semana.artistas.map((a) => a.horas) ?? [0]))
  return (
    <ScrollView style={{ backgroundColor: t.fondo }} contentContainerStyle={s.raiz} refreshControl={<RefreshControl refreshing={cargando} onRefresh={traer} tintColor={t.acento} colors={[t.acento]} />}>
      {suena ? (
        <View style={[s.tarjeta, s.fila, { backgroundColor: t.panel, borderColor: t.acento }]}>
          <Text style={LETRA.grande}>🎵</Text>
          <View style={s.flex}>
            <Text style={[LETRA.titulo, { color: t.texto, fontWeight: '700' }]} numberOfLines={2}>{suena.tema}</Text>
            <Text style={[LETRA.cuerpo, { color: t.tenue }]} numberOfLines={1}>{suena.artista}</Text>
          </View>
        </View>
      ) : null}

      {m ? (
        <>
          <Text style={[LETRA.chica, s.seccion, { color: t.tenue }]}>SEMANA · {m.semana.horas.toLocaleString('es-AR')} h · {m.semana.escuchas} temas</Text>
          <View style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea }]}>
            {m.semana.artistas.length ? m.semana.artistas.map((a) => (
              <View key={a.nombre} style={s.barraFila}>
                <View style={s.fila}>
                  <Text style={[LETRA.cuerpo, s.flex, { color: t.texto }]} numberOfLines={1}>{a.nombre}</Text>
                  <Text style={[LETRA.chica, { color: t.tenue }]}>{a.horas.toLocaleString('es-AR')} h</Text>
                </View>
                <View style={[s.barra, { backgroundColor: t.linea }]}><View style={[s.relleno, { backgroundColor: t.acento, width: `${Math.round((a.horas / maxHoras) * 100)}%` }]} /></View>
              </View>
            )) : <Text style={[LETRA.chica, { color: t.tenue }]}>Nada esta semana.</Text>}
          </View>
          {m.semana.temas.length ? (
            <View style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea }]}>
              {m.semana.temas.map((x, i) => (
                <View key={i} style={s.fila}>
                  <Text style={[LETRA.chica, s.num, { color: t.acento, fontWeight: '700' }]}>{x.veces}×</Text>
                  <Text style={[LETRA.chica, s.flex, { color: t.texto }]} numberOfLines={1}>{x.nombre} · <Text style={{ color: t.tenue }}>{x.artista}</Text></Text>
                </View>
              ))}
            </View>
          ) : null}

          {m.hoy.length ? (
            <>
              <Text style={[LETRA.chica, s.seccion, { color: t.tenue }]}>ÚLTIMAS 24 HORAS</Text>
              <View style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea }]}>
                {m.hoy.map((x, i) => (
                  <View key={i} style={s.fila}>
                    <Text style={[LETRA.chica, s.num, { color: t.tenue }]}>{hora(x.en)}</Text>
                    <Text style={[LETRA.chica, s.flex, { color: t.texto }]} numberOfLines={1}>{x.tema} · <Text style={{ color: t.tenue }}>{x.artista}</Text></Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}

          {m.gusto ? (
            <>
              <Text style={[LETRA.chica, s.seccion, { color: t.tenue }]}>TU GUSTO · DESDE {m.gusto.desde.slice(0, 4)} · {Math.round(m.gusto.horas).toLocaleString('es-AR')} h</Text>
              <View style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea }]}>
                {m.gusto.artistas.map((a, i) => (
                  <View key={a.nombre} style={s.fila}>
                    <Text style={[LETRA.chica, s.num, { color: t.tenue }]}>{i + 1}</Text>
                    <Text style={[LETRA.chica, s.flex, { color: t.texto }]} numberOfLines={1}>{a.nombre}</Text>
                    <Text style={[LETRA.chica, { color: t.tenue }]}>{Math.round(a.horas)} h</Text>
                  </View>
                ))}
                {m.gusto.suben.length ? <Text style={[LETRA.chica, { color: t.ok }]}>↑ {m.gusto.suben.map((x) => x.artista).join(', ')}</Text> : null}
              </View>
            </>
          ) : null}
        </>
      ) : <Text style={[LETRA.cuerpo, s.vacio, { color: t.tenue }]}>Cargando…</Text>}
    </ScrollView>
  )
}

const s = StyleSheet.create({
  raiz: { padding: ESP(4), gap: ESP(3), paddingBottom: ESP(10) },
  flex: { flex: 1 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: ESP(3) },
  tarjeta: { borderWidth: 1, borderRadius: 16, padding: ESP(4), gap: ESP(2) },
  seccion: { letterSpacing: 1, marginTop: ESP(2) },
  barraFila: { gap: ESP(1) },
  barra: { height: 4, borderRadius: 2, overflow: 'hidden' },
  relleno: { height: 4, borderRadius: 2 },
  num: { minWidth: ESP(8) },
  vacio: { textAlign: 'center', padding: ESP(8) },
})
