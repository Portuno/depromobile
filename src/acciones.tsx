/**
 * Las acciones rápidas (Mobile 2.18), las mismas desde Inicio, Hoy y el Menú: una hoja chica que se hace sin entrar al
 * módulo. Un gasto («12,50 café»), compras («pan, leche y huevos»), una comida o una nota (van al chat de Hoy y
 * Mastropiero las anota) y la banda de ahora (hecha, a medias o no). El informe no tiene hoja: se pide y listo.
 */
import { useEffect, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import type { Credenciales, RunTelefono } from './api'
import { encolar, encolarEvento } from './almacen'
import { gastoDe, itemsDeCompra, mensajeRapido } from './logica/tablero'
import { faltan } from './logica/run'
import type { Rapida } from './modulos'
import { marcarBanda, runGuardada } from './run'
import { sincronizar } from './sincronizar'
import { ESP, LETRA, TOQUE, useTema } from './tema'

const TITULO: Record<Rapida, string> = { gasto: '💶 Gasto', compras: '🛒 Compras', comida: '🍽 Comida', nota: '📝 Nota', banda: '⏱ Banda de ahora' }
const EJEMPLO: Record<Rapida, string> = { gasto: '12,50 café', compras: 'pan, leche y huevos', comida: 'milanesa con puré', nota: 'lo que no querés olvidar', banda: '' }

/** Le pide a Mastropiero el informe del día (va al chat de Hoy). */
export async function pedirInforme(c: Credenciales) {
  await encolar(mensajeRapido('informe')!)
  void sincronizar(c)
}

export function AccionRapida({ c, tipo, cerrar }: { c: Credenciales; tipo: Rapida | null; cerrar: (mensaje: string | null) => void }) {
  const t = useTema()
  const [texto, setTexto] = useState('')
  const [run, setRun] = useState<RunTelefono | null>(null)
  useEffect(() => { if (tipo) { setTexto(''); if (tipo === 'banda') void runGuardada().then(setRun) } }, [tipo])
  const gasto = tipo === 'gasto' ? gastoDe(texto) : null
  const items = tipo === 'compras' ? itemsDeCompra(texto) : []
  const banda = run?.run ? run.bandas.find((b) => b.id === run.ahora) ?? null : null
  const valido = tipo === 'gasto' ? !!gasto : tipo === 'compras' ? items.length > 0 : tipo === 'banda' ? false : !!texto.trim()

  const guardar = async () => {
    if (!valido || !tipo) return
    if (tipo === 'gasto' && gasto) await encolarEvento('plata', { monto: -gasto.monto, descripcion: gasto.descripcion || 'Gasto', categoria: null })
    else if (tipo === 'compras') await encolarEvento('compras', { items: items.map((item) => ({ item })) })
    else if (tipo === 'comida' || tipo === 'nota') await encolar(mensajeRapido(tipo, texto)!)
    void sincronizar(c)
    cerrar(tipo === 'gasto' && gasto ? `Anotado: −${gasto.monto.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
      : tipo === 'compras' ? `A compras: ${items.join(', ')}` : tipo === 'comida' ? 'Comida a Hoy' : 'Nota a Hoy')
  }
  const marcar = async (estado: 'hecha' | 'parcial' | 'no') => {
    if (!banda) return
    await marcarBanda(c, banda.id, estado)
    cerrar(estado === 'hecha' ? `Hecha: ${banda.titulo}` : estado === 'parcial' ? `A medias: ${banda.titulo}` : `No: ${banda.titulo}`)
  }

  return (
    <Modal visible={!!tipo} transparent animationType="slide" onRequestClose={() => cerrar(null)}>
      <Pressable style={s.velo} onPress={() => cerrar(null)} accessibilityLabel="Cerrar" />
      <View style={[s.hoja, { backgroundColor: t.panel, borderColor: t.linea }]}>
        <Text style={[LETRA.titulo, { color: t.texto, fontWeight: '700' }]}>{tipo ? TITULO[tipo] : ''}</Text>
        {tipo === 'banda' ? (
          banda && run?.run ? (
            <>
              <Text style={[LETRA.cuerpo, { color: t.texto, fontWeight: '700' }]}>{banda.titulo}</Text>
              <Text style={[LETRA.chica, { color: t.tenue }]}>{banda.inicio}–{banda.fin} · faltan {faltan(run.run.fecha, banda.fin, Date.now())}</Text>
              <View style={s.fila}>
                {([['hecha', 'Hecha'], ['parcial', 'A medias'], ['no', 'No']] as const).map(([e, nombre]) => (
                  <Pressable key={e} onPress={() => void marcar(e)} style={[s.marca, { borderColor: t.linea, backgroundColor: banda.estado === e ? t.acento : 'transparent' }]} accessibilityRole="button">
                    <Text style={[LETRA.cuerpo, { color: banda.estado === e ? t.sobreAcento : t.texto, fontWeight: '700' }]}>{nombre}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : <Text style={[LETRA.cuerpo, { color: t.tenue }]}>Sin banda ahora.</Text>
        ) : (
          <>
            <TextInput value={texto} onChangeText={setTexto} autoFocus onSubmitEditing={guardar} returnKeyType="done" multiline={tipo === 'nota'} placeholder={tipo ? EJEMPLO[tipo] : ''} placeholderTextColor={t.tenue} keyboardAppearance="dark" style={[s.campo, { color: t.texto, borderColor: t.linea }]} />
            <Pressable onPress={guardar} disabled={!valido} style={[s.guardar, { backgroundColor: valido ? t.acento : t.linea }]} accessibilityRole="button">
              <Text style={[LETRA.cuerpo, { color: valido ? t.sobreAcento : t.tenue, fontWeight: '700' }]}>Guardar</Text>
            </Pressable>
          </>
        )}
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  velo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  hoja: { borderTopLeftRadius: 16, borderTopRightRadius: 16, borderWidth: 1, padding: ESP(5), gap: ESP(3), paddingBottom: ESP(9) },
  campo: { ...LETRA.cuerpo, minHeight: TOQUE, maxHeight: 160, borderWidth: 1, borderRadius: 12, paddingHorizontal: ESP(3) },
  guardar: { minHeight: TOQUE + ESP(2), justifyContent: 'center', alignItems: 'center', borderRadius: 12 },
  fila: { flexDirection: 'row', gap: ESP(2) },
  marca: { flex: 1, minHeight: TOQUE, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
})
