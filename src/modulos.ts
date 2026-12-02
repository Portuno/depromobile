/**
 * Los módulos de la app (Mobile 2.0): un solo lugar con su nombre, su ícono y para qué sirve. La barra de abajo muestra
 * cinco; el Menú, todos, agrupados por tema (Mobile 2.13).
 */
export type Modulo = 'inicio' | 'hoy' | 'mapa' | 'escucha' | 'menu' | 'validar' | 'actividad' | 'audios' | 'captura' | 'animo' | 'sueno' | 'diario' | 'run' | 'compras' | 'estado' | 'plata' | 'semana' | 'buscar' | 'gente' | 'respirar' | 'gasto' | 'calendario' | 'correo' | 'musica' | 'conexiones' | 'metricas'

export const MODULOS: Record<Modulo, { nombre: string; icono: string; para: string }> = {
  inicio: { nombre: 'Inicio', icono: '◎', para: 'Lo de ahora y lo pendiente' },
  hoy: { nombre: 'Hoy', icono: '💬', para: 'Charlar con Mastropiero' },
  mapa: { nombre: 'Mapa', icono: '🗺', para: 'Por dónde anduviste' },
  escucha: { nombre: 'Escucha', icono: '🎙', para: 'Tu voz y tus charlas' },
  menu: { nombre: 'Menú', icono: '☰', para: 'Todo' },
  validar: { nombre: 'Validar', icono: '✅', para: 'Lo que espera tu ok' },
  actividad: { nombre: 'Actividad', icono: '🚶', para: 'Pasos y uso del teléfono' },
  audios: { nombre: 'Audios', icono: '🎧', para: 'Lo grabado, en el teléfono' },
  captura: { nombre: 'Permisos', icono: '⚙', para: 'Qué capta y qué no' },
  animo: { nombre: 'Ánimo', icono: '🙂', para: 'Cómo venís, de 1 a 5' },
  sueno: { nombre: 'Sueño', icono: '🌙', para: 'Lo que soñaste' },
  diario: { nombre: 'Diario', icono: '📔', para: 'Tu día en una línea' },
  run: { nombre: 'Run', icono: '⏱', para: 'La banda de ahora' },
  compras: { nombre: 'Compras', icono: '🛒', para: 'La lista, para el súper' },
  estado: { nombre: 'Estado', icono: '🩺', para: 'Qué está captando' },
  plata: { nombre: 'Plata', icono: '💶', para: 'Anotar y firmar gastos' },
  semana: { nombre: 'Semana', icono: '📊', para: 'Tus 7 días en números' },
  buscar: { nombre: 'Buscar', icono: '🔍', para: 'Todo Deprocast' },
  gente: { nombre: 'Gente', icono: '👥', para: 'A quién le toca' },
  respirar: { nombre: 'Respirar', icono: '🫁', para: 'Ejercicios guiados' },
  gasto: { nombre: 'Gasto', icono: '⛽', para: 'Lo que gasta la IA, y frenarlo' },
  calendario: { nombre: 'Calendario', icono: '📅', para: 'Tu agenda' },
  correo: { nombre: 'Correo', icono: '✉️', para: 'Lo importante primero' },
  musica: { nombre: 'Música', icono: '🎵', para: 'Lo que escuchás' },
  conexiones: { nombre: 'Conexiones', icono: '🔌', para: 'Qué anda y qué no' },
  metricas: { nombre: 'Métricas', icono: '📈', para: 'Cuánto usás la app' },
}

/** Los fijos de abajo (se pasa de uno a otro deslizando). Al abrir, Inicio. */
export const BARRA: Modulo[] = ['inicio', 'hoy', 'mapa', 'escucha', 'menu']
/** El vecino en la barra hacia un lado (deslizar): -1 izquierda, 1 derecha. Fuera de la barra o en el borde, null. */
export function vecinoEnBarra(actual: Modulo, lado: -1 | 1): Modulo | null {
  const i = BARRA.indexOf(actual)
  return i < 0 ? null : BARRA[i + lado] ?? null
}
/** El Menú, por tema (Mobile 2.13). */
export const GRUPOS: { nombre: string; modulos: Modulo[] }[] = [
  { nombre: 'Mente', modulos: ['hoy', 'calendario', 'run', 'diario', 'validar', 'buscar', 'semana', 'musica'] },
  { nombre: 'Cuerpo', modulos: ['actividad', 'sueno', 'animo', 'respirar'] },
  { nombre: 'Plata', modulos: ['plata', 'compras', 'gasto'] },
  { nombre: 'Gente', modulos: ['gente', 'correo'] },
  { nombre: 'Lugar', modulos: ['mapa'] },
  { nombre: 'Teléfono', modulos: ['escucha', 'audios', 'estado', 'conexiones', 'metricas', 'captura'] },
]
/** Los del Menú, en orden (todos los de los grupos). */
export const EN_MENU: Modulo[] = GRUPOS.flatMap((g) => g.modulos)
