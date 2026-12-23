# Plan de la app móvil (desde las 36 preguntas, 2026-12-01)

## Qué tiene que ser
- **El acceso rápido a Deprocast.** Cada vez que agarra el celu (subte, oficina mientras la compu piensa, la cama), ir a
  Deprocast antes que a otra cosa. Meta: que el 80 % de las veces que abre el celu sea WhatsApp o Deprocast.
- **Tres cosas por igual:** control remoto de Deprocast, diario y captura de su vida, y compañero (Mastropiero, que vive
  en otro repo: acá solo se construye la app y se conecta; su comportamiento no se decide acá).
- **Lo que tiene que hacer increíble:** conversar con él, entenderlo, generar documentos, borradores de correo e
  investigar. Es decir: el chat (Hoy) tiene que ser excelente.
- **Sin:** experiencia/XP/niveles, sonidos ni vibraciones (por ahora), widgets (por ahora), notificaciones de validar,
  la escucha prendida sola (se prende a mano), meta diaria de validación, pausa de captura.
- **Sí:** animaciones, gestos, módulos que inviten a usarla y con sentido, métricas exportables, todo lo exportado va a su
  Drive, oscuro siempre + temas para elegir.

## Etapas (cada una se publica sola; lo que necesita APK va al final de la etapa)

### 1. Arreglar lo que molesta (OTA + 1 APK) · hecho (1.7.0)
- **Mapa usable.** Hoy es un WebView con Leaflet que baja todo por internet: lento, se recarga, no anda bien. Pasar a un
  mapa nativo (MapLibre, con caché de mosaicos) → **APK**. Antes, medir qué falla exactamente.
- **Validar.**
  - Sacar «Después».
  - Agregar **Comentar**: una nota a la tarjeta que puede nombrar entidades, personas y proyectos
    (`@Ana`, `#proyecto`), y queda vinculada.
  - **Revisión del fondo:** juntar las casi iguales en una sola tarjeta («×N parecidas»); respondés una vez y vale para
    todas, o las abrís. Así hay «algo que validar» y no 40.000 variantes de lo mismo.
- **Sacar vibraciones** (Validar, Respirar).

### 2. Inicio nuevo: tablero + menú (OTA) · hecho (2.13)
- Al abrir: un **tablero** con lo que importa y botones directos.
  - **Lo de ahora:** la banda de la run, el próximo evento del calendario, correos sin leer y lo que está sonando.
  - **Lo pendiente:** cuánto espera en Validar y el estado de las conexiones.
- **Menú agrupado por tema:** Cuerpo, Plata, Gente, Mente, Lugar y Teléfono.
- **Gestos:**
  - deslizar entre los módulos de abajo;
  - mantener apretada una tarjeta del tablero para su acción rápida (anotar gasto, dictar, sumar a compras).
- **Animaciones:** transiciones entre módulos, tarjetas que entran y el progreso que se llena.

### 3. Módulos nuevos que pidió (OTA, con rutas nuevas en el servidor) · hecho (2.14)
- **Calendario:** la agenda (hoy, la semana), crear un evento rápido y ver el detalle.
- **Correo:** bandeja (lo importante primero), leer, y los borradores que arma Mastropiero para aprobar o editar.
- **Música:** lo que suena, lo que escuchaste hoy y la semana, tu gusto (de las escuchas del teléfono, Spotify y YouTube).
- **Conexiones:** Google, Drive, Gmail, Telegram, WhatsApp, Spotify… cuáles andan, cuáles hay que reconectar.

### 4. Conversar (Hoy) de primera (OTA) · hecho (2.12)
- **Respuestas con formato:** Markdown, listas, links, tablas.
- **Documentos que genera:** se abren adentro de la app y se guardan en Drive.
- **Borradores de correo:** como tarjeta con «Abrir en Gmail» o «Editar».
- **Investigaciones:** con fuentes que se tocan.
- **Mandar audio:** mantener apretado el micrófono, como en WhatsApp (además de la charla en vivo).
- **Pedidos rápidos:** «armame un doc de…», «redactá un mail a…», «investigá…».

### 5. Temas (OTA) · hecho (2.15)
- **Ajustes → Tema:**
  - **Deprocast:** el actual.
  - **General romano:** púrpura imperial y oro, mármol, letras capitales tipo inscripción (Cinzel), laureles en los títulos.
  - **Frutiger Aero:** cielo y agua, brillos y vidrio, degradados aqua y verde, una sans humanista parecida a Frutiger
    (Frutiger es paga: una libre parecida).
- La colorimetría sale de un solo lugar (tema.ts): un tema nuevo es un archivo.

### 6. Métricas y exportar a Drive (OTA) · hecho (2.16); los sitios, 2.17 con el APK 1.8.0
- **Métricas de la app:** cuántas veces la abrís, qué módulos usás, cuánto tiempo, las rachas como dato.
- **Exportar a tu Drive** (no al compartir del teléfono): métricas, lo cribado y lo que falta, el Diario del día.
- **Qué hacés en el celu fuera de Deprocast:** apps (ya se capta) y sitios. Android no da el historial del navegador;
  se eligió el servicio de accesibilidad (APK 1.8.0): lee solo la barra de direcciones de los navegadores, nunca la
  página ni lo que escribe; va al Diario del día y a Métricas.

