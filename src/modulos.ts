/**
 * Los módulos de la app (Mobile 2.0): un solo lugar con su nombre, su ícono y para qué sirve. La barra de abajo muestra
 * cinco; el Menú, todos, agrupados por tema (Mobile 2.13).
 */
export type Modulo = 'inicio' | 'hoy' | 'mapa' | 'escucha' | 'menu' | 'validar' | 'actividad' | 'audios' | 'captura' | 'animo' | 'sueno' | 'diario' | 'run' | 'compras' | 'estado' | 'plata' | 'semana' | 'buscar' | 'gente' | 'respirar' | 'gasto' | 'calendario' | 'correo' | 'musica' | 'conexiones' | 'metricas' | 'voces' | 'academia'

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
  voces: { nombre: 'Voces', icono: '🗣', para: 'Tu voz y la de cada agente' },
  academia: { nombre: 'Academia', icono: '🎓', para: 'Practicar: 12 preguntas por nivel' },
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
  { nombre: 'Mente', modulos: ['hoy', 'academia', 'calendario', 'run', 'diario', 'validar', 'buscar', 'semana', 'musica'] },
  { nombre: 'Cuerpo', modulos: ['actividad', 'sueno', 'animo', 'respirar'] },
  { nombre: 'Plata', modulos: ['plata', 'compras', 'gasto'] },
  { nombre: 'Gente', modulos: ['gente', 'correo'] },
  { nombre: 'Lugar', modulos: ['mapa'] },
  { nombre: 'Teléfono', modulos: ['escucha', 'voces', 'audios', 'estado', 'conexiones', 'metricas', 'captura'] },
]
/** Los del Menú, en orden (todos los de los grupos). */
export const EN_MENU: Modulo[] = GRUPOS.flatMap((g) => g.modulos)

/**
 * Lo rápido (Mobile 2.18): se hace en una hoja chica sin entrar al módulo. dictar e informe no abren hoja: dictar va a Hoy
 * con la escucha prendida; informe le pide a Mastropiero cómo va el día.
 */
export type Rapida = 'gasto' | 'compras' | 'comida' | 'nota' | 'banda'
export type Hacer = Rapida | 'dictar' | 'informe' | 'adjuntar'
export type Accion = { nombre: string; icono?: string; hacer?: Hacer }

/**
 * Lo que se puede hacer adentro de cada módulo (Fragua #356): el Menú lo muestra debajo de cada uno, así nada se
 * descubre por casualidad. Las que tienen «hacer» se hacen desde el Menú mismo; las otras abren el módulo.
 */
export const ACCIONES: Record<Modulo, Accion[]> = {
  inicio: [{ nombre: 'Lo de ahora' }, { nombre: 'Lo pendiente' }],
  hoy: [{ nombre: 'Audio', icono: '🎙', hacer: 'dictar' }, { nombre: 'Adjuntar', icono: '📎', hacer: 'adjuntar' }, { nombre: 'Nota', icono: '📝', hacer: 'nota' }, { nombre: 'Comida', icono: '🍽', hacer: 'comida' }, { nombre: 'Informe', icono: '📋', hacer: 'informe' }, { nombre: 'Doc' }, { nombre: 'Mail' }, { nombre: 'Investigar' }],
  calendario: [{ nombre: 'Agenda 7 o 30 días' }, { nombre: 'Evento rápido', icono: '＋' }],
  run: [{ nombre: 'Banda de ahora', icono: '⏱', hacer: 'banda' }, { nombre: 'Hecha · a medias · no' }, { nombre: 'El día entero' }],
  diario: [{ nombre: 'Tu día en orden' }, { nombre: 'A tu Drive' }],
  validar: [{ nombre: 'Responder la tanda' }, { nombre: 'Buscar' }, { nombre: 'A tu Drive' }],
  buscar: [{ nombre: 'Todo Deprocast' }],
  semana: [{ nombre: 'Tus 7 días' }, { nombre: 'Promedios' }],
  musica: [{ nombre: 'Sonando' }, { nombre: '24 horas' }, { nombre: 'La semana' }, { nombre: 'Tu gusto' }],
  actividad: [{ nombre: 'Pasos' }, { nombre: 'Uso del teléfono' }],
  sueno: [{ nombre: 'Anotar lo que soñaste' }],
  animo: [{ nombre: 'Cómo venís, 1 a 5' }],
  respirar: [{ nombre: 'Ejercicios guiados' }],
  plata: [{ nombre: 'Gasto', icono: '💶', hacer: 'gasto' }, { nombre: 'Firmar avisos de pago' }, { nombre: 'El mes' }],
  compras: [{ nombre: 'Sumar', icono: '🛒', hacer: 'compras' }, { nombre: 'Tachar en el súper' }],
  gasto: [{ nombre: 'Saldo del mes' }, { nombre: 'Pausar o potenciar' }, { nombre: 'Cada llamada' }],
  gente: [{ nombre: 'A quién le toca' }, { nombre: 'Llamadas y mensajes' }],
  correo: [{ nombre: 'Lo importante' }, { nombre: 'Proponer respuesta' }, { nombre: 'Borrador en Gmail' }, { nombre: 'Listo' }],
  mapa: [{ nombre: 'Recorrido' }, { nombre: 'Paradas' }, { nombre: 'Marcar lugar' }],
  escucha: [{ nombre: 'Prender o apagar' }, { nombre: 'Pausa y marcar' }, { nombre: 'Llamar', icono: '☎' }, { nombre: 'Tus charlas' }],
  voces: [{ nombre: 'Enseñar tu voz' }, { nombre: 'La voz de cada agente' }, { nombre: 'Probar' }],
  academia: [{ nombre: '12 preguntas' }, { nombre: 'Elegir tema y nivel' }, { nombre: 'Al azar', icono: '🎲' }],
  audios: [{ nombre: 'Escuchar' }, { nombre: 'Compartir' }],
  estado: [{ nombre: 'Qué llega y cuándo' }],
  conexiones: [{ nombre: 'Qué falla' }, { nombre: 'Reconectar' }],
  metricas: [{ nombre: 'Tu uso' }, { nombre: 'Sitios' }, { nombre: 'A tu Drive' }],
  captura: [{ nombre: 'Qué capta' }, { nombre: 'Apagar todo' }, { nombre: 'Dar permisos' }],
  menu: [],
}

