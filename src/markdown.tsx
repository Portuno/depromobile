/**
 * El Markdown de una respuesta, dibujado (Mobile 2.12): la lógica está en logica/markdown.ts.
 * - Títulos, listas (con tareas ☐/☑), citas, código, tablas (columnas que envuelven, sin scroll de costado) y links que
 *   se tocan.
 * - Abajo, lo que se toca aparte: el borrador de Gmail y los documentos de Drive como ficha, y las fuentes de una
 *   investigación como chips con su sitio.
 */
import { memo, useMemo } from 'react'
import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native'
import { bloquesDe, extrasDe, type Bloque, type Ficha, type Tramo } from './logica/markdown'
import { AREA_EXTRA, ESP, LETRA, TOQUE, useTema } from './tema'

import { abrirLink } from './navegador'

/** Los links se abren en el navegador de adentro (Fragua #385); lo que ahí no anda, afuera. */
const abrir = (url: string) => abrirLink(url)

const FICHA: Record<Ficha['tipo'], { icono: string; nombre: string }> = {
  borrador: { icono: '✉️', nombre: 'Borrador en Gmail' },
  documento: { icono: '📝', nombre: 'Documento' },
  hoja: { icono: '📊', nombre: 'Planilla' },
  presentacion: { icono: '📽', nombre: 'Presentación' },
  drive: { icono: '📁', nombre: 'En tu Drive' },
}

