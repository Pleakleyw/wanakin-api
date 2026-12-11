# Wanakin: API de notificaciones, diseño (v0.3)

> Estado: borrador revisado por Claude y Gemini (2026-12-11). Nombre decidido: **Wanakin** (repositorio `wanakin-api`).
> Las decisiones que aún tiene que tomar el dueño del proyecto están en la sección 12.

## 1. Qué es

Un servicio general que cualquier proyecto puede usar para **enviar avisos** sin programar el envío cada vez.
El proyecto le dice a la API "manda este aviso a estas personas" y la API se encarga de enviarlo, reintentarlo si falla y guardar el historial.

- **Fase 1:** canales **Telegram y correo**. Un mismo aviso se puede mandar por los dos a la vez y a varias personas.
- **Primer cliente:** WanaStreet, la tienda de reventa de streetwear (repositorio `wanastreet`, ver su `docs/DISENO.md`).
- **Después:** WhatsApp, módulo de pagos.

```
WanaStreet ─────────┐                                ┌──→  Telegram
Otro proyecto ──────┼──→  Wanakin (API)  ───────────┤
Otro proyecto ──────┘  (guarda, envía, reintenta)    └──→  Correo (Resend)
```

Nada se instala en ningún celular: la API habla por internet con los servidores de Telegram y de Resend, y la persona recibe el aviso en su app de Telegram o en su bandeja de correo de siempre.

**Garantía de entrega:** "al menos una vez". En casos raros (Telegram aceptó el mensaje pero la API se cayó antes de anotarlo) un aviso puede llegar dos veces; nunca se pierde en silencio. `ENVIADA` significa "el proveedor lo aceptó", no "la persona lo leyó".

## 2. Quién usa la API

| Quién | Cómo entra | Qué hace |
|---|---|---|
| **Administrador** de la plataforma | Correo + contraseña → token JWT | Crea proyectos, genera y revoca API keys, ve estadísticas e historial |
| **Proyecto** (ej. la tienda) | API key en la cabecera `Authorization: Bearer wk_...` | Registra contactos, crea plantillas y envía avisos |

Dos zonas de rutas:

- `/panel/...` para el administrador (JWT)
- `/v1/...` para proyectos (API key)

**Fase 1 simplificada:** hay un solo usuario ADMIN, creado con un *seed* al instalar. No hay registro ni gestión de usuarios: los roles de personas (cliente, trabajador, admin) se muestran en la tienda, que es donde importan. El campo `rol` queda en la base de datos para crecer después.

## 3. Permisos de cada API key

Cada API key se crea con una lista de permisos. Una clave robada solo puede hacer lo que se le dio.

| Permiso | Permite |
|---|---|
| `notificaciones:enviar` | Enviar avisos y reintentar uno fallido |
| `notificaciones:leer` | Consultar estado e historial |
| `contactos:leer` | Listar y ver contactos (tienen datos personales) |
| `contactos:escribir` | Crear, editar y borrar contactos, generar códigos de vinculación |
| `plantillas:leer` | Listar y ver plantillas |
| `plantillas:escribir` | Crear, editar y borrar plantillas |

Ninguna respuesta incluye secretos: ni tokens de bot, ni hashes, ni la API key completa (salvo al crearla, una sola vez).

## 4. Datos (modelo)

```mermaid
erDiagram
    USUARIO ||--o{ PROYECTO : administra
    PROYECTO ||--o{ API_KEY : tiene
    PROYECTO ||--o{ CONTACTO : tiene
    PROYECTO ||--o{ PLANTILLA : tiene
    PROYECTO ||--o{ ENVIO : recibe
    API_KEY ||--o{ ENVIO : "lo pidió"
    ENVIO ||--|{ NOTIFICACION : "se divide en"
    CONTACTO ||--o{ NOTIFICACION : recibe
    CONTACTO ||--o{ CODIGO_VINCULACION : "se vincula con"
```

Un **Envío** es una petición del proyecto ("avisa de la orden 1042 a admin y trabajador, por Telegram y correo"). Se divide en una **Notificación** por cada persona y canal (2 personas × 2 canales = 4 notificaciones), y cada una tiene su propio estado y reintentos.

### Usuario
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| email | texto | único, siempre en minúsculas |
| passwordHash | texto | scrypt (`PasswordHasher` de `@nestjs/authentication`) |
| nombre | texto | |
| rol | `ADMIN` | solo este en la fase 1 |
| activo | sí/no | se revisa en **cada** petición, no solo al iniciar sesión |
| creadoEn | fecha | |