/**
 * Lo que vive en la web (Fragua #352): La Fragua como entrada propia y los módulos que el teléfono no tiene. Cada uno
 * abre su vista en Deprocast web (#vista); cada acción, la suya.
 */
export type EnWeb = { id: string; nombre: string; icono: string; vista: string; acciones: [string, string][] }
export const FRAGUA: EnWeb = { id: 'fragua', nombre: 'La Fragua', icono: '🔥', vista: 'fragua', acciones: [['Propuestas', 'fragua'], ['Lo que espera forja', 'fragua'], ['Revisión', 'revision']] }
export const WEB: EnWeb[] = [
  { id: 'corpus', nombre: 'Corpus', icono: '📚', vista: 'corpus', acciones: [['Fuentes', 'corpus'], ['Entidades', 'entidades'], ['Cuadernos', 'cuadernos']] },
  { id: 'liga', nombre: 'Liga', icono: '🏆', vista: 'liga', acciones: [['Roster', 'liga'], ['Sala', 'agsala'], ['Encargos', 'encargos'], ['Forja', 'forja']] },
  { id: 'plan', nombre: 'Plan', icono: '🎯', vista: 'misiones', acciones: [['Misiones', 'misiones'], ['Línea', 'linea']] },
  { id: 'salud', nombre: 'Salud', icono: '❤️', vista: 'salud', acciones: [['Comidas y peso', 'salud'], ['Sueños', 'suenos']] },
  { id: 'aprender', nombre: 'Aprender', icono: '🎓', vista: 'aprender', acciones: [['Academia', 'aprender'], ['Idiomas', 'idiomas'], ['Criba', 'criba']] },
  { id: 'mente', nombre: 'Mente', icono: '🧠', vista: 'meditacion', acciones: [['Meditación', 'meditacion'], ['Escalas', 'escalas'], ['Cápsulas', 'capsulas']] },
  { id: 'crear', nombre: 'Crear', icono: '✍️', vista: 'taller', acciones: [['Taller', 'taller'], ['Librería', 'libreria'], ['Directo', 'directo']] },
  { id: 'clientes', nombre: 'Clientes', icono: '💼', vista: 'discovery', acciones: [['Discovery', 'discovery'], ['Pistas', 'agpistas'], ['Extracciones', 'extracciones']] },
  { id: 'informe', nombre: 'Informe', icono: '📋', vista: 'informe', acciones: [['De la semana', 'informe']] },
]
/** La dirección de una vista de la web (el servidor del teléfono, con su #vista). */
export const urlWeb = (servidor: string, vista: string) => `${servidor.replace(/\/+$/, '').replace(/\/api.*$/, '')}/#${vista}`
