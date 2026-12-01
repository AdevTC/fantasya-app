# Runbook de release Firebase y Vercel

Este procedimiento publica la migración V2 de forma aditiva, comprobable y
reversible. No autoriza por sí mismo ningún push, merge, despliegue, cambio IAM
ni escritura en producción: cada grupo mutable requiere aprobación explícita en
el momento de ejecutarlo.

Producción está fijada a:

- repositorio `https://github.com/AdevTC/fantasya-app.git`;
- Firebase `tictaktools` con `adriantomascv@gmail.com`;
- región `us-central1` y runtime `nodejs22` para todas las Functions;
- despliegue web mediante la integración Git de Vercel del repositorio.

La sincronización de Football Data queda fuera de esta release. El fixture y los
controles de sync del cliente nuevo se usan exclusivamente en desarrollo con
emuladores. Cuando Vercel haya activado el frontend nuevo para su SHA exacto,
éste no solicitará sync: leerá el catálogo de jugadores desde Firestore en modo
de sólo lectura. Antes del merge y mientras producción todavía sirva el frontend
legacy, éste puede seguir invocando las Functions legacy. Por eso esas llamadas
previas son esperables y no pueden usarse para iniciar ni evaluar la ventana de
retirada.

Los tres endpoints relacionados con esta capacidad —`syncLaLigaPlayers`,
`getLaLigaSyncStatus` y `clearLaLigaPlayers`— siguen desplegados temporalmente
para mantener la compatibilidad. No deben invocarse manualmente ni retirarse
hasta superar el gate de observación de al menos 30 días continuos, respaldado
por uso significativo de la versión actual, y la aprobación separada de la fase
7.

## Puertas obligatorias antes de empezar

No iniciar la fase 1 mientras falte cualquiera de estas condiciones:

1. Node 22 y Java 21 o superior están activos; los dos lockfiles están
   instalados con `npm ci` y `npm --prefix functions ci`.
2. `npm run verify` termina con código 0 y la rama de la PR está limpia y
   publicada en su upstream.
3. La CI de GitHub y el check de Vercel están verdes para el SHA exacto de la
   PR. No vale un resultado de otro commit.
4. El preflight confirma el repositorio canónico, una sola PR abierta no draft
   contra `main`, SHA coincidente, estado mergeable limpio, Firebase
   `tictaktools` visible y la cuenta esperada activa.