### Proyecto
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| nombre | texto | ej. "WanaStreet" |
| slug | texto | único, ej. `wanastreet` |
| telegramBotToken | texto | **cifrado** (AES-256-GCM con `CIFRADO_CLAVE`, atado al id del proyecto); cada proyecto usa su propio bot |
| telegramBotUsuario | texto | ej. `TiendaX_bot`, para armar el enlace de vinculación (no lo escribe el admin: se lee de Telegram con `getMe`) |
| telegramWebhookSecretoHash | texto | hash del secreto que Telegram manda en cada aviso |
| correoRemitente | texto | dirección "from", **dentro del dominio verificado** en Resend (ej. `avisos@wanastreet.pe`) |
| correoNombreRemitente | texto | ej. "WanaStreet" |
| correoResponderA | texto | correo de la tienda al que el cliente responde |
| limitePorMinuto | número | por defecto 30 |
| activo | sí/no | desactivar en vez de borrar; un proyecto inactivo no envía ni reintenta |
| creadoEn | fecha | |

### ApiKey
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| proyectoId | → Proyecto | |
| nombre | texto | ej. "Servidor de producción" |
| prefijo | texto | parte visible, `wk_<id de 16 hex>`; la clave completa es `wk_<id>_<secreto de 256 bits>` (formato del `ApiKeyProvider` de `@nestjs/authentication`) |
| hash | texto | SHA-256 en base64url; la clave completa se muestra **una sola vez** (respuesta con `Cache-Control: no-store`) |
| permisos | lista | sección 3 |
| ultimoUso | fecha | |
| revocadaEn | fecha | si tiene fecha, ya no sirve |
| creadoEn | fecha | |

### Contacto
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| proyectoId | → Proyecto | |
| alias | texto | único dentro del proyecto, ej. `admin`, `trabajador-7`, `cliente-1042` |
| nombre | texto | |
| email | texto | opcional; necesario para el canal correo |
| telegramChatId | texto | vacío hasta que la persona se vincule |
| vinculadoEn | fecha | |
| creadoEn | fecha | |
| eliminadoEn | fecha | borrado lógico: el historial de avisos se conserva y el alias queda libre para reutilizarse |

### CodigoVinculacion
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| contactoId | → Contacto | |
| codigo | texto | **SHA-256** del código (8 caracteres de un generador **criptográfico**); el código en claro solo sale en la respuesta, único |
| expiraEn | fecha | 15 minutos después de creado |
| usadoEn | fecha | un solo uso |

### Plantilla
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| proyectoId | → Proyecto | |
| clave | texto | única en el proyecto, ej. `orden_por_revisar` |
| telegramTexto | texto | opcional; texto corto con variables `{orden}` |
| correoAsunto | texto | opcional, pero **va siempre junto** con `correoHtml` |
| correoHtml | texto | opcional, pero **va siempre junto** con `correoAsunto` |
| creadoEn / actualizadoEn | fecha | |

Una plantilla debe tener al menos un canal: la parte de Telegram, la de correo (asunto + cuerpo) o las dos.

### Envio
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| proyectoId | → Proyecto | |
| apiKeyId | → ApiKey | qué clave lo pidió |
| claveIdempotencia | texto | **única por proyecto** (restricción en la base de datos) |
| huellaPeticion | texto | hash del cuerpo; detecta la misma clave con otro contenido |
| correlationId | texto | el `x-correlation-id` de la petición; también va en los logs de cada notificación |
| plantillaClave | texto | |
| variables | JSON | |
| creadoEn | fecha | |

### Notificacion
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| envioId | → Envio | |
| contactoId | → Contacto | |
| canal | `TELEGRAM` / `CORREO` | |
| asunto | texto | solo correo |
| mensaje | texto | el texto o HTML final ya armado |
| estado | ver abajo | |
| intentos | número | |
| reintentosManuales | número | máximo 3 |
| proximoIntentoEn | fecha | |
| bloqueadaHasta | fecha | mientras alguien la está enviando (ver sección 7) |
| ultimoError | texto | |
| correlationId | texto | copia del de su envío, para filtrar sin unir tablas |
| creadoEn / enviadaEn | fecha | |

**Estados de una notificación:**

