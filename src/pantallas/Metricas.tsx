/**
 * Métricas (Mobile 2.16): cuánto usás la app. Hoy (aperturas y minutos), la racha como dato (días seguidos, sin
 * premios), los últimos 14 días en barras y los módulos que más usás. Abajo, exportar a tu Drive: estas métricas,
 * Validar (lo cribado y lo que falta) o el Diario de hoy.
 */
import { useCallback, useEffect, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { traerMetricas, traerSitios, type Credenciales, type Metricas as MetricasApi, type SitiosDia } from '../api'
import { fijarAjuste, leerAjuste } from '../almacen'
import { exportarYAvisar } from '../exportar'
import { MODULOS, type Modulo } from '../modulos'
import { sincronizar } from '../sincronizar'
import { ESP, LETRA, TOQUE, useTema } from '../tema'

const CACHE = 'metricas_cache'
const CACHE_SITIOS = 'sitios_cache'

export function Metricas({ c }: { c: Credenciales }) {
  const t = useTema()
  const [m, setM] = useState<MetricasApi | null>(null)
  const [sitios, setSitios] = useState<SitiosDia | null>(null)
  const [cargando, setCargando] = useState(false)
  const [exportando, setExportando] = useState<string | null>(null)
  const traer = useCallback(async () => {
    setCargando(true)
    try { await sincronizar(c).catch(() => null); const [x, y] = await Promise.all([traerMetricas(c, 30), traerSitios(c).catch(() => null)]); setM(x); void fijarAjuste(CACHE, JSON.stringify(x)); if (y) { setSitios(y); void fijarAjuste(CACHE_SITIOS, JSON.stringify(y)) } } catch { /* sin red */ } finally { setCargando(false) }
  }, [c])
  useEffect(() => {
    void leerAjuste(CACHE).then((g) => { if (g) try { setM(JSON.parse(g)) } catch { /* roto */ } })
    void leerAjuste(CACHE_SITIOS).then((g) => { if (g) try { setSitios(JSON.parse(g)) } catch { /* roto */ } })
    void traer()
  }, [traer])

  const exportar = async (que: 'metricas' | 'validar' | 'diario') => { setExportando(que); await exportarYAvisar(c, que); setExportando(null) }
  const ultimos = m?.dias.slice(-14) ?? []
  const max = Math.max(1, ...ultimos.map((d) => d.minutos))
  const nombre = (x: string) => (MODULOS[x as Modulo] ? `${MODULOS[x as Modulo].icono} ${MODULOS[x as Modulo].nombre}` : x)

  return (
    <ScrollView style={{ backgroundColor: t.fondo }} contentContainerStyle={s.raiz} refreshControl={<RefreshControl refreshing={cargando} onRefresh={traer} tintColor={t.acento} colors={[t.acento]} />}>
      <View style={s.fila}>
        {[
          { n: m?.hoy.aperturas, que: 'aperturas hoy' },
          { n: m?.hoy.minutos, que: 'min hoy' },
          { n: m?.racha, que: `días seguidos${m ? ` · mejor ${m.mejorRacha}` : ''}` },
        ].map((x) => (
          <View key={x.que} style={[s.cuadro, { backgroundColor: t.panel, borderColor: t.linea }]}>
            <Text style={[LETRA.grande, { color: t.acento, fontWeight: '700' }]}>{x.n ?? '–'}</Text>
            <Text style={[LETRA.chica, { color: t.tenue }]}>{x.que}</Text>
          </View>
        ))}
      </View>

      {ultimos.length ? (
        <View style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea }]}>
          <Text style={[LETRA.chica, { color: t.tenue }]}>Minutos por día · promedio {m?.promedio.minutos ?? 0} min, {m?.promedio.aperturas ?? 0} aperturas</Text>
          <View style={s.barras}>
            {ultimos.map((d) => (
              <View key={d.fecha} style={s.columna}>
                <View style={[s.barra, { height: Math.max(2, Math.round((d.minutos / max) * 96)), backgroundColor: d === ultimos.at(-1) ? t.acento : t.linea }]} />
                <Text style={[LETRA.chica, { color: t.tenue }]}>{d.fecha.slice(8)}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {m?.modulos.length ? (
        <View style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea }]}>
          {m.modulos.slice(0, 8).map((x) => (
            <View key={x.modulo} style={s.renglon}>
              <Text style={[LETRA.cuerpo, s.flex, { color: t.texto }]} numberOfLines={1}>{nombre(x.modulo)}</Text>
              <Text style={[LETRA.chica, { color: t.tenue }]}>{x.minutos} min · {x.veces}×</Text>
            </View>
          ))}
        </View>
      ) : null}

      {sitios?.visitas ? (
        <View style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea }]}>
          <Text style={[LETRA.chica, { color: t.tenue }]}>🌐 Sitios hoy · {sitios.visitas} visitas, {sitios.minutos} min</Text>
          {sitios.dominios.slice(0, 8).map((d) => (
            <View key={d.dominio} style={s.renglon}>
              <Text style={[LETRA.cuerpo, s.flex, { color: t.texto }]} numberOfLines={1}>{d.dominio}</Text>
              <Text style={[LETRA.chica, { color: t.tenue }]}>{d.minutos} min · {d.veces}×</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Text style={[LETRA.chica, s.seccion, { color: t.tenue }]}>EXPORTAR A TU DRIVE</Text>
      {([['metricas', '📊 Estas métricas'], ['validar', '✅ Validar: lo cribado y lo que falta'], ['diario', '📔 El Diario de hoy']] as const).map(([que, texto]) => (
        <Pressable key={que} onPress={() => void exportar(que)} disabled={!!exportando} style={[s.boton, { borderColor: t.linea, backgroundColor: t.panel }]} accessibilityRole="button">
          <Text style={[LETRA.cuerpo, { color: t.texto }]}>{exportando === que ? 'Exportando…' : texto}</Text>
        </Pressable>
      ))}
    </ScrollView>
  )
}

const s = StyleSheet.create({
  raiz: { padding: ESP(4), gap: ESP(3), paddingBottom: ESP(10) },
  flex: { flex: 1 },
  fila: { flexDirection: 'row', gap: ESP(3) },
  cuadro: { flex: 1, minHeight: TOQUE * 2, borderWidth: 1, borderRadius: 16, padding: ESP(3), justifyContent: 'space-between' },
  tarjeta: { borderWidth: 1, borderRadius: 16, padding: ESP(4), gap: ESP(2) },
  barras: { flexDirection: 'row', alignItems: 'flex-end', gap: ESP(1), height: 120 },
  columna: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: ESP(1) },
  barra: { width: '100%', borderRadius: 3 },
  renglon: { flexDirection: 'row', alignItems: 'center', gap: ESP(2), minHeight: TOQUE - ESP(2) },
  seccion: { letterSpacing: 1, marginTop: ESP(3) },
  boton: { minHeight: TOQUE + ESP(2), justifyContent: 'center', borderWidth: 1, borderRadius: 12, paddingHorizontal: ESP(4) },
})