export const Markdown = memo(function Markdown({ texto, color, mia = false }: { texto: string; color: string; mia?: boolean }) {
  const t = useTema()
  const bloques = useMemo(() => bloquesDe(texto), [texto])
  const { fichas, fuentes } = useMemo(() => extrasDe(bloques), [bloques])
  const acento = mia ? color : t.acento
  const suave = mia ? color : t.tenue
  const borde = mia ? color : t.linea

  const tramos = (ts: Tramo[], base: TextStyle) => ts.map((x, i) => {
    const st: TextStyle[] = [base]
    if (x.negrita) st.push({ fontWeight: '700' })
    if (x.cursiva) st.push({ fontStyle: 'italic' })
    if (x.tachado) st.push({ textDecorationLine: 'line-through' })
    if (x.codigo) st.push({ fontFamily: 'monospace', backgroundColor: mia ? 'rgba(0,0,0,0.15)' : t.fondo })
    if (x.link) st.push({ color: acento, textDecorationLine: 'underline' })
    return <Text key={i} style={st} onPress={x.link ? () => abrir(x.link!) : undefined}>{x.texto}</Text>
  })

  const bloque = (b: Bloque, i: number) => {
    const base: TextStyle = { ...LETRA.cuerpo, color }
    switch (b.tipo) {
      case 'titulo':
        return <Text key={i} style={[b.nivel <= 2 ? LETRA.titulo : LETRA.cuerpo, { color, fontWeight: '700' }]} selectable>{tramos(b.tramos, {})}</Text>
      case 'parrafo':
        return <Text key={i} style={base} selectable>{tramos(b.tramos, {})}</Text>
      case 'cita':
        return <View key={i} style={[s.cita, { borderColor: acento }]}><Text style={[base, { fontStyle: 'italic', opacity: 0.85 }]} selectable>{tramos(b.tramos, {})}</Text></View>
      case 'codigo':
        return <View key={i} style={[s.codigo, { backgroundColor: mia ? 'rgba(0,0,0,0.15)' : t.fondo, borderColor: borde }]}><Text style={[LETRA.chica, { color, fontFamily: 'monospace' }]} selectable>{b.texto}</Text></View>
      case 'linea':
        return <View key={i} style={[s.linea, { backgroundColor: borde }]} />
      case 'lista':
        return (
          <View key={i} style={s.lista}>
            {b.items.map((x, j) => (
              <View key={j} style={[s.item, { paddingLeft: ESP(4) * x.nivel }]}>
                <Text style={[base, s.marca, { color: x.hecho === null ? suave : acento }]}>{x.hecho === null ? x.marca : x.hecho ? '☑' : '☐'}</Text>
                <Text style={[base, s.flex, x.hecho ? { opacity: 0.6, textDecorationLine: 'line-through' } : null]} selectable>{tramos(x.tramos, {})}</Text>
              </View>
            ))}
          </View>
        )
      case 'tabla': {
        // Hasta 4 columnas, una grilla; con más, cada fila como ficha («Columna: valor»): nunca scroll de costado.
        if (b.cabeza.length <= 4) return (
          <View key={i} style={[s.tabla, { borderColor: borde }]}>
            {[b.cabeza, ...b.filas].map((fila, j) => (
              <View key={j} style={[s.fila, j > 0 && { borderTopWidth: 1, borderColor: borde }]}>
                {b.cabeza.map((_, k) => <Text key={k} style={[LETRA.chica, s.celda, { color }, j === 0 && { fontWeight: '700' }]} selectable>{tramos(fila[k] ?? [], {})}</Text>)}
              </View>
            ))}
          </View>
        )
        return (
          <View key={i} style={s.lista}>
            {b.filas.map((fila, j) => (
              <View key={j} style={[s.registro, { borderColor: borde }]}>
                {b.cabeza.map((c, k) => (
                  <Text key={k} style={[LETRA.chica, { color }]} selectable>
                    <Text style={{ fontWeight: '700' }}>{c.map((x) => x.texto).join('')}: </Text>
                    {tramos(fila[k] ?? [], {})}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        )
      }
    }
  }

  return (
    <View style={s.raiz}>
      {bloques.map(bloque)}
      {fichas.map((f, i) => (
        <Pressable key={`f${i}`} onPress={() => abrir(f.url)} style={[s.ficha, { borderColor: borde }]} accessibilityRole="link" accessibilityLabel={FICHA[f.tipo].nombre}>
          <Text style={LETRA.titulo}>{FICHA[f.tipo].icono}</Text>
          <Text style={[LETRA.cuerpo, s.flex, { color, fontWeight: '700' }]}>{FICHA[f.tipo].nombre}</Text>
          <Text style={[LETRA.cuerpo, { color: acento }]}>Abrir ›</Text>
        </Pressable>
      ))}
      {fuentes.length ? (
        <View style={s.fuentes}>
          {fuentes.map((f, i) => (
            <Pressable key={i} onPress={() => abrir(f.url)} style={[s.fuente, { borderColor: borde }]} hitSlop={AREA_EXTRA} accessibilityRole="link" accessibilityLabel={`Fuente ${i + 1}: ${f.sitio}`}>
              <Text style={[LETRA.chica, { color: acento, fontWeight: '700' }]} numberOfLines={1}>{i + 1} · {f.sitio}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  )
})

const s = StyleSheet.create({
  raiz: { gap: ESP(2) },
  flex: { flex: 1 },
  cita: { borderLeftWidth: 3, paddingLeft: ESP(3) },
  codigo: { borderWidth: 1, borderRadius: 8, padding: ESP(2) },
  linea: { height: 1, opacity: 0.5 },
  lista: { gap: ESP(1) },
  item: { flexDirection: 'row', gap: ESP(2) },
  marca: { minWidth: ESP(4), textAlign: 'right' },
  tabla: { borderWidth: 1, borderRadius: 8, overflow: 'hidden' },
  fila: { flexDirection: 'row' },
  celda: { flex: 1, padding: ESP(2) },
  registro: { borderWidth: 1, borderRadius: 8, padding: ESP(2), gap: ESP(1) },
  ficha: { minHeight: TOQUE, flexDirection: 'row', alignItems: 'center', gap: ESP(3), borderWidth: 1, borderRadius: 12, padding: ESP(3) },
  fuentes: { flexDirection: 'row', flexWrap: 'wrap', gap: ESP(2) },
  fuente: { maxWidth: '100%', borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(3), paddingVertical: ESP(1) },
})