```mermaid
stateDiagram-v2
    [*] --> PROCESANDO: se crea y se intenta enviar
    PROCESANDO --> ENVIADA: el proveedor la aceptó
    PROCESANDO --> REINTENTANDO: falla temporal
    PROCESANDO --> FALLIDA: falla definitiva o 5 intentos
    REINTENTANDO --> PROCESANDO: llega la hora del reintento
    FALLIDA --> PROCESANDO: reintento manual (máx. 3)
```

## 5. Rutas

Todos los listados se **paginan por cursor** (`?limite=50&cursor=...`), nunca devuelven todo de golpe.

### Zona panel (administrador, JWT)

| Método | Ruta | Qué hace |
|---|---|---|
| POST | `/panel/auth/login` | Devuelve el token JWT (vence en 8 h) |
| GET | `/panel/auth/yo` | Mis datos |
| GET | `/panel/proyectos` | Listar proyectos |
| POST | `/panel/proyectos` | Crear proyecto |
| GET | `/panel/proyectos/:id` | Ver proyecto |
| PATCH | `/panel/proyectos/:id` | Editar nombre, remitente o límite |
| DELETE | `/panel/proyectos/:id` | Desactivar (no borra) |
| PUT | `/panel/proyectos/:id/telegram` | Conectar el bot: solo se pega el token; se confirma con `getMe`, se registra el webhook y se guarda cifrado |
| GET | `/panel/proyectos/:id/claves` | Listar API keys (solo el prefijo) |
| POST | `/panel/proyectos/:id/claves` | Crear API key (se muestra completa una sola vez) |
| DELETE | `/panel/proyectos/:id/claves/:claveId` | Revocar API key |
| GET | `/panel/proyectos/:id/estadisticas` | Enviadas, fallidas y pendientes por día |
| GET | `/panel/proyectos/:id/notificaciones` | Historial con filtros |

### Zona v1 (proyectos, API key)

El proyecto sale de la API key; no hace falta mandarlo en la ruta.

| Método | Ruta | Permiso | Qué hace |
|---|---|---|---|
| GET | `/v1/yo` | ninguno | Prueba la API key: devuelve el proyecto y los permisos de la clave |
| GET | `/v1/contactos` | `contactos:leer` | Listar contactos |
| POST | `/v1/contactos` | `contactos:escribir` | Crear contacto |
| GET | `/v1/contactos/:alias` | `contactos:leer` | Ver contacto (y si ya está vinculado) |
| PATCH | `/v1/contactos/:alias` | `contactos:escribir` | Editar |
| DELETE | `/v1/contactos/:alias` | `contactos:escribir` | Borrar (lógico: deja de existir para la API, su historial se conserva) |
| POST | `/v1/contactos/:alias/vincular-telegram` | `contactos:escribir` | Devuelve el código y el enlace `t.me/<bot>?start=<codigo>` |
| GET | `/v1/plantillas` | `plantillas:leer` | Listar plantillas |
| POST | `/v1/plantillas` | `plantillas:escribir` | Crear plantilla |
| GET | `/v1/plantillas/:clave` | `plantillas:leer` | Ver plantilla |
| PATCH | `/v1/plantillas/:clave` | `plantillas:escribir` | Editar |
| DELETE | `/v1/plantillas/:clave` | `plantillas:escribir` | Borrar |
| POST | `/v1/plantillas/:clave/vista-previa` | `plantillas:leer` | Arma la plantilla con unas variables sin enviar nada (mismas reglas que un envío) |
| POST | `/v1/envios` | `notificaciones:enviar` | **Enviar un aviso** |
| GET | `/v1/envios/:id` | `notificaciones:leer` | Estado de un envío y de sus notificaciones |
| GET | `/v1/notificaciones` | `notificaciones:leer` | Historial con filtros (estado, contacto, canal, fechas) |
| POST | `/v1/notificaciones/:id/reintentar` | `notificaciones:enviar` | Reintentar una FALLIDA (máx. 3 veces) |

### Rutas internas

| Método | Ruta | Quién | Qué hace |
|---|---|---|---|
| POST | `/telegram/webhook/:proyectoId` | Telegram | Recibe `/start <codigo>` y vincula al contacto |
| POST | `/interno/procesar/:notificacionId` | QStash (firmado) | Ejecuta un reintento programado |
| POST | `/interno/barrido` | Cron diario de Vercel (con secreto) | Red de seguridad: retoma notificaciones atascadas |
| GET | `/salud` | público | Prueba de verdad la conexión a la base de datos |
| GET | `/docs` | público | Documentación Swagger |

