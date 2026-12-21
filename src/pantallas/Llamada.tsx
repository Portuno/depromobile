/**
 * La llamada en vivo (Fragua #457): pantalla entera mientras dura, sin botón entre turnos. Dice en una palabra en qué
 * está (Escuchando, Pensando, Hablando), lo último que dijiste y lo que contestó. «Callar» corta al agente (también se
 * corta solo si le hablás encima), «Cortar» termina. Atrás la achica a una tira arriba de la barra; la llamada sigue.
 * Abajo del estado, cinco barritas con el nivel del micrófono (Fragua #476): se ve que te está tomando.
 */
import { useEffect, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useEscuchaGlobal } from '../escuchaGlobal'
import { duracion } from '../logica/llamada'
import { ESP, LETRA, TOQUE, useTema } from '../tema'

const ESTADO = { conectando: 'Conectando', escuchando: 'Escuchando', pensando: 'Pensando', hablando: 'Hablando', reconectando: 'Reconectando' } as const

export function Llamada() {
  const t = useTema()
  const e = useEscuchaGlobal()
  const [chica, setChica] = useState(false)
  const [ahora, setAhora] = useState(Date.now())
  const l = e.llamada
  useEffect(() => { if (!l) { setChica(false); return } const x = setInterval(() => setAhora(Date.now()), 1000); return () => clearInterval(x) }, [l?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!l) return null
  const tiempo = duracion(l.desde, ahora)
  if (chica) {
    return (
      <Pressable onPress={() => setChica(false)} style={[s.tira, { backgroundColor: t.acento }]} accessibilityRole="button" accessibilityLabel="Volver a la llamada">
        <Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]}>☎ {ESTADO[l.estado]} · {tiempo}</Text>
      </Pressable>
    )
  }
  return (
    <Modal visible animationType="fade" onRequestClose={() => setChica(true)}>
      <View style={[s.raiz, { backgroundColor: t.fondo }]}>
        <View style={s.arriba}>
          <Text style={[LETRA.chica, { color: t.tenue, letterSpacing: 1 }]}>LLAMADA</Text>
          <Text style={[LETRA.grande, { color: t.texto, fontWeight: '700' }]}>Mastropiero</Text>
          <Text style={[LETRA.titulo, { color: l.estado === 'hablando' ? t.acento : t.tenue }]}>{ESTADO[l.estado]} · {tiempo}</Text>
          {l.vivo && l.estado !== 'conectando' ? (
            <View style={s.mic} accessibilityLabel={`Micrófono: nivel ${l.nivel ?? 0} de 5`}>
              {[1, 2, 3, 4, 5].map((i) => <View key={i} style={[s.barra, { height: 6 + i * 4, backgroundColor: (l.nivel ?? 0) >= i ? t.acento : t.linea }]} />)}
            </View>
          ) : null}
        </View>
        <View style={s.medio}>
          {l.dijo ? <Text style={[LETRA.cuerpo, { color: t.tenue }]} numberOfLines={3}>Vos: {l.dijo}</Text> : null}
          {l.contesto ? <Text style={[LETRA.titulo, { color: t.texto }]} numberOfLines={6}>{l.contesto}</Text> : null}
          {e.tomado ? <Text style={[LETRA.chica, { color: t.mal }]}>Sin sonido: otra llamada tomó el micrófono.</Text> : null}
        </View>
        <View style={s.abajo}>
          <Pressable onPress={() => e.callarAgente()} disabled={l.estado !== 'hablando'} style={[s.boton, { borderColor: t.linea, opacity: l.estado === 'hablando' ? 1 : 0.4 }]} accessibilityRole="button" accessibilityLabel="Callar al agente">
            <Text style={[LETRA.titulo, { color: t.texto }]}>Callar</Text>
          </Pressable>
          <Pressable onPress={() => void e.cortarLlamada()} style={[s.boton, { backgroundColor: t.mal, borderColor: t.mal }]} accessibilityRole="button" accessibilityLabel="Cortar la llamada">
            <Text style={[LETRA.titulo, { color: t.sobreAcento, fontWeight: '700' }]}>Cortar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  raiz: { flex: 1, padding: ESP(6), justifyContent: 'space-between' },
  arriba: { alignItems: 'center', gap: ESP(2), paddingTop: ESP(10) },
  medio: { gap: ESP(4) },
  abajo: { flexDirection: 'row', gap: ESP(4), paddingBottom: ESP(6) },
  boton: { flex: 1, minHeight: TOQUE + ESP(4), borderWidth: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  tira: { minHeight: TOQUE, alignItems: 'center', justifyContent: 'center' },
  mic: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 28 },
  barra: { width: 6, borderRadius: 3 },
})
