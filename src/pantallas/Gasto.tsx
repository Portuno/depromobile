/**
 * Gasto (Mobile 2.9): lo que gasta la IA y el control para frenarlo. Arriba, el saldo del mes y si alcanza; «Pausar
 * todo» (menos el chat) por una hora, hasta mañana o sin fecha; cada categoría con su modo (pausa, normal, potente);
 * las últimas 24 horas; y el registro de cada llamada. Abajo, el saldo del mes y la autopausa.
 * Se refresca sola cada 30 s mientras está abierta. Pausar va directo al servidor: sin red, avisa y no hace nada.
 */
import { useCallback, useEffect, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { ajustesGasto, fijarModoGasto, traerGasto, type CategoriaGasto, type Credenciales, type Gasto as GastoApi, type ModoGasto } from '../api'
import { fijarAjuste, leerAjuste } from '../almacen'
import { creditos, hastaManana, hastaTexto, lineaSaldo, tokens } from '../logica/gasto'
import { AREA_EXTRA, ESP, LETRA, TOQUE, useTema } from '../tema'

const CACHE = 'gasto_cache'
const MODOS: [ModoGasto, string][] = [['pausa', '⏸'], ['normal', 'Normal'], ['potente', '⚡']]
const hm = (ms: number) => new Date(ms).toTimeString().slice(0, 5)

export function Gasto({ c, avisar }: { c: Credenciales; avisar: (t: string) => void }) {
  const t = useTema()
  const [g, setG] = useState<GastoApi | null>(null)
  const [filtro, setFiltro] = useState<CategoriaGasto | null>(null)
  const [pausando, setPausando] = useState(false)
  const [limite, setLimite] = useState('')
  const [tirando, setTirando] = useState(false)

  const traer = useCallback(async () => {
    try {
      const x = await traerGasto(c, filtro)
      setG(x)
      if (!filtro) void fijarAjuste(CACHE, JSON.stringify(x))
    } catch { /* sin red: lo guardado */ }
  }, [c, filtro])
  useEffect(() => {
    void leerAjuste(CACHE).then((x) => { if (x) try { setG((ya) => ya ?? JSON.parse(x)) } catch { /* roto */ } })
    void traer()
    const r = setInterval(() => void traer(), 30_000)
    return () => clearInterval(r)
  }, [traer])
  useEffect(() => { if (g?.saldo.limite != null && !limite) setLimite(String(g.saldo.limite)) }, [g?.saldo.limite]) // eslint-disable-line react-hooks/exhaustive-deps

  const modo = async (categoria: CategoriaGasto | 'todo', m: ModoGasto, hasta?: number | null) => {
    try {
      const r = await fijarModoGasto(c, categoria, m, hasta)
      setG((x) => (x ? { ...x, categorias: r.categorias } : x))
      avisar(m === 'pausa' ? 'En pausa' : m === 'potente' ? 'Potente' : 'Reanudado')
      setPausando(false)
      void traer()
    } catch (e) { avisar(`No pude: ${e instanceof Error ? e.message : String(e)}`) }
  }
  const ajustes = async (b: { limite?: number | null; autopausa?: number | null }) => {
    try { await ajustesGasto(c, b); avisar('Guardado'); void traer() } catch (e) { avisar(`No pude: ${e instanceof Error ? e.message : String(e)}`) }
  }

  if (!g) return <View style={[s.centro, { backgroundColor: t.fondo }]}><Text style={[LETRA.cuerpo, { color: t.tenue }]}>Cargando…</Text></View>

  const sal = g.saldo
  const linea = lineaSaldo(sal)
  const tono = { ok: t.ok, mal: t.mal, tenue: t.tenue }[linea.tono]
  const pausadas = g.categorias.filter((x) => x.id !== 'chat' && x.modo === 'pausa')
  const todoEnPausa = pausadas.length === g.categorias.length - 1
  const maxHora = Math.max(0.01, ...g.horas.map((h) => h.creditos))
  const nombre = (id: string) => g.categorias.find((x) => x.id === id)?.nombre ?? id

  return (
    <ScrollView style={{ backgroundColor: t.fondo }} contentContainerStyle={s.raiz} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={tirando} onRefresh={async () => { setTirando(true); await traer(); setTirando(false) }} tintColor={t.acento} />}>
      {/* El saldo del mes */}
      <View style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea }]}>
        <Text style={[LETRA.grande, { color: t.texto, fontWeight: '700' }]} numberOfLines={1}>{creditos(sal.gastado)}{sal.limite != null ? <Text style={{ color: t.tenue }}> / {creditos(sal.limite)}</Text> : null}</Text>
        <Text style={[LETRA.chica, { color: t.tenue }]}>créditos este mes · hoy {creditos(g.hoy.creditos)}{g.hoy.cachePct != null ? ` · caché ${g.hoy.cachePct} %` : ''}</Text>
        {sal.limite != null ? (
          <View style={[s.pista, { backgroundColor: t.linea }]}><View style={[s.relleno, { width: `${Math.min(100, sal.pct ?? 0)}%`, backgroundColor: linea.tono === 'mal' ? t.mal : t.acento }]} /></View>
        ) : null}
        <Text style={[LETRA.cuerpo, { color: tono, fontWeight: '600' }]}>{linea.texto}{sal.ritmoDia > 0 ? <Text style={[LETRA.chica, { color: t.tenue, fontWeight: '400' }]}>  · {creditos(sal.ritmoDia)} por día</Text> : null}</Text>
      </View>

      {/* Pausar todo (menos el chat) */}
      {todoEnPausa || pausadas.length ? (
        <Pressable onPress={() => void modo('todo', 'normal')} style={[s.grande, { backgroundColor: t.ok }]} accessibilityRole="button">
          <Text style={[LETRA.cuerpo, { color: t.sobreAcento, fontWeight: '700' }]}>▶ Reanudar {todoEnPausa ? 'todo' : `(${pausadas.length} en pausa)`}</Text>
        </Pressable>
      ) : pausando ? (
        <View style={s.fila}>
          {([['1 hora', Date.now() + 3_600_000], ['Hasta mañana', hastaManana()], ['Sin fecha', null]] as const).map(([k, hasta]) => (
            <Pressable key={k} onPress={() => void modo('todo', 'pausa', hasta)} style={[s.opcion, { borderColor: t.mal }]} accessibilityRole="button">
              <Text style={[LETRA.cuerpo, { color: t.mal, fontWeight: '600' }]} numberOfLines={1}>{k}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Pressable onPress={() => setPausando(true)} style={[s.grande, { borderColor: t.mal, borderWidth: 1 }]} accessibilityRole="button" accessibilityHint="Todo menos el chat">
          <Text style={[LETRA.cuerpo, { color: t.mal, fontWeight: '700' }]}>⏸ Pausar todo menos el chat</Text>
        </Pressable>
      )}

      {/* Cada categoría con su modo */}
      <View style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea, gap: ESP(3) }]}>
        {g.categorias.map((x) => (
          <View key={x.id} style={s.categoria}>
            <View style={s.flex}>
              <Text style={[LETRA.cuerpo, { color: t.texto, fontWeight: '600' }]} numberOfLines={1}>{x.nombre}</Text>
              <Text style={[LETRA.chica, { color: x.modo === 'pausa' ? t.mal : t.tenue }]} numberOfLines={1}>
                {x.modo === 'pausa' ? `En pausa${x.auto ? ' (auto)' : ''}${hastaTexto(x.hasta) ? ` ${hastaTexto(x.hasta)}` : ''}` : `hoy ${creditos(x.creditosHoy)} · mes ${creditos(x.creditosMes)}`}
              </Text>
            </View>
            <View style={[s.segmento, { borderColor: t.linea }]}>
              {MODOS.map(([m, k]) => (
                <Pressable key={m} onPress={() => void modo(x.id, m)} hitSlop={AREA_EXTRA} style={[s.seg, x.modo === m && { backgroundColor: m === 'pausa' ? t.mal : m === 'potente' ? t.acento : t.linea }]}
                  accessibilityRole="button" accessibilityState={{ selected: x.modo === m }} accessibilityLabel={`${x.nombre}: ${m}`}>
                  <Text style={[LETRA.chica, { color: x.modo === m && m !== 'normal' ? t.sobreAcento : t.texto, fontWeight: '600' }]}>{k}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </View>

      {/* Las últimas 24 horas */}
      <View style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea }]}>
        <Text style={[LETRA.chica, { color: t.tenue }]}>Últimas 24 h · la más alta, {creditos(maxHora)}</Text>
        <View style={s.barras}>
          {g.horas.map((h, i) => (
            <View key={i} style={s.barraCol}>
              <View style={[s.barra, { height: `${Math.max(2, (h.creditos / maxHora) * 100)}%`, backgroundColor: h.creditos ? t.acento : t.linea }]} />
            </View>
          ))}
        </View>
        <View style={s.entre}><Text style={[LETRA.chica, { color: t.tenue }]}>{g.horas[0]?.hora}h</Text><Text style={[LETRA.chica, { color: t.tenue }]}>ahora</Text></View>
      </View>

      {/* Lo que más gasta este mes */}
      {g.usos.length ? (
        <View style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea }]}>
          {g.usos.slice(0, 6).map((u) => (
            <View key={u.uso} style={s.entre}>
              <Text style={[LETRA.cuerpo, { color: t.texto }]} numberOfLines={1}>{u.uso} <Text style={[LETRA.chica, { color: t.tenue }]}>{nombre(u.categoria)}</Text></Text>
              <Text style={[LETRA.cuerpo, { color: t.texto, fontWeight: '600' }]}>{creditos(u.creditos)}</Text>
            </View>
          ))}
          {g.otros.length ? <Text style={[LETRA.chica, { color: t.tenue }]} numberOfLines={2}>{g.otros.map((o) => `${o.proveedor} ${o.usos}`).join(' · ')}</Text> : null}
        </View>
      ) : null}

      {/* El registro */}
      <View style={s.fila}>
        {([null, ...g.categorias.map((x) => x.id)] as (CategoriaGasto | null)[]).map((f) => (
          <Pressable key={f ?? 'todo'} onPress={() => setFiltro(f)} style={[s.chip, { borderColor: filtro === f ? t.acento : t.linea, backgroundColor: filtro === f ? t.panel : 'transparent' }]} accessibilityRole="button" accessibilityState={{ selected: filtro === f }}>
            <Text style={[LETRA.chica, { color: filtro === f ? t.texto : t.tenue }]}>{f ? nombre(f) : 'Todo'}</Text>
          </Pressable>
        ))}
      </View>
      <View style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea, gap: ESP(2) }]}>
        {g.ultimas.length ? g.ultimas.map((l, i) => (
          <View key={`${l.en}-${i}`} style={s.llamada}>
            <View style={s.entre}>
              <Text style={[LETRA.cuerpo, { color: l.ok ? t.texto : t.mal }]} numberOfLines={1}>{hm(l.en)} · {l.uso}</Text>
              <Text style={[LETRA.cuerpo, { color: t.texto, fontWeight: '600' }]}>{l.creditos != null ? creditos(l.creditos) : '—'}</Text>
            </View>
            <Text style={[LETRA.chica, { color: t.tenue }]} numberOfLines={1}>
              {l.modelo}{l.entrada != null ? ` · ${tokens(l.entrada)}` : ''}{l.cache != null && l.entrada ? ` (${Math.round((l.cache / l.entrada) * 100)} % caché)` : ''}{l.salida != null ? ` → ${tokens(l.salida)}` : ''}{l.ms ? ` · ${(l.ms / 1000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} s` : ''}
            </Text>
          </View>
        )) : <Text style={[LETRA.cuerpo, { color: t.tenue }]}>Nada todavía.</Text>}
      </View>

      {/* El saldo del mes y la autopausa */}
      <View style={[s.tarjeta, { backgroundColor: t.panel, borderColor: t.linea, gap: ESP(3) }]}>
        <View style={s.categoria}>
          <Text style={[LETRA.cuerpo, { color: t.texto }, s.flex]}>Saldo del mes</Text>
          <TextInput value={limite} onChangeText={setLimite} keyboardType="number-pad" placeholder="7000" placeholderTextColor={t.tenue}
            style={[LETRA.cuerpo, s.entrada, { color: t.texto, borderColor: t.linea }]} accessibilityLabel="Saldo del mes en créditos" />
          <Pressable onPress={() => void ajustes({ limite: limite.trim() ? Number(limite) : null })} style={[s.boton, { backgroundColor: t.acento }]} accessibilityRole="button">
            <Text style={[LETRA.chica, { color: t.sobreAcento, fontWeight: '700' }]}>Guardar</Text>
          </Pressable>
        </View>
        <View style={s.categoria}>
          <Text style={[LETRA.cuerpo, { color: t.texto }, s.flex]}>Autopausa</Text>
          <View style={[s.segmento, { borderColor: t.linea }]}>
            {([null, 80, 90, 95] as const).map((p) => (
              <Pressable key={p ?? 'no'} onPress={() => void ajustes({ autopausa: p })} hitSlop={AREA_EXTRA} style={[s.seg, g.autopausa === p && { backgroundColor: t.acento }]} accessibilityRole="button" accessibilityState={{ selected: g.autopausa === p }}>
                <Text style={[LETRA.chica, { color: g.autopausa === p ? t.sobreAcento : t.texto, fontWeight: '600' }]}>{p ? `${p}%` : 'No'}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </ScrollView>
  )
}

const s = StyleSheet.create({
  raiz: { padding: ESP(4), gap: ESP(4), paddingBottom: ESP(12) },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tarjeta: { borderWidth: 1, borderRadius: 16, padding: ESP(4), gap: ESP(2) },
  pista: { height: ESP(2), borderRadius: 4, overflow: 'hidden' },
  relleno: { height: ESP(2), borderRadius: 4 },
  grande: { minHeight: TOQUE, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: ESP(4) },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: ESP(2) },
  opcion: { flex: 1, minHeight: TOQUE, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: ESP(2) },
  categoria: { flexDirection: 'row', alignItems: 'center', gap: ESP(3) },
  flex: { flex: 1 },
  segmento: { flexDirection: 'row', borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  seg: { minHeight: TOQUE, minWidth: TOQUE, alignItems: 'center', justifyContent: 'center', paddingHorizontal: ESP(3) },
  barras: { flexDirection: 'row', alignItems: 'flex-end', height: ESP(16), gap: ESP(1) },
  barraCol: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  barra: { borderRadius: 2 },
  entre: { flexDirection: 'row', justifyContent: 'space-between', gap: ESP(2) },
  chip: { minHeight: TOQUE, borderWidth: 1, borderRadius: 999, paddingHorizontal: ESP(3), justifyContent: 'center' },
  llamada: { gap: ESP(1) },
  entrada: { minHeight: TOQUE, minWidth: 96, borderWidth: 1, borderRadius: 10, paddingHorizontal: ESP(3), textAlign: 'right' },
  boton: { minHeight: TOQUE, borderRadius: 10, paddingHorizontal: ESP(3), justifyContent: 'center' },
})