## 6. Ejemplo: la tienda avisa una orden por revisar

**Una sola vez**, la tienda crea la plantilla con sus dos versiones:

```http
POST /v1/plantillas
Authorization: Bearer wk_3f9a1c0b7d2e4a65_...

{ "clave": "orden_por_revisar",
  "telegramTexto": "🛒 Orden #{orden} pagada y pendiente de aprobación: {producto} talla {talla}, S/ {monto}. Revísala: {enlace}",
  "correoAsunto": "Orden #{orden} pendiente de aprobación",
  "correoHtml": "<h2>Orden #{orden}</h2><p>{producto}, talla {talla}, S/ {monto}</p><p><a href=\"{enlace}\">Revisar la orden</a></p>" }
```

**Cada vez que una orden se paga:**

```http
POST /v1/envios
Authorization: Bearer wk_3f9a1c0b7d2e4a65_...
Idempotency-Key: orden-1042-por-revisar
x-correlation-id: 7d2e...

{ "destinos": ["admin", "trabajador-7"],
  "canales": ["telegram", "correo"],
  "plantilla": "orden_por_revisar",
  "variables": { "orden": 1042, "producto": "Off-White Dunk Low", "talla": "42",
                 "monto": "1250.00", "enlace": "https://wanastreet.pe/admin/ordenes/1042" } }
```

Respuesta (2 personas × 2 canales = 4 notificaciones):

```json
{ "envioId": "b7e2...",
  "notificaciones": [
    { "id": "6f1c...", "destino": "admin",        "canal": "TELEGRAM", "estado": "ENVIADA" },
    { "id": "9a0d...", "destino": "admin",        "canal": "CORREO",   "estado": "ENVIADA" },
    { "id": "1c44...", "destino": "trabajador-7", "canal": "TELEGRAM", "estado": "ENVIADA" },
    { "id": "e830...", "destino": "trabajador-7", "canal": "CORREO",   "estado": "REINTENTANDO" } ] }
```

## 7. Reglas

**Envío**
1. Siempre con **plantilla** (no hay envío de texto libre en la fase 1: es más fácil de validar y más seguro).
2. Hasta 20 destinos por envío.
3. Antes de crear nada se valida todo: que existan los destinos, que cada uno tenga los canales pedidos, que la plantilla tenga esos canales y que no falten variables. Si algo falla, se rechaza **todo** el envío (422) y se dice qué falta. Así el proyecto se entera, en vez de creer que se envió.
4. Se crean las notificaciones en estado `PROCESANDO` y se intenta enviarlas en el momento.
5. Resultado de cada una:
   - Sale bien → `ENVIADA`.
   - Falla temporal (proveedor caído, error de red, "espera" 429) → `REINTENTANDO` y se programa el reintento en QStash.
   - Falla definitiva (chat inexistente, bot bloqueado por la persona, token inválido, correo rechazado) → `FALLIDA` sin reintentar, con el motivo en `ultimoError`.
6. La respuesta es 201 si todas salieron, y 202 si alguna quedó reintentando.

**Reintentos sin envíos dobles**
- Máximo 5 intentos, con espera de 1 min, 5 min, 15 min y 1 h. Si el proveedor dice cuánto esperar (`retry_after` de Telegram o `retry-after` de Resend), se respeta.
- Cada reintento lo dispara **QStash** a la hora exacta (no hay un cron preguntando cada minuto, que mantendría la base de datos despierta todo el día y gastaría el plan gratis de Neon).
- Antes de enviar, quien sea (petición, QStash o barrido) **"reclama"** la notificación con una sola operación: pasa a `PROCESANDO` con `bloqueadaHasta = ahora + 60 s`, **solo si** está en `REINTENTANDO` o su bloqueo ya venció. Si otro la reclamó primero, no hace nada. Así dos procesos nunca envían la misma notificación.
- **Barrido diario** (cron gratuito de Vercel): retoma las que quedaron atascadas en `PROCESANDO` con el bloqueo vencido o en `REINTENTANDO` con la hora pasada (por si QStash perdió un aviso o la API se cayó a la mitad).
- Los proyectos desactivados no envían ni reintentan.