5. Una persona con acceso de billing confirma que el proyecto tiene alertas de
   presupuesto activas y destinatarios atendidos. Las alertas pueden retrasarse
   y no son un límite de gasto; se comprueba también cualquier control de gasto
   aplicable, incluido el spend cap de Cloud Run Functions si está disponible,
   antes de publicar. Los spend caps de Cloud Run Functions no son un
   límite duro ni instantáneo: puede existir overage por el retraso del
   reporting. Véase
   [evitar facturas inesperadas](https://firebase.google.com/docs/projects/billing/avoid-surprise-bills).
6. Functions, Cloud Logging y Vercel permiten observar invocaciones, errores y
   el SHA publicado. Firebase documenta la consulta en
   [escritura y visualización de logs](https://firebase.google.com/docs/functions/writing-and-viewing-logs).
7. Hay una persona responsable durante toda la ventana, con el commit anterior
   identificado y capacidad de parar o revertir.

No se inspecciona ningún valor ni metadato de secretos en este rollout. Está
prohibido leer secretos y también usar la salida JSON de `functions:list`, ya
que puede revelar información que no forma parte del inventario requerido. Los
inventarios usan únicamente la proyección sanitizada de Cloud Functions v2:
nombre, región, runtime y estado.

## Umbrales de pausa y rollback

Mantener abiertos Functions/Cloud Logging, los checks de GitHub y el deployment
de Vercel durante todas las fases. Registrar hora, SHA, grupo y conteos antes y
después de cada cambio.

Pausar de inmediato y no iniciar el siguiente grupo si ocurre cualquiera:

- falla un despliegue, un check o el inventario exacto;
- una Function nueva no queda `ACTIVE` en `us-central1` con `nodejs22`;
- el smoke controlado produce un error inesperado, una escritura parcial o un
  `permission-denied`;
- aparecen 5 o más errores de aplicación en 10 minutos en las rutas tocadas;
- con al menos 100 invocaciones en 10 minutos, la tasa de error supera el 1 %;
- las invocaciones de una ruta tocada superan 3 veces la misma ventana de la
  semana anterior sin que el tráfico o el smoke lo expliquen, o superan 100 en
  10 minutos cuando aún no existe una referencia comparable;
- Vercel publica un SHA distinto o faltan variables necesarias.

Hacer rollback, en vez de limitarse a pausar, ante datos incoherentes, acceso no
autorizado, escritura parcial, crecimiento sostenido durante otros 10 minutos
después de pausar el tráfico de prueba, o repetición del mismo error tras un
reintento controlado. Ante una señal de coste, detener nuevas pruebas y avisar
al responsable de billing; una alerta no garantiza que el gasto se detenga.

App Check **no se fuerza en este rollout** porque el cliente aún no está
preparado para aportar attestations verificables. Se acepta temporalmente el
riesgo residual de abuso, mitigado por autenticación, validación y rate limits.
Antes de ampliar la audiencia se deben instrumentar y observar las métricas de
peticiones verificadas/no verificadas, preparar los clientes y decidir una
activación gradual. Firebase recomienda revisar primero
[métricas de App Check](https://firebase.google.com/docs/app-check/monitor-metrics)
y después configurar su
[aplicación en Cloud Functions](https://firebase.google.com/docs/app-check/cloud-functions).

## Fase 1: Functions aditivas antes del merge

Trabajar desde la rama publicada de la PR. Registrar el SHA completo:

```powershell
git rev-parse HEAD
npm run production:preflight:pr
npm run production:functions:inventory -- baseline
```

El preflight exige el mismo SHA en Git, en la PR y en sus checks. Cada wrapper
es interactivo, vuelve a comprobar ese estado tras la confirmación literal y
valida inventarios exactos antes y después. Con una aprobación independiente
por grupo, ejecutar en este orden y detenerse ante cualquier desviación:

```powershell
npm run deploy:prod:pr:functions:core-v2
npm run production:functions:inventory -- core-v2

npm run deploy:prod:pr:functions:league
npm run production:functions:inventory -- league

npm run deploy:prod:pr:functions:content-v2
npm run production:functions:inventory -- content-v2

npm run deploy:prod:pr:functions:fantasy-catalog
npm run production:functions:inventory -- fantasy-catalog
```

El cuarto grupo, `functions-fantasy-catalog`, añade el catálogo de jugadores
desde la API pública de LaLiga Fantasy: `syncFantasyCatalogV2`,
`getFantasyCatalogStatusV2`, `rebuildPlayersCatalogV2` y la tarea programada
`syncFantasyCatalogDaily` (06:00, Europe/Madrid). No usa secretos ni claves.
Antes de este grupo, Cloud Scheduler debe estar habilitado en el proyecto; si el
CLI pide activar una API, detenerse y pedir aprobación al owner. La tarea diaria
no escribe nada hasta que un superadmin complete la primera ejecución manual
(fase 9).

Los grupos sólo añaden Functions; no sustituyen ni eliminan las siete del
inventario inicial. `onSeasonJoin` ya existe en producción y permanece intacta.
Tras cada grupo revisar logs, los umbrales anteriores y el inventario completo.

## Fase 2: merge sólo tras los tres inventarios

No mergear hasta que `core-v2`, `league`, `content-v2` y `fantasy-catalog` hayan terminado con
sus inventarios exactos, la rama siga limpia y el SHA de la PR conserve todos
sus checks verdes. Registrar los resultados en la PR o ticket y entonces
solicitar la aprobación específica del merge.

## Fase 3: esperar `main` y Vercel

Registrar el SHA del merge y esperar a que finalicen tanto la CI de `main` como
el check/deployment de Vercel para ese SHA exacto. Una URL accesible o un check
verde de un commit anterior no sirven. Si el check de Vercel no aparece, o el
proceso solicita autorización o cambios de variables/dashboard, detenerse y
pedir al owner que lo revise.

La [integración Git de Vercel](https://vercel.com/docs/git) permite deployments
desde Git. Su documentación de
[colaboración en proyectos](https://vercel.com/docs/deployments/troubleshoot-project-collaboration)
distingue la colaboración gratuita en repositorios públicos de los proyectos
Hobby privados, restringidos al owner; los forks públicos pueden requerir
autorización. Este repositorio/PR se acepta sólo cuando el check del SHA exacto
lo confirma. Eso no demuestra acceso al dashboard, variables, dominio
o ajustes, que siguen siendo owner-only.

## Fase 4: smoke de producción

Primero realizar un smoke estrictamente de sólo lectura:

- abrir login y cerrar sesión;
- cargar dashboard, una liga existente, perfil, feed, chat y catálogo de
  jugadores;
- confirmar que el catálogo procede de Firestore y que no aparece control de
  sync ni banner de emuladores;
- revisar consola, red, logs de Functions y SHA mostrado por Vercel.

Sólo si lo anterior está limpio y existe aprobación separada, realizar un smoke
funcional controlado con cuentas y participantes designados: crear/eliminar una
publicación desechable propia, editar/restaurar un campo seguro del perfil y,
si hay consentimiento del receptor, enviar un mensaje normal. Verificar que un
reintento no duplica contenido ni XP. No inventar solicitudes, equipos,
transferencias o mensajes con datos reales para completar la checklist.

## Fase 5: índices, reglas y Storage desde `main`

Sincronizar un checkout limpio de `main` con `origin/main`, volver a ejecutar
`npm run verify` y `npm run production:preflight`. Con una aprobación distinta
para cada grupo, ejecutar en orden:

```powershell
npm run deploy:prod:indexes
npm run deploy:prod:firestore
npm run deploy:prod:storage
```

Cada wrapper exige `main`, divergencia cero, terminal interactiva, proyecto y
cuenta fijos, confirmación literal y recheck del estado. Después de cada grupo,
repetir el smoke aplicable y revisar los umbrales. Si Storage solicita el rol
cross-service documentado por Firebase, detenerse: verificar proyecto y
principal, y aceptar sólo con una aprobación IAM específica.

## Fase 6: rollback, especialmente después de reglas

No usar `git reset --hard`, reescribir historial ni editar producción de forma
improvisada desde la consola.

El commit `f42effd` no es un rollback seguro y nunca debe volver a desplegarse.
Ese cambio reabrió temporalmente mutaciones del cliente sobre campos
privilegiados de usuarios y sobre la pertenencia a chats. No existe ningún
ruleset legacy amplio preaprobado para rollback.

Si el fallo ocurre después de publicar reglas de Firestore o Storage, preferir
una corrección hacia delante revisada, basada en las reglas actuales verificadas,
y desplegarla sólo mediante un commit probado y aprobado. Si un frontend anterior
necesita realmente un cambio de compatibilidad en reglas, crear y probar primero
un commit de compatibilidad estrecho antes de publicar ese frontend. No debilitar
reglas ad hoc durante un incidente.

Las Functions aditivas y los tres endpoints legacy permanecen desplegados durante
el incidente. Cualquier corrección o retirada del backend requiere una release
separada, diseñada y aprobada; no se improvisa ningún comando de Functions.
Conservar logs y tiempos sin copiar datos personales ni secretos.

## Fase 7: retirada posterior de las Functions legacy

Esta fase no forma parte del despliegue inicial. Antes de definir `T0`, fijar en
el ticket una fuente agregada de evidencia de uso autenticado y el umbral
`MIN_AUTHENTICATED_SESSIONS` = 2. El mínimo es de al menos 2 sesiones no
operadoras durante la misma ventana de 30 días. La fuente y el umbral no pueden
elegirse ni cambiarse retroactivamente.

La fuente debe ser exacta, respetuosa con la privacidad y consultable en modo de
sólo lectura. Registrar antes de `T0` su proveedor, proyecto, dataset o vista,
versión de esquema y consulta inmutable. La vista agregada debe usar dimensiones
equivalentes a `frontend_sha`, `authenticated`, `traffic_class`, día UTC y tipo de
evento, y atribuir directamente al SHA exacto las sesiones autenticadas de
producción. La consulta fijada debe devolver para (`START_UTC`, `END_UTC`]:

- un conteo agregado de sesiones autenticadas atribuidas al SHA exacto, filtrado a
  tráfico de producción no operador y comparado con
  `MIN_AUTHENTICATED_SESSIONS`;
- para el catálogo de jugadores, un evento agregado y un conteo agregado de carga
  desde Firestore en modo de sólo lectura para ese mismo SHA y rango.

La evidencia conservada contiene sólo esos agregados, la identificación técnica y
versión de la fuente, la consulta, el SHA y el rango UTC. La evidencia se conserva
sin identificadores de usuario, nombres, correos, IPs,
tokens ni otros datos personales. Las acciones de operador,
el tráfico de release, auditoría y smoke no cuentan.
La actividad ambigua o no atribuida no cuenta. El origen debe excluir esas clases
antes de agregar; no se infieren ni corrigen manualmente después.

Actualmente no existe una fuente validada que cumpla este contrato. Si no existe
esa fuente, `T0` no puede comenzar. La telemetría o instrumentación necesaria debe
diseñarse, revisarse en privacidad, implementarse y aprobarse en
una tarea no destructiva separada. Esta guía no implementa ni autoriza telemetría,
despliegues o borrados.

La ventana válida tampoco empieza con el despliegue de Functions, con la apertura
o merge de la PR ni con un check de Vercel pendiente. Definir `T0` sólo después de
que la fuente y el umbral anteriores estén fijados y de comprobar en Vercel que el
frontend nuevo está activo en producción con el SHA exacto del merge y de registrar
ese SHA, la URL del deployment y la hora de confirmación en UTC.
Las llamadas anteriores a `T0`, incluidas las del frontend legacy antes del merge,
no cuentan semánticamente para elegir `T0` ni forman parte de la ventana mínima.
Sin embargo, si una llamada iniciada antes de `T0` termina o se muestrea en un
punto posterior a `START_UTC`, el gate la trata como positiva y exige un nuevo
`T0`. Este falso positivo conservador es deliberado: la métrica `DELTA` prevalece
sobre la hora de inicio que se atribuya a la llamada.

Fijar `START_UTC = T0` y `END_UTC = T0 + 30 días`, ambos como timestamps RFC 3339
terminados en `Z`. No mover los extremos después de iniciar la ventana. El gate
requiere al menos 30 días continuos. `END_UTC` marca el fin de esa ventana mínima,
pero no es el extremo final de la consulta de evidencia. Una solicitud anterior a
`END_UTC` puede quedar en un punto `DELTA` con `endTime` posterior; consultar sólo
hasta `END_UTC` no es una prueba válida de cero llamadas.

Cero llamadas en las tres Functions legacy no basta por sí solo: puede significar
que nadie usó la aplicación. Durante la misma ventana se debe conservar la evidencia
agregada predeclarada de uso autenticado de la versión actual. Además, realizar un
smoke controlado que cargue el catálogo de jugadores desde Firestore en modo de
sólo lectura y confirmar en la observación que no invoca ningún servicio legacy;
este smoke no cuenta para `MIN_AUTHENTICATED_SESSIONS` ni sustituye el evento
agregado de catálogo producido por sesiones no operadoras.

Observar individualmente durante esa ventana continua estas tres Functions:

- `syncLaLigaPlayers`;
- `getLaLigaSyncStatus`;
- `clearLaLigaPlayers`.

Son Functions de 2nd gen. La evidencia de invocaciones se obtiene de la métrica
GA `run.googleapis.com/request_count`, tipo `DELTA`/`INT64`, sobre el recurso
`cloud_run_revision`; no se debe sustituir por una métrica de Functions 1st gen.
La métrica cuenta al final de su ciclo las solicitudes que alcanzan la revisión,
se muestrea cada 60 segundos y puede tardar hasta 120 segundos en aparecer. La
consulta debe cubrir además el timeout real más alto de las tres Functions.

### Procedimiento de observación reproducible y de sólo lectura

1. Resolver primero el nombre real de servicio Cloud Run y el timeout de cada
   Function, sin asumir que el servicio coincide con el nombre exportado. Este
   comando es de sólo lectura y proyecta únicamente `name`,
   `serviceConfig.service` y `serviceConfig.timeoutSeconds`; no usar JSON completo
   ni ampliar la proyección:

   ```powershell
   $FunctionNames = @(
     'syncLaLigaPlayers',
     'getLaLigaSyncStatus',
     'clearLaLigaPlayers'
   )
   foreach ($FunctionName in $FunctionNames) {
     gcloud functions describe $FunctionName `
       --v2 `
       --project=tictaktools `
       --region=us-central1 `
       --format='csv[no-heading](name,serviceConfig.service,serviceConfig.timeoutSeconds)'
   }
   ```

   Conservar la salida sanitizada. El último segmento de
   `projects/tictaktools/locations/us-central1/services/SERVICE_NAME` es el valor
   `SERVICE_NAME` que se consultará. Definir `MAX_TIMEOUT_SECONDS` como el mayor
   `serviceConfig.timeoutSeconds` de las tres filas. Si falta un valor, no es un
   entero positivo o no están las tres Functions, detener la retirada: no usar un
   valor por defecto. La API v2 documenta
   [`serviceConfig.service`](https://cloud.google.com/functions/docs/reference/rest/v2/projects.locations.functions#ServiceConfig)
   y `serviceConfig.timeoutSeconds` como el servicio asociado y su timeout.

   Calcular y registrar en RFC 3339:

   `QUERY_END_UTC = END_UTC + MAX_TIMEOUT_SECONDS + 60 + 120 segundos`.

   El timeout cubre una solicitud que hubiera alcanzado la revisión justo antes
   de `END_UTC`; los 60 segundos cubren el siguiente muestreo, y los 120 segundos
   finales cubren el retraso máximo de visibilidad documentado. Por ejemplo, con
   `MAX_TIMEOUT_SECONDS = 540`, `QUERY_END_UTC` es `END_UTC + 12 minutos`.
   Esperar hasta que el reloj UTC alcance o supere `QUERY_END_UTC` antes de
   consultar. `QUERY_END_UTC` es el extremo de evidencia; `END_UTC` sigue siendo
   el fin de la ventana mínima de 30 días.

2. Para cada uno de los tres `SERVICE_NAME`, abrir el método de sólo lectura
   [`projects.timeSeries.list`](https://cloud.google.com/monitoring/api/ref_v3/rest/v3/projects.timeSeries/list)
   en APIs Explorer y ejecutar una consulta independiente con:

   - `name`: `projects/tictaktools`;
   - `interval.startTime`: el `START_UTC` registrado;
   - `interval.endTime`: el `QUERY_END_UTC` calculado;
   - `view`: `FULL`;
   - `filter`, sin filtrar código de respuesta ni revisión:

     ```text
     metric.type = "run.googleapis.com/request_count" AND
     resource.type = "cloud_run_revision" AND
     resource.labels.location = "us-central1" AND
     resource.labels.service_name = "SERVICE_NAME"
     ```

   La consulta de Cloud Monitoring usa el intervalo (`startTime`, `endTime`]; en
   este caso debe ser exactamente (`START_UTC`, `QUERY_END_UTC`]. Seguir cada
   `nextPageToken` hasta que no exista otro. Así entran todas las revisiones y
   todas las clases/códigos de respuesta del servicio en el rango ampliado.
   La referencia oficial de
   [métricas de Cloud Run](https://cloud.google.com/monitoring/api/metrics_gcp_p_z#run/request_count)
   define la métrica y sus etiquetas; la guía de
   [lectura de series](https://cloud.google.com/monitoring/custom-metrics/reading-metrics)
   define el intervalo y explica que sólo se devuelven series con puntos dentro
   de él.

3. Sumar `points[].value.int64Value` de todas las páginas para cada servicio.
   Cualquier punto o valor positivo en el rango ampliado bloquea la retirada y
   obliga a iniciar una nueva ventana desde otro `T0` posterior. Esto puede tratar
   tráfico ocurrido después de `END_UTC` como un falso positivo; se acepta de
   forma deliberada para que el gate falle de forma cerrada. Una respuesta
   satisfactoria y completa sin `timeSeries` equivale a cero solicitudes
   registradas para ese filtro e intervalo ampliado; un error, una respuesta no
   paginada por completo o una consulta distinta no equivale a cero. La captura
   de Metrics Explorer que muestre `No data` por sí sola tampoco basta.

4. Conservar en la PR o ticket un artefacto de evidencia sanitizada con: SHA y URL de
   Vercel, `START_UTC`/`END_UTC`/`QUERY_END_UTC`, timeout máximo y cálculo del
   margen, salida sanitizada de los tres mapeos Function-servicio, filtro literal,
   respuesta JSON de todas las páginas por servicio, suma final individual y una
   captura donde sean visibles proyecto, métrica, filtros y rango UTC; añadir la
   identificación técnica y versión de la fuente agregada predeclarada, su consulta
   inmutable, el conteo agregado exacto de sesiones autenticadas del SHA actual, el
   evento y conteo agregados de catálogo de sólo lectura, y el resultado separado
   del smoke de catálogo. No guardar identificadores de usuario, nombres, correos,
   IPs, tokens, cabeceras de autorización, secretos ni datos personales.

No borrar ninguna si cualquiera registra una llamada, faltan datos de
observación, el frontend del SHA nuevo no está confirmado o existe una anomalía
de reglas. Si no hay uso significativo durante la ventana, o la actividad consiste
sólo en auditorías o smokes, no borrar: iniciar una nueva ventana cuando exista uso
real. La evidencia faltante o parcial, ambigua, por debajo del umbral, atribuida a un
SHA no exacto o procedente de una fuente distinta de la predeclarada bloquea la
eliminación. Después de que la fuente sea válida exige una nueva ventana completa de
30 días; no se recupera ni completa retroactivamente. Exigir que las tres muestren
exactamente cero invocaciones durante esos 30 días continuos, repetir el inventario
`content-v2` y obtener una nueva aprobación destructiva separada. Sólo entonces se
puede ejecutar:

```powershell
npm run delete:prod:functions:legacy-sync
```

El wrapper no acepta nombres arbitrarios; su confirmación literal y allowlist
incluyen exactamente las tres Functions anteriores. Después debe validarse el
inventario `legacy-players-removed`. Esta guía no autoriza ejecutar el borrado.

## Fase 8: Football Data sigue diferido

La credencial de Football Data expuesta anteriormente debe rotarse en una tarea
dedicada antes de reactivar cualquier integración real. No registrar, pegar,
leer ni verificar su valor en esta release. Después de rotarla habrá que diseñar
y aprobar por separado el almacenamiento del secreto, la función de sync, sus
cuotas, alertas y pruebas; hasta entonces producción conserva el catálogo
Firestore en modo de sólo lectura.

## Fase 9: activar el catálogo de LaLiga Fantasy

Requiere el grupo `functions-fantasy-catalog` desplegado (fase 1) y las reglas
de la fase 5, que publican `catalog/*` en modo de sólo lectura para los
clientes. Con aprobación separada:

1. En Vercel (owner), definir `VITE_ENABLE_FANTASY_CATALOG=true` para
   producción y esperar al deployment de ese cambio. Sin esa variable el panel
   del superadmin muestra que el catálogo aún no está activado.
2. Un superadmin abre Jugadores › Gestión › Sincronizar con LaLiga Fantasy y
   pulsa «Sincronizar ahora». Comprobar el resultado (jugadores nuevos,
   actualizados y unidos a manuales) y los logs de `syncFantasyCatalogV2`.
3. Verificar como usuario normal que el catálogo carga con fotos y que la red
   muestra lecturas de `catalog/players*` en lugar de toda la colección
   `players`.
4. Desde ese momento `syncFantasyCatalogDaily` mantiene el catálogo al día.
   Revisar al día siguiente sus logs y el documento `config/fantasyCatalogSync`.

La API de LaLiga Fantasy no es oficial y puede cambiar sin aviso. Si responde
con una lista incompleta, la ejecución falla sin tocar el catálogo y lo deja
registrado en `config/fantasyCatalogSync`. Las fotos y escudos se enlazan desde
los servidores de LaLiga; su uso es apto para una liga privada entre amigos.

Rollback: quitar la variable de Vercel oculta el panel; la app sigue leyendo el
catálogo publicado. Retirar las funciones del grupo requiere una release
separada y aprobada, como cualquier retirada del backend.

### Actualizar el código del catálogo

Un cambio en las funciones del grupo `functions-fantasy-catalog` ya desplegado
sigue el mismo camino que la fase 1, desde la PR y antes del merge:

```powershell
npm run production:preflight:pr
npm run deploy:prod:pr:functions:fantasy-catalog-update
```

El inventario debe ser exactamente `fantasy-catalog` antes y después: solo
cambia el código de esas cuatro funciones. Después, un superadmin pulsa
«Sincronizar ahora» y comprueba el resultado.

Duplicados: la sincronización une sola un jugador manual con su ficha de
LaLiga Fantasy cuando nombre (o inicial y apellido), equipo y posición encajan
sin dudas. La ficha `lf-*` sobrante no se borra: queda con `mergedInto` para que
lo guardado que apunte a ella siga funcionando, y sale del catálogo. Los que no
se unan solos se vinculan en Jugadores › Gestión › Alta y edición con el filtro
«Sin ficha de LaLiga Fantasy» y el botón «Unir ahora».

### Actualizar el código de perfiles, roles, chat y XP

Las cinco funciones del grupo `functions-core-v2` (`createProfileDocumentsV2`,
`unlinkUserFromTeamV2`, `setUserAppRole`, `createOrGetChatV2`,
`recalculateXp`) se actualizan igual, desde la PR y antes del merge:

```powershell
npm run production:preflight:pr
npm run deploy:prod:pr:functions:core-v2-update
```

El inventario debe seguir siendo exactamente `fantasy-catalog` antes y después.
Primer uso: que `createProfileDocumentsV2` deje de guardar el `email` en
`users/{uid}`. Después se limpian los perfiles antiguos con
`functions/scripts/remove-profile-emails.js` (primero solo cuenta; con
`--apply` borra el campo), que necesita credenciales de administrador del
proyecto.

## Registro mínimo de la release

Guardar en la PR o ticket únicamente evidencia sanitizada, sin identificadores de
usuario, tokens, secretos ni datos personales:

- SHA de PR, SHA de merge y SHAs de rollback;
- resultado y hora de CI, Vercel, preflights e inventarios;
- rol responsable de cada operación Firebase y rol owner implicado en Vercel,
  sin nombres, correos ni otros identificadores de usuario;
- aprobación, inicio/fin y resultado de cada grupo;
- smoke de lectura y funcional, métricas observadas y cualquier umbral activado;
- ventana completa de 30 días continuos de las tres Functions legacy, definición
  pre-T0 de fuente y umbral, conteo agregado exacto de sesiones autenticadas del SHA
  actual, evento/conteo agregado de catálogo de sólo lectura y resultado separado
  del smoke antes de considerar su retirada.