### 7. Lo que pidió La Fragua (2.18, con el APK 1.8.0) · hecho
- **Menú (#356, #352):** todo a la vista, sin submenús ni «más»; debajo de cada módulo lo que se hace adentro (lo
  rápido se hace desde el Menú mismo); La Fragua como entrada propia y lo que vive en la web (Corpus, Liga, Plan, Salud,
  Aprender, Mente, Crear, Clientes, Informe), cada acción a su vista.
- **Hoy (#354):** un botón grande «Acciones» que despliega seis chicas: audio de un toque, gasto, comida, nota, banda e
  informe.
- **Adjuntar (#355):** ＋ en la fila de escritura abre una bandeja en su lugar (no tapa el chat): galería, foto, video,
  documento, audio y ubicación.
- **El chat no borra nada (#352):** el lugar del teclado lo deja la app entera; la barra de abajo queda a la vista.

### 8. Mapa y Validar (2.19, OTA) · hecho
- **Mapa (#371):** tu punto en vivo con la hora del último dato y aviso si no hay permiso, GPS o señal; tocar una parada
  abre su hoja para nombrarla (tus lugares de cerca o uno nuevo con el nombre de la calle); zonas privadas en gris.
- **Mapa (#372):** ir a un lugar tuyo o una dirección (a pie, bici, auto o bus, con estimado y llegada; abre la app de
  mapas) y notas atadas al lugar, que quedan en el corpus y salen por lugar.
- **Validar (#367):** la tarjeta entera con scroll, las piezas A y B como bloques que abren la pieza, contador sin
  cortes y botones con aire.

### 9. Mapa, Diario y Calendario (2.21, OTA) · hecho
- **Mapa (#376):** tocar cualquier punto lo deja como destino: el globo con su nombre (tuyo o de OpenStreetMap), la ruta
  a pie dibujada, cuánto tarda y a qué hora llegás, e «Ir acá». El buscador queda de alternativa: busca mientras
  escribís y dice por qué no encuentra (sin conexión o nada para eso).
- **Diario (#375):** mantener apretado una entrada (o ⋯): ocultar (queda registrada) o borrar (también en su origen, y
  dice qué); charlas enteras o turno por turno; unos segundos para deshacer; lo oculto se devuelve; no vuelve al
  sincronizar.
- **Calendario (#374):** Agenda, Día, Semana y Mes con ‹ › y Hoy; capas que se prenden y apagan (Agenda, Misiones,
  Línea, Radar, Horario); lo mismo en dos capas es uno, también en el Hoy del Inicio.

### 10. Chat y navegador (2.22 OTA, APK 1.9.0) · hecho
- **Chat largo (#391):** 150 mensajes de entrada; al subir se cargan los anteriores sin moverte; «Principio de hoy».
- **Baja solo (#390):** al mandar baja al final; la respuesta también si estabas abajo; si leés arriba no te mueve.
- **Navegador adentro (#385, APK 1.9.0):** los links del chat, las piezas y el corpus se abren en una vista propia con
  dirección, atrás/adelante, recargar y «Abrir afuera»; el login de Google, pagos, las apps de Google y las descargas
  salen solos; sin red dice que no cargó con Reintentar.

### 11. Grabadora, voces y llamada (2.23 OTA, APK 1.10.0) · hecho
- **Micrófono tomado (#456):** si una llamada le toma el micrófono (ceros un minuto, o el teléfono dice que lo
  silenció: APK 1.10), avisa en el momento sin sonido, no graba horas de nada y retoma sola cuando vuelve el sonido; el
  cierre dice cuánto quedó sin sonido y cuánto de cada hora se rescató.
- **Grabadora (#460):** cada tramo con su nivel real; Pausa (suelta el micrófono) y Marcar (al Diario); el aviso fijo
  dice si de verdad graba y hace cuánto.
- **Tu voz (#459):** se enseña con cinco frases (queda la huella, no el audio); lo que no es tuyo no entra como pieza
  tuya ni va solo al chat; «no crea cuentas ni perfiles de otras personas».
- **Voces (#458):** cada agente con su voz (teléfono y nube), velocidad, tono y citas; se prueba antes y queda en la
  nube; la llamada y lo que se lee en voz alta la usan.
- **Llamada (#457):** ☎ en la Escucha; sin botón entre turnos (1,6 s de silencio cierra el turno), si le hablás encima
  se calla, «silencio» lo para; queda en el Diario y como pieza tuya; sigue con la pantalla apagada.

### 12. Compartir directo (APK 1.12.0) · falta compilar y probar en el teléfono
- **Destino directo:** Deprocast se publica en la fila de arriba de la hoja de compartir de Android (el orden lo decide
  Android y sube con el uso). La hoja propia de Instagram la arma Instagram: ahí se llega por su botón de más opciones.
- **Al corpus:** los links y textos compartidos quedan como pieza y se procesan; antes iban solo a la charla.
- **Vuelve sola:** a los 2,5 segundos vuelve a la app de la que venías; tocar la pantalla la deja abierta para la nota.

## Orden sugerido
1 → 4 → 2 → 3 → 5 → 6. Primero lo que hoy molesta (mapa y validar) y lo que más valor da (conversar); después la cara
nueva y los módulos; temas y métricas al final.