**Duplicados (idempotencia)**
- La `Idempotency-Key` es obligatoria y **única por proyecto** (la base de datos lo garantiza, así que dos peticiones iguales al mismo tiempo no crean dos envíos).
- Misma clave y mismo contenido → devuelve el envío que ya existe, sin enviar de nuevo.
- Misma clave con **otro** contenido → 409 `IDEMPOTENCIA_CONFLICTO`.

**Límites de los proveedores**
- Telegram: máximo 4096 caracteres por mensaje y 1 mensaje por segundo al mismo chat; la API los espacia.
- Resend: 10 peticiones por segundo por cuenta; en el plan gratis, 100 correos al día y 3000 al mes. Al pasarse, Resend responde 429 y se reintenta según su `retry-after`.
- El correo no tiene el límite de 4096 (el HTML de un correo es más largo); tope propio de 100 KB.

**Límites propios** (guardados en **Upstash Redis**, porque en Vercel cada petición puede correr en una máquina distinta y la memoria no se comparte)
- Envíos por minuto por proyecto (`limitePorMinuto`); al pasarse, 429.
- Login: 5 intentos por minuto por IP, contados **antes** de revisar la contraseña (cada intento cuesta un hash scrypt de ~128 MiB).
- Cada API key: 120 peticiones por minuto en toda la zona `/v1`.
- Ventana fija en Redis: `INCR` + `EXPIRE NX` + `TTL` en un solo viaje; al pasarse, 429 `DEMASIADAS_PETICIONES` con la cabecera `Retry-After`.
- Si Redis no responde (sin reintentos, 1 s como máximo) se deja pasar la petición y se registra el error: una caída de Upstash no tumba la API. El login, en ese caso, cae a 10 por minuto en la memoria de la instancia.
- En local y en las pruebas, sin datos de Upstash, los límites se cuentan en memoria; en producción la API no arranca sin ellos.
- Webhook de Telegram: 5 intentos de código por minuto por chat, para que nadie adivine códigos.

**Plantillas y seguridad del contenido**
- Si falta una variable → 422 `VARIABLE_FALTANTE`. Las que sobran se ignoran.
- Si se pide un canal que la plantilla no tiene → 422 `PLANTILLA_SIN_CANAL`.
- Los valores de las variables **se escapan** en el correo (HTML) y en Telegram (se envía con `parse_mode: HTML`, también escapado). Un producto llamado `<b>Dunk</b>` se muestra tal cual, no rompe nada.
- Las variables cuyo nombre empieza con `enlace` o `url` (en cualquier mayúscula) deben empezar con `https://`, sin espacios y sin usuario ni contraseña (`https://wanastreet.pe@sitio-falso.com` se rechaza) → 422 `ENLACE_INVALIDO`. Así nadie puede meter un `javascript:` en un botón del correo.
- Variables con `{nombre}` (letras, números y `_`). Lo que no calce, como las llaves del CSS, queda como texto. Se reemplaza todo en una sola pasada: si un valor trae `{otra}`, no se vuelve a reemplazar.
- El escape cambia `& < > " '`; la comilla simple va como `&#39;` porque Telegram no entiende `&apos;`. En el HTML, las variables de atributos van entre comillas (`href="{enlace}"`).
- El asunto es texto plano: sin escape, pero sin saltos de línea ni caracteres de control. Si queda vacío → 422.
- Telegram armado de más de 4096 caracteres → 422 `MENSAJE_DEMASIADO_LARGO` (recortarlo podría romper el HTML o el enlace).
- Límites al guardar: Telegram 4096 caracteres, asunto 200, HTML del correo 100 KB (medido en bytes). Al menos un canal, y el asunto y el cuerpo del correo van juntos; al editar se revisa sobre el resultado final, con la fila bloqueada para que dos ediciones a la vez no la dejen sin canales.
- La clave de la plantilla no se cambia. Borrarla es definitivo (los envíos guardan su clave como texto).

