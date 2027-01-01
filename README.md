# EasySideboard

Sideboards de Magic: The Gathering, editor de listas, metagame y descargas PDF.

[Web de GitHub Pages](https://easysideboard-mtg.github.io/Version1/) · [Sitio original](https://rakdos-sideboard-guide.cosmic-melon-1707.chatgpt.site/)

## Publicar

La carpeta `docs/` contiene la web lista para publicar. En [Settings → Pages](https://github.com/Easysideboard-mtg/Version1/settings/pages), elige **Deploy from a branch**, rama **main**, carpeta **/docs** y guarda. GitHub Pages publicará los cambios de esa carpeta en cada push a main. No hace falta copiar la compilación ni añadir claves. El primer despliegue puede tardar unos minutos.

Las rutas de imágenes y scripts son relativas. Los enlaces a mazos usan el fragmento de la URL, por ejemplo `/Version1/#metagame/modern`. El service worker revalida los archivos públicos y permite consultarlos sin conexión tras la primera carga.

## Desarrollo y pruebas

Usa Node.js 24. No se requieren paquetes externos.

- `npm test` compila y ejecuta las pruebas con una base de datos en memoria.
- `npm run dev` inicia la aplicación en local con datos temporales. El usuario de demostración es solo para desarrollo.
- `npm run build` genera el servidor en `dist/server/index.js`.

## Cuentas y datos

Pages sirve HTML, CSS, JavaScript e imágenes. El sitio original mantiene la API HTTPS y la base de datos compartida. El registro solo pide nombre de usuario y contraseña de al menos 12 caracteres. No hay verificación ni recuperación por correo. Las cuentas antiguas conservan el acceso por nombre o correo. La sesión se guarda en la pestaña durante un máximo de 12 horas. Las cookies y la identidad de la plataforma del sitio original no se comparten.

El origen autorizado es `https://easysideboard-mtg.github.io`. Solo aloja código de confianza bajo ese origen, que GitHub comparte entre repositorios de la cuenta. Para cambiar el dominio revisa `docs/import.js` y `worker.mjs`.

El despliegue de Pages no actualiza la API. Si cambias `worker.mjs` o las migraciones de `drizzle/`, despliega el servidor por separado en un entorno compatible con Workers y D1, con el enlace de base de datos `DB`. El encabezado de identidad de plataforma solo debe proceder de un proxy de confianza que elimine valores enviados por el cliente. No despliegues el servidor de desarrollo en Internet.

El metagame utiliza la última copia fechada disponible si MTGDecks no responde. Las cuentas, las sesiones y las bases de datos reales quedan fuera del repositorio.

### Actualización del metagame

La tarea de EasySideboard ejecuta `bash publish-meta.sh` cada dos días desde la raíz de la rama main (Node 22+, curl y Git con acceso de escritura). MTGDecks rechazó las peticiones de GitHub Actions en pruebas. La tarea se ejecuta en el entorno de Codex y solo escribe los siete JSON públicos de la rama metagame-data. Cada sección mantiene su última consulta válida si falla una descarga. Para actualizar también los datos de reserva incluidos en la aplicación, usar `node refresh.mjs --seed` y revisar los cambios antes de publicar.

La web comprueba el JSON al abrir cada pestaña y cada 30 minutos mientras está visible. Muestra la hora de consulta en UTC. El ranking y la matriz usan los últimos 60 días. Los torneos son los últimos que publica la fuente. Modern 2015 usa el gráfico Metagame Overview y las puntuaciones de TC Decks del mes actual y el anterior, así como sus últimos 20 torneos. No se calculan winrates sin resultados de partidas. Para actualizar solo este formato, usar `bash publish-meta.sh --tc-only`.

### Fichas y exportación

El índice de fichas se genera desde Oracle Cards de Scryfall. Para regenerarlo, descargar el archivo JSONL comprimido que indica `jsonl_download_uri` en https://api.scryfall.com/bulk-data/oracle-cards y ejecutar `python3 build-tokens.py /ruta/oracle.jsonl.gz`. El script consulta las impresiones relacionadas que faltan mediante la API de colecciones. El desplegable muestra tipos de ficha, sin estimar cantidades de juego.

La exportación a Decklist.org usa su enlace directo con los parámetros deckname, deckmain y deckside. «Exportar con datos» añade los campos opcionales no vacíos firstname, lastname, event y eventdate a la URL. «Solo mazo» los omite.

### Visitas a la web

El panel de administración muestra sesiones por día en horario de Madrid para los últimos 7 o 30 días. Cada pestaña usa un identificador aleatorio en sessionStorage, que se renueva al cambiar de día, al cerrar sesión o tras 30 minutos de inactividad. Al iniciar sesión se asocia la visita actual con la cuenta. Las recargas y la navegación interna mantienen el recuento. El gráfico requiere JavaScript y no filtra bots.

La migración 0008 añade site_visits. El registro guarda día, identificador de visita y referencia opcional al perfil, sin IP ni historial de páginas. Al borrar la cuenta se elimina su asociación. Cada nueva visita limpia los datos anteriores a la ventana de 30 días. Solo el administrador puede consultar el desglose. Las visitas anteriores a la implantación no están disponibles.

Más información en [Seguridad, privacidad y migración 0017](SECURITY.md).
