/**
 * Conexiones (Mobile 2.14): cómo está cada una (Google con sus permisos, Gmail, Calendario, Telegram, WhatsApp) y este
 * teléfono (cuándo sincronizó, lo que espera salir). Reconectar se hace en la web de Deprocast: el botón la abre.
 */
import { useCallback, useEffect, useState } from 'react'
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { traerTablero, type Conexion, type Credenciales } from '../api'
import { cuantoEnCola, estadoSincro, fijarAjuste, leerAjuste } from '../almacen'
import { sincronizar } from '../sincronizar'
import { ESP, LETRA, TOQUE, useTema } from '../tema'

const hora = (ms: number) => new Date(ms).toTimeString().slice(0, 5)

export function Conexiones({ c }: { c: Credenciales }) {
  const t = useTema()
  const [xs, setXs] = useState<Conexion[] | null>(null)
  const [tel, setTel] = useState<{ en: number | null; error: string | null; espera: number } | null>(null)
  const [cargando, setCargando] = useState(false)
  const traer = useCallback(async () => {
    setCargando(true)
    try {
      await sincronizar(c).catch(() => null)
      const [sx, cola] = await Promise.all([estadoSincro(), cuantoEnCola()])
      setTel({ en: sx.sincronizadoEn, error: sx.error, espera: cola.textos + cola.voces })
      const r = await traerTablero(c)
      setXs(r.conexiones); void fijarAjuste('tablero_cache', JSON.stringify(r))
    } catch { /* sin red: lo guardado */ } finally { setCargando(false) }
  }, [c])
  useEffect(() => {
    void leerAjuste('tablero_cache').then((g) => { if (g) try { setXs(JSON.parse(g).conexiones) } catch { /* roto */ } })
    void traer()
  }, [traer])

  const fila = (ok: boolean, nombre: string, detalle: string | null) => (
    <View key={nombre} style={[s.fila, { borderColor: t.linea }]}>
      <Text style={[LETRA.titulo, { color: ok ? t.ok : t.mal }]}>{ok ? '●' : '○'}</Text>
      <View style={s.flex}>
        <Text style={[LETRA.cuerpo, { color: t.texto, fontWeight: '700' }]}>{nombre}</Text>
        {detalle ? <Text style={[LETRA.chica, { color: ok ? t.tenue : t.mal }]}>{detalle}</Text> : null}
      </View>
    </View>
  )

  return (
    <ScrollView style={{ backgroundColor: t.fondo }} contentContainerStyle={s.raiz} refreshControl={<RefreshControl refreshing={cargando} onRefresh={traer} tintColor={t.acento} colors={[t.acento]} />}>
      <View style={[s.caja, { backgroundColor: t.panel, borderColor: t.linea }]}>
        {tel ? fila(!tel.error, 'Este teléfono', tel.error ? 'Sin conexión con Deprocast' : `${tel.en ? `Al día · ${hora(tel.en)}` : 'Sin sincronizar'}${tel.espera ? ` · ${tel.espera} esperando salir` : ''}`) : null}
        {xs ? xs.map((x) => fila(x.ok, x.nombre, x.detalle)) : <Text style={[LETRA.cuerpo, s.vacio, { color: t.tenue }]}>Cargando…</Text>}
      </View>
      {xs?.some((x) => !x.ok) ? (
        <Pressable onPress={() => void Linking.openURL(c.servidor).catch(() => {})} style={[s.boton, { backgroundColor: t.acento }]} accessibilityRole="link">
          <Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]}>Reconectar en la web ›</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  )
}

const s = StyleSheet.create({
  raiz: { padding: ESP(4), gap: ESP(3) },
  flex: { flex: 1 },
  caja: { borderWidth: 1, borderRadius: 16, paddingHorizontal: ESP(4) },
  fila: { minHeight: TOQUE + ESP(4), flexDirection: 'row', alignItems: 'center', gap: ESP(3), borderBottomWidth: 1, paddingVertical: ESP(2) },
  vacio: { textAlign: 'center', padding: ESP(6) },
  boton: { minHeight: TOQUE + ESP(2), justifyContent: 'center', alignItems: 'center', borderRadius: 12 },
})