**Contactos y vinculación**
- Enviar por Telegram a quien no lo tiene vinculado → `CONTACTO_SIN_TELEGRAM`; por correo sin email → `CONTACTO_SIN_CORREO`.
- Código de vinculación: 8 caracteres criptográficos sin letras que se confundan (sin I, O, 0, 1), vence en 15 minutos, un solo uso. En la base se guarda su SHA-256. Pedir otro código anula el anterior.
- Cuando la persona escribe `/start <codigo>` al bot, la API guarda su `chat_id` y le responde "Listo, ya recibirás avisos de <proyecto>". El bot contesta en la misma respuesta del webhook (sin otra llamada a Telegram), en texto plano.
- El canje es una transacción: si el código ya se usó, venció, es de otro proyecto o el contacto se borró, no vincula. Si ese Telegram ya es de otro contacto del proyecto, se rechaza y el código sigue sirviendo.
- La API nunca devuelve el `chat_id`: solo `telegram.vinculado` y `vinculadoEn`.
- El alias no se puede cambiar (es el destino de los envíos). El email se guarda en minúsculas.
- Borrar un contacto borra también su email, su chat de Telegram y sus códigos pendientes; el historial de avisos se conserva.
- Webhook: solo lo acepta con la cabecera `X-Telegram-Bot-Api-Secret-Token` correcta (se compara su hash en tiempo constante, también cuando el proyecto no existe); si no, 401. Todo lo demás responde 200 para que Telegram no reintente. Ignora lo que no sea `/start` en un chat privado.
- Dirección del webhook: `URL_PUBLICA`, o la de producción que pone Vercel, o la dirección https de la petición. En local (http) no se registra: se usa `npm run telegram:polling -- <id del proyecto>` con un bot de pruebas.
- Al cambiar de bot, el webhook del bot anterior queda apuntando a Wanakin y recibe 401 (Telegram deja de reintentar cada mensaje a las 24 h). Para apagarlo del todo, el dueño del bot viejo lo borra en BotFather.

**Seguridad general**
- Contraseñas con scrypt (`PasswordHasher` de Nest, que compara en tiempo constante y verifica un hash falso si el correo no existe); API keys y secreto del webhook guardados como hash; token del bot cifrado.
- El webhook de Telegram se valida con la cabecera secreta; las llamadas de QStash, con su firma.
- JWT de 8 horas (HS256, `JWT_SECRET` de 32+ bytes, issuer `wanakin`, audience `wanakin-panel`), sin refresh tokens en la fase 1; en cada petición se carga el usuario de la base y se revisa que siga activo, así desactivarlo corta su token al instante. El rol se lee de la base, nunca del token.
- Login: correo inexistente, contraseña mala y usuario inactivo responden igual (401 `NO_AUTENTICADO` "Correo o contraseña incorrectos").
- Cambiar la contraseña no invalida los tokens ya emitidos (vencen solos en 8 h); para cortar el acceso de inmediato se desactiva el usuario. Más adelante: `passwordCambiadaEn` comparado con `iat`.
- Las rutas del panel solo aceptan el JWT del panel; las de `/v1` solo aceptan API keys (`@ZonaV1()`).
- En `/v1`: clave inexistente, con otro secreto o revocada → 401; clave válida de un proyecto desactivado → 403 `SIN_PERMISO`; clave sin el permiso de la ruta → 403 `SIN_PERMISO` con `detalles.permisoFaltante`.
- `ultimoUso` de la clave se guarda como mucho una vez por minuto, después de validarla y sin frenar la respuesta (`waitUntil` de Vercel).
- Los permisos los revisa un guard propio (`PermisosGuard`) y no `@nestjs/authorization`: para 6 permisos fijos basta, y no obliga a marcar todas las rutas del panel.
- El admin se crea con `npm run admin:crear`, que lee `ADMIN_EMAIL`, `ADMIN_NOMBRE` y `ADMIN_PASSWORD` (12+ caracteres) del `.env`; la contraseña se borra del `.env` después.
- Nunca se borra un proyecto ni una API key: se desactiva o se revoca, para conservar el historial. Revocar de nuevo una clave ya revocada no cambia su fecha.
- Máximo 20 API keys activas por proyecto (422 `LIMITE_CLAVES`). Un proyecto desactivado conserva sus claves, pero no funcionan mientras siga desactivado (lo revisa el guard del paso 5).
- Un id de la ruta que no es uuid responde 404, igual que uno que no existe.
- Crear, editar, desactivar un proyecto, cambiar el token del bot y crear o revocar claves quedan en los logs (`Auditoria`) con quién lo hizo, sin ningún secreto.
- Las API keys viajan en `Authorization: Bearer wk_...` (como Stripe o Resend) y no en `x-api-key`: así las valida el `ApiKeyProvider` oficial, que compara el hash en tiempo constante. Cambio acordado con Gemini en el paso 4.

## 8. Formato de errores

```json
{ "error": {
    "codigo": "VARIABLE_FALTANTE",
    "mensaje": "Falta la variable 'talla' de la plantilla 'orden_por_revisar'",
    "detalles": { "faltantes": ["talla"] },
    "correlationId": "7d2e..." } }
```

| HTTP | Código | Cuándo |
|---|---|---|
| 400 | `DATOS_INVALIDOS` | El cuerpo no cumple el formato |
| 401 | `NO_AUTENTICADO` | Falta el token o la API key, o no es válida |
| 403 | `SIN_PERMISO` | La API key no tiene ese permiso |
| 404 | `NO_ENCONTRADO` | No existe (o es de otro proyecto: nunca se revela) |
| 409 | `YA_EXISTE`, `IDEMPOTENCIA_CONFLICTO` | Alias, clave o email repetido; misma clave de idempotencia con otro contenido |
| 422 | `VARIABLE_FALTANTE`, `CONTACTO_SIN_TELEGRAM`, `CONTACTO_SIN_CORREO`, `PROYECTO_SIN_BOT`, `PLANTILLA_SIN_CANAL`, `ENLACE_INVALIDO`, `MENSAJE_DEMASIADO_LARGO`, `LIMITE_REINTENTOS`, `LIMITE_CLAVES` | Datos correctos pero no se puede hacer (enviar, reintentar, crear otra clave) |
| 429 | `DEMASIADAS_PETICIONES` | Se pasó un límite |
| 413 | `CUERPO_DEMASIADO_GRANDE` | El cuerpo JSON pasa de 256 KB |
| 500 | `ERROR_INTERNO` | Error inesperado: la respuesta es genérica y el detalle solo va al log, con el `correlationId` |
| 503 | `SERVICIO_NO_DISPONIBLE` | La base de datos u otra dependencia no responde (ej. `GET /salud`) |

- Toda respuesta de error usa este formato, también las rutas que no existen (`No existe la ruta GET /x`), el JSON mal formado y los 401/403/429 de los guards.
- En el código se lanza `ErrorApi(estado, codigo, mensaje, detalles?)`; las excepciones propias de Nest se traducen por su estado HTTP.
- Los errores de validación (400) traen `detalles.problemas`: una lista de `"campo: motivo"`.

## 9. Seguimiento y calidad

- **`x-correlation-id`:** la tienda lo manda, la API lo guarda en cada notificación, lo pone en sus logs y lo devuelve. Con un solo id se sigue un aviso desde la compra hasta Telegram. Se acepta si tiene de 1 a 128 caracteres `A-Z a-z 0-9 . _ -`; si falta o no cumple, la API genera un UUID. Siempre vuelve en la cabecera de la respuesta y en el cuerpo de los errores.
- **Logs en JSON** (nunca con datos personales completos ni secretos): una línea por petición con `correlationId`, método, ruta **sin query string**, estado y milisegundos; cada línea escrita durante una petición lleva su `correlationId` sola (AsyncLocalStorage). Se enmascaran a cualquier profundidad los campos `password`, `passwordHash`, `authorization`, `cookie`, `x-api-key`, `apiKey`, `token`, `telegramBotToken`, `secreto`, `telegramWebhookSecretoHash`, `email` y `telegramChatId`; un secreto nunca se escribe dentro del texto del mensaje.
- **Tests en GitHub Actions:** reglas unitarias, rutas principales, y tests específicos de idempotencia (dos peticiones iguales a la vez → un solo envío), de reclamo de reintentos (dos procesos a la vez → un solo envío) y de webhooks con proveedores simulados.
- **Migraciones** de base de datos aplicadas automáticamente al desplegar.

## 10. Tecnología y despliegue

| Parte | Elección |
|---|---|
| Lenguaje y framework | TypeScript + **NestJS** (módulos, validación, guards de permisos, Swagger casi automático) |
| Base de datos | PostgreSQL en **Neon** con **Prisma**, usando la URL con *pooler* (necesaria en serverless) |
| Correo | **Resend**, con dominio propio verificado (SPF y DKIM) |
| Reintentos programados | **Upstash QStash** (gratis: 1000 mensajes al día) |
| Límites | **Upstash Redis** |
| Barrido de seguridad | Cron diario de Vercel |
| Documentación | Swagger (OpenAPI) en `/docs`, con ejemplos en cada ruta |
| Despliegue | **Vercel** |
| Local | `docker-compose` con PostgreSQL; Telegram en modo *polling* (Telegram no puede llamar a `localhost`) |

### Estructura por módulos

```
src/
├── auth/            login, JWT, guard de API key, permisos
├── proyectos/       incluye API keys
├── contactos/       incluye vinculación por código
├── plantillas/      armado y escape de variables
├── envios/          idempotencia, validación, división en notificaciones
├── entregas/        envío, reclamo, reintentos (QStash), barrido
├── canales/
│   ├── telegram/    cliente de Telegram + webhook
│   └── correo/      envío con Resend
└── comun/           errores, cifrado, límites (Redis), correlation id, logs
```

Cada canal nuevo (WhatsApp, SMS) es una carpeta más dentro de `canales/`.

## 11. Fuera de la fase 1

- WhatsApp.
- Varios usuarios y roles en el panel de la API (por ahora un solo ADMIN).
- Envío de texto libre sin plantilla.
- Saber si el correo **llegó o rebotó** (webhooks de Resend).
- Aprobar o cancelar desde botones en Telegram; por ahora el aviso trae un enlace al panel de la tienda.
- Panel web visual de la API (por ahora se usa desde Swagger).

## 12. Decisiones pendientes (del dueño del proyecto)

1. ~~Nombre~~ **Decidido (2026-12-11): Wanakin**, repositorio `wanakin-api`. Las API keys empiezan con `wk_`.
2. ~~Despliegue~~ **Decidido (2026-12-11): Vercel + Upstash, gratis.** Es un proyecto de portafolio; Railway queda como alternativa si algún día hace falta un servidor siempre encendido.
3. ~~Dominio~~ **Decidido: `wanastreet.pe`** (el de la tienda). Se verifica en Resend y la API envía los correos de WanaStreet desde `avisos@wanastreet.pe`. Se compra al publicar la demo.

## 13. Orden de construcción (fase 1)

Propuesto por Gemini y ajustado por Claude (2026-12-11). Cada paso termina en algo que se puede probar.

| Paso | Qué se construye | Cómo se prueba |
|---|---|---|
| 1 ✅ | Base NestJS, `docker-compose` (PostgreSQL + Mailpit para ver correos en local), Prisma con Neon, Swagger, **y primer despliegue en Vercel** | `GET /salud` responde con la base conectada, en local y en la URL de Vercel |
| 2 ✅ | Formato de errores, `x-correlation-id`, logs en JSON sin secretos ni datos personales | Tests de respuestas 400, 404, 413, 500 y 503 con su `correlationId`; logs enmascarados |
| 3 ✅ | Usuario ADMIN por *seed*, login con JWT de 8 h, revisión de `activo` en cada petición | Tests: login, 401 con usuario desactivado, `GET /panel/auth/yo` |
| 4 ✅ | Proyectos y API keys `wk_` (hash), token del bot cifrado | Tests de cifrado; ninguna respuesta muestra secretos |
| 5 ✅ | Guard de API key, permisos por clave, proyecto activo, límites en Redis | Tests de 401, 403 y 429 |
| 6 ✅ | Contactos (paginados), códigos de vinculación, webhook de Telegram (*polling* en local) | Tests de código vencido o reusado, secreto inválido, 5 intentos por minuto |
| 7 ✅ | Plantillas, armado con escape, validación de enlaces `https://` | Tests de `VARIABLE_FALTANTE` y de `javascript:` bloqueado |
| 8 | `POST /v1/envios`: validación completa, Envío + notificaciones, idempotencia | Test: 2 peticiones iguales a la vez → 1 solo envío; 409 con otro contenido |
| 9 | Envío real por Telegram y Resend, errores temporales vs definitivos | Tests con proveedores simulados + prueba real a tu Telegram y tu correo |
| 10 | Reintentos con QStash, reclamo atómico, reintento manual, barrido diario | Test: 2 procesos reclaman la misma notificación → 1 solo envío; FALLIDA tras 5 intentos |
| 11 | Historial y estadísticas, GitHub Actions (lint + tests + migraciones) | CI en verde y un envío real desde la URL publicada |

**Ajuste de Claude:** el despliegue en Vercel va en el paso 1 y no al final, para descubrir desde el inicio cualquier problema propio de serverless (conexión a Neon, tiempo de arranque de NestJS) en vez de encontrarlo con todo ya construido.

En las pruebas automáticas, Redis, QStash, Resend y Telegram se reemplazan por versiones simuladas; los servicios reales solo se usan en las pruebas manuales y en producción.
