# Guía de uso de PlanSwap

[English](user-guide.md) · [简体中文](user-guide.zh-cn.md) · [繁體中文](user-guide.zh-tw.md) · **Español** · [日本語](user-guide.ja.md) · [한국어](user-guide.ko.md)

PlanSwap te permite mantener varias cuentas de Claude Code, Codex y la CLI de Antigravity (agy) con la sesión iniciada y elegir cuál usa tu editor o agy. Esta guía recorre los controles de la barra lateral, la configuración de cuentas, el cambio de cuenta, los límites de uso y el mantenimiento diario. Claude, Codex y agy se gestionan por separado: cambiar uno no cambia los demás.

Los nombres de botones de esta guía son los de la interfaz en español. Pasa el puntero sobre un icono para ver su nombre. El icono del libro en el pie, en la parte inferior del panel, abre esta guía.

## Contenido

- [Antes de empezar](#antes-de-empezar)
- [Orientarte en la barra lateral](#orientarte-en-la-barra-lateral)
- [Añadir una cuenta e iniciar sesión](#añadir-una-cuenta-e-iniciar-sesión)
- [Cambiar de cuenta de Claude](#cambiar-de-cuenta-de-claude)
- [Activar y cambiar cuentas de Codex](#activar-y-cambiar-cuentas-de-codex)
- [Cambiar las cuentas de la CLI de Antigravity (agy)](#cambiar-las-cuentas-de-la-cli-de-antigravity-agy)
- [Usar una tarjeta API](#usar-una-tarjeta-api)
- [Usar una tarjeta API de Claude](#usar-una-tarjeta-api-de-claude)
- [Elegir cuentas vinculadas o independientes](#elegir-cuentas-vinculadas-o-independientes)
- [Consultar y actualizar los límites de uso](#consultar-y-actualizar-los-límites-de-uso)
- [Renombrar o quitar cuentas](#renombrar-o-quitar-cuentas)
- [Usar las herramientas](#usar-las-herramientas)
- [Cambiar el idioma y los ajustes de visualización](#cambiar-el-idioma-y-los-ajustes-de-visualización)
- [Solucionar problemas comunes](#solucionar-problemas-comunes)
- [Desactivar el cambio de cuenta o desinstalar](#desactivar-el-cambio-de-cuenta-o-desinstalar)

Un icono de advertencia junto a una cuenta de Claude indica que se ha rechazado el acceso por suscripción. Pasa el cursor para ver los detalles o haz clic para comprobarlo de nuevo tras renovar o restaurar el acceso. El último plan identificado se atenúa, las barras de cuota anteriores se ocultan y la cuenta no se recomienda. Durante la comprobación aparece un indicador de carga. Si los datos de uso no están disponibles, PlanSwap puede enviar una solicitud mínima al modelo mediante la CLI, que puede consumir algo de cuota. Las cuentas confirmadas como no disponibles dejan de comprobarse automáticamente hasta una revisión manual o el reinicio de la extensión. Un fallo de red no indica que la suscripción haya caducado.

## Antes de empezar

Necesitas:

- Un editor compatible con VS Code 1.107+ (VS Code, Antigravity IDE o VSCodium). PlanSwap funciona en una ventana remota de WSL, en Windows nativo, en macOS, en un escritorio Linux local o en otra ventana remota.
- PlanSwap y la extensión oficial de Claude Code o de Codex (o ambas) instaladas donde se ejecuta esa ventana.
- Para iniciar sesión desde el terminal y consultar el uso, PlanSwap busca `claude` y `codex` en PATH, luego en `~/.local/bin` en Linux, WSL y macOS y, por último, en la extensión oficial correspondiente.
- Para cambiar de cuenta de Codex en WSL y Linux: Bash como shell de inicio de sesión; en macOS: zsh o bash.
- Para cambiar de cuenta de Codex en una ventana WSL de VS Code o VSCodium: la extensión que conecta la ventana lee el bloque de PlanSwap en el `server-env-setup` de ese editor antes de iniciar su servidor WSL. VS Code usa Remote - WSL de Microsoft; VSCodium necesita la extensión [wsl-remote](https://open-vsx.org/extension/n2ns/wsl-remote) (`n2ns.wsl-remote`).

Consulta las [instrucciones de instalación](../README.md#install) y los [editores compatibles](../README.md#supported-editors) para la configuración y el grado de prueba de cada editor.

## Orientarte en la barra lateral

Abre **PlanSwap** en la barra de actividad. Claude y Codex aparecen al detectar su CLI o extensión oficial. Para agy se busca la CLI. Las pestañas con cuentas guardadas se conservan al desinstalar la herramienta. La barra de estado refleja las pestañas visibles de Claude y Codex y tus ajustes.

Si no hay pestañas, elige **Instalar** para abrir las instrucciones oficiales. La detección se repite al volver al editor o al pulsar **Volver a detectar**.

- **Cuenta predeterminada:** tu configuración existente, normalmente `~/.claude` o `~/.codex`. En Windows, `~` es tu perfil de usuario de Windows; en WSL, tu directorio personal dentro de esa distribución. Si el editor ya define `CLAUDE_CONFIG_DIR`, el directorio predeterminado de Claude lo sigue.
- **Cuentas con nombre:** cuentas como `work` o `personal`, cada una en su propio directorio, por ejemplo `~/.claude-work` o `~/.codex-work`.
- **Directorio externo:** un directorio que el editor está usando y que no está en la lista de cuentas de PlanSwap. No se puede renombrar ni quitar en PlanSwap.
- **Primera fila resaltada:** la cuenta actual. En Codex es la cuenta en vigor en esta ventana, que puede ser distinta de una cuenta que seleccionaste y que espera un reinicio.
- **Orden de las tarjetas:** arrastra cualquier otra tarjeta hacia arriba o hacia abajo para cambiar el orden, o pulsa Alt+Arriba / Alt+Abajo mientras la tarjeta tiene el foco. La cuenta actual siempre queda primera. El orden se conserva para todos los editores de la misma máquina o distribución de WSL, y los selectores de cuenta de la paleta de comandos también lo usan.
- **Insignia de enlace:** una cuenta vinculada, que usa los ajustes, reglas, Skills, historial y sesiones de la cuenta predeterminada. Su inicio de sesión sigue siendo independiente.

Términos usados en esta guía:

- *Iniciar sesión* y el botón **Acceder** significan lo mismo; una fila sin sesión iniciada muestra **Sin sesión**.
- *Vinculada* es el modo que la interfaz indica con la insignia de enlace. El comando **Compartir con la cuenta predeterminada** convierte una cuenta independiente en vinculada.
- En Codex, la cuenta *efectiva* es la que usa esta ventana ahora; la cuenta *seleccionada* es la que usará después del próximo reinicio.

Cada tarjeta muestra el nombre visible de la cuenta y su estado de sesión, además de su correo, plan y límites de uso cuando se conocen. Pasa el puntero sobre el avatar para ver su directorio. Pasa el puntero sobre la tarjeta o usa Tab para enfocarla y ver más acciones, como quitar la cuenta.

Hay dos tipos de botones de actualizar:

- El botón de actualizar de la barra de título del panel vuelve a examinar ambas listas de cuentas y recarga la información de sesión.
- Los iconos junto a **Todas las cuentas** consultan los límites de uso. Consulta [Consultar y actualizar los límites de uso](#consultar-y-actualizar-los-límites-de-uso).

El pie, en la parte inferior del panel, sigue visible en todas las pestañas. Sus botones muestran las versiones, abren esta guía, recargan la ventana, reinician el Extension Host y abren el repositorio de GitHub. A la derecha aparece la versión de PlanSwap instalada.

## Añadir una cuenta e iniciar sesión

En Codex, [activa el cambio de cuenta](#activar-y-cambiar-cuentas-de-codex) primero.

1. En la pestaña correspondiente, haz clic en **+** (**Añadir cuenta**) junto a **Todas las cuentas**.
2. Escribe un nombre, como `work`. Reglas para los nombres:
   - Usa letras, dígitos, guiones bajos o guiones.
   - `default` está reservado.
   - Un nombre no puede coincidir, sin distinguir mayúsculas y minúsculas, con el nombre o el nombre visible de otra cuenta de la misma pestaña.
3. Deja seleccionada **Vinculada a la cuenta predeterminada (recomendada)** para seguir con el mismo trabajo con otra cuenta: la configuración, el historial y las sesiones se comparten, y solo el inicio de sesión es independiente. Elige **Independiente** para separar el trabajo de lo personal, empezando con una copia de la configuración actual. Lee los [modos de cuenta](#elegir-cuentas-vinculadas-o-independientes) antes de elegir.
4. Haz clic en la marca de verificación (**Añadir**) o pulsa Enter. Para cancelar, haz clic en **×** (**Cancelar**), donde estaba **+**, o pulsa Esc. PlanSwap crea el directorio de la cuenta, o reutiliza un directorio existente con ese nombre. Si informa de archivos que no pudo vincular o copiar, lee la lista: esos archivos se quedan como están.
5. Haz clic en **Acceder** en la nueva fila. Se abre un terminal; completa allí la configuración inicial y el inicio de sesión del cliente oficial. En Claude también puedes cambiar a la cuenta e iniciar sesión desde el panel de Claude Code.
6. Si la fila sigue mostrando **Sin sesión**, haz clic en el botón de actualizar de la barra de título del panel. Cerrar el terminal de PlanSwap también actualiza la lista.

Añadir una cuenta o iniciar sesión en ella no hace que el editor la use; cambia a ella cuando estés listo. Tus otras cuentas siguen con la sesión iniciada, así que no hace falta cerrar sesión en ellas antes. Cerrar sesión en un terminal termina la sesión de esa cuenta concreta. El nombre y el ajuste de recomendación de una cuenta van con su carpeta: si inicias sesión en ella con otra cuenta, cámbiale el nombre o vuelve a pulsar su bombilla si hace falta.

En una cuenta con sesión iniciada, el icono de terminal abre la CLI oficial con la cuenta de esa fila, sin cambiar la cuenta del editor. Las pestañas de terminal se llaman `Claude (<label>)` o `Codex (<label>)`.

## Cambiar de cuenta de Claude

1. Haz clic en el icono de flecha **Cambiar a esta cuenta** de una fila que no sea la actual. También puedes hacer doble clic en la tarjeta, o enfocarla con Tab y pulsar Enter.
2. Confirma con **Cambiar**. Las sesiones nuevas de Claude usan la cuenta seleccionada. Con `planswap.claude.confirmSwitch` desactivado, el cambio se hace sin este cuadro de diálogo.
3. Haz clic en **Recargar ventana** en el aviso para pasar los paneles de Claude abiertos a la nueva cuenta. Las sesiones existentes conservan la cuenta anterior hasta que recargues.

El comando **Cuenta de Claude: Cambiar de cuenta** (Claude Account: Switch Account) de la paleta de comandos muestra un selector de cuentas y cambia sin el diálogo de confirmación.

Cambiar de cuenta modifica un ajuste del editor compartido por las demás ventanas del mismo equipo, así que esas ventanas también cambian. Recarga cada ventana cuyas sesiones de Claude abiertas deban usar la nueva cuenta.

### Cambiar cuentas Claude desde un comando

Usa `<scheme>://n2ns.planswap/switch?account=<name>`. El esquema depende del editor: `vscode` para VS Code y `vscodium` para VSCodium. Sustituye `work` por un nombre de cuenta registrado, no su alias visible; no se distinguen mayúsculas y minúsculas. Usa `default` para volver a la cuenta predeterminada. La carpeta debe existir.

Enfoca primero la ventana WSL de destino. Las solicitudes usan `target=wsl` por defecto; una ventana local de Windows las rechaza. `distro=Ubuntu_26` exige además ese nombre exacto de distribución: comprueba la ventana receptora, no elige ni abre otra. Para cambiar cuentas locales de Windows, indica `target=windows` y omite `distro`. Esta entrada URI no admite otros entornos remotos, Linux local ni macOS.

Desde el símbolo del sistema de Windows (`cmd`):

```bat
code.cmd --open-url "vscode://n2ns.planswap/switch?account=work&distro=Ubuntu_26&reload=1"
codium.cmd --open-url "vscodium://n2ns.planswap/switch?account=work&distro=Ubuntu_26&reload=1"
```

Desde Bash en WSL (cambia el esquema para VSCodium):

```bash
cmd.exe /c 'start "" "vscode://n2ns.planswap/switch?account=work&distro=Ubuntu_26&reload=1"'
cmd.exe /c 'start "" "vscode://n2ns.planswap/switch?account=default&distro=Ubuntu_26&reload=1"'
```

Encierra toda la URL entre comillas dobles: un `&` sin comillas separa comandos en `cmd` y corta el URI. En un argumento sin comillas, escapa cada separador como `^&`; no añadas esos caracteres a una URL entre comillas. El ejemplo WSL usa comillas simples de Bash para conservar las comillas de `cmd`; `start` necesita el título vacío `""`. Usa este lanzador de Windows desde WSL; `code --open-url` y `explorer.exe` en WSL no entregan este URI.

`reload=1` recarga la ventana solo tras un cambio correcto. Omítelo para conservar la ventana; las nuevas sesiones Claude usarán la cuenta elegida. Las sesiones existentes mantienen su cuenta hasta ser reemplazadas. No aparece la confirmación de PlanSwap, aunque esté activada para la barra lateral. El editor puede pedir permiso la primera vez que la extensión abre un URI; marca la opción de no volver a preguntar para esta extensión para evitar futuros avisos del editor.

Solo se aceptan `account`, `reload`, `target` y `distro`, una vez cada uno. `account` es obligatorio y `reload`, si aparece, debe ser `1`. Las cuentas desconocidas, carpetas ausentes, destinos o distribuciones incorrectos y parámetros no válidos muestran un error sin cambiar ni recargar. La entrega del URI no confirma el éxito por línea de comandos: consulta la notificación del editor si la cuenta no cambia.

## Activar y cambiar cuentas de Codex

### Activar una vez

Abre la pestaña **Codex** y haz clic en **Activar cambio de cuenta de Codex**. Revisa y confirma los cambios que propone:

- **WSL, Linux local y otras ventanas remotas:** PlanSwap añade bloques delimitados a `~/.profile` y `~/.bashrc` y comprueba que un shell de inicio de sesión de Bash recoge la cuenta seleccionada. Si informa de una asignación de `CODEX_HOME` o una configuración de shell en conflicto, corrige lo que indica y vuelve a intentarlo. En una ventana WSL de VS Code o VSCodium, el primer cambio de cuenta añade además un bloque delimitado al `~/.vscode-server/server-env-setup` o `~/.vscodium-server/server-env-setup` de ese editor, que su servidor WSL lee antes de iniciarse.
- **Windows nativo:** PlanSwap gestiona tu variable de entorno de usuario `CODEX_HOME`. Si tú mismo definiste `CODEX_HOME` con otro valor, se rechaza la activación. Si ya apunta a un directorio de cuenta de PlanSwap (`~/.codex-<name>`), PlanSwap pasa a gestionarla.
- **macOS:** PlanSwap añade un bloque delimitado al archivo de inicio de tu shell de inicio de sesión (`~/.zshenv` en zsh; en bash, `~/.bash_profile` o el archivo de inicio de sesión que ya uses) y comprueba que el shell de inicio de sesión recoge la cuenta seleccionada. No se admiten otros shells de inicio de sesión. Si indica una asignación de `CODEX_HOME` en conflicto, corrige lo que señala y vuelve a intentarlo.

Si la extensión de Codex de Windows está configurada para ejecutarse dentro de WSL, gestiona sus cuentas desde una ventana de WSL, o desactiva `chatgpt.runCodexInWindowsSubsystemForLinux` antes de gestionar cuentas de Windows. El aviso de la barra lateral y la advertencia ofrecen **Abrir el ajuste**, que abre el editor de ajustes en ese ajuste; PlanSwap no lo cambia por ti.

### Seleccionar una cuenta y aplicarla

1. Añade la cuenta que quieras e inicia sesión en ella.
2. Guarda tu trabajo y haz clic en su icono de flecha **Cambiar a esta cuenta**.
3. Lee la confirmación y sigue las instrucciones de reinicio para tu editor.

| Entorno | Cómo se aplica la selección |
| --- | --- |
| Antigravity o VSCodium en WSL | Confirma con **Cambiar y reiniciar**. PlanSwap reinicia el servidor WSL del editor; haz clic en **Recargar ventana** en cada ventana desconectada. Si el reinicio automático no es posible, sigue las instrucciones manuales que se muestran. |
| VS Code en WSL | Confirma con **Guardar selección**. Cierra todas las ventanas de VS Code conectadas a esa distribución, espera unos segundos y vuelve a abrirlas. |
| Otros editores en WSL | Confirma con **Guardar selección** y sigue las instrucciones de reinicio manual del diálogo. |
| Windows nativo | Confirma con **Guardar selección**, cierra por completo el editor y vuelve a abrirlo desde el menú Inicio o la barra de tareas. Un terminal abierto antes del cambio sigue teniendo la cuenta anterior. |
| macOS | Confirma con **Guardar selección**, cierra por completo el editor (⌘Q) y vuelve a abrirlo desde el Dock, Launchpad o Finder. Un terminal abierto antes del cambio sigue teniendo la cuenta anterior, igual que un editor iniciado desde él. |
| Linux local u otra ventana remota | Confirma con **Guardar selección**. Después sigue el diálogo: reinicia el editor, o el servidor remoto, para que arranque con el `CODEX_HOME` seleccionado. |

En WSL, VS Code y VSCodium guardan cada uno su propia selección para la misma distribución: cambiar de cuenta en un editor no cambia la cuenta del otro, y sus terminales integrados siguen a su editor. Antigravity y los terminales abiertos fuera de un editor usan la selección compartida, que solo cambia al cambiar de cuenta en Antigravity o en un editor no reconocido.

Reiniciar un servidor WSL desconecta sus ventanas del editor y cierra sus terminales integrados y sesiones de CLI. **Recargar ventana** o **Reiniciar Extension Host** por sí solos no aplican una selección de cuenta de Codex.

Hasta que se complete el reinicio, un aviso indica la cuenta seleccionada, y la fila resaltada sigue siendo la cuenta en vigor en esta ventana. Para volver a ver los pasos de reinicio, ejecuta **Aplicar cuenta de Codex: reiniciar o ver instrucciones** (Apply Codex Account: Restart or Show Instructions) desde la paleta de comandos (en la categoría **Cuenta de Codex**).

¿Cambiaste de idea antes de reiniciar? Haz clic en el icono de flecha de la fila resaltada (efectiva). Esto cancela la selección pendiente; no hace falta reiniciar.

## Cambiar las cuentas de la CLI de Antigravity (agy)

La pestaña **agy** aparece cuando la CLI de Antigravity (`agy`) está instalada donde se ejecuta el editor (en `PATH`, o en `~/.local/bin/agy` en Linux y WSL). agy mantiene una sola sesión de Google a la vez; PlanSwap guarda una copia de cada cuenta con la que agy inicia sesión y vuelve a poner la que elijas. No cambia la sesión del IDE de escritorio de Antigravity, y en una ventana WSL solo cambia el agy de WSL.

1. Inicia sesión en agy como siempre. La cuenta aparece en la pestaña **agy** como cuenta actual.
2. Para añadir otra cuenta, haz clic en **+** y luego en **Abrir agy**. En agy, ejecuta `/logout`, luego `/login`, e inicia sesión con la otra cuenta de Google. PlanSwap la guarda y la cuenta anterior sigue en la lista.
3. Para cambiar, haz clic en el botón de cambiar de una tarjeta, haz doble clic en ella o ejecuta **Cambiar de cuenta de Antigravity** (en **Cuenta de Antigravity** de la paleta de comandos). No hay confirmación. Las sesiones de agy que inicies después usan esa cuenta; las que ya están en marcha conservan la suya hasta que las reinicies.

Si faltan los datos del plan al iniciar sesión, PlanSwap los consulta en una sesión oculta de agy al actualizar el uso. Cada tarjeta conserva el último plan verificado. Cambia a cada cuenta para consultarlo por primera vez.

La tarjeta de la cuenta actual muestra los límites de uso de cada grupo de modelos (5 h y 7 días) según el `/usage` de agy. Actualízalos con el botón de actualizar o con **Actualizar límites de uso de Antigravity**. Las demás tarjetas conservan sus últimos valores y muestran cuándo se consultaron. Solo la tarjeta actual tiene botón de terminal y no se puede quitar; quitar otra tarjeta solo borra la copia de su sesión que guarda PlanSwap.

En **Herramientas**, **Reglas** muestra los archivos de reglas globales de agy que existen (`~/.gemini/GEMINI.md`, `~/.gemini/AGENTS.md`, los mismos dos en `~/.gemini/config/` y los archivos `.md` de `~/.gemini/config/rules/`) y abre el que elijas; si no hay ninguno, ofrece crear `~/.gemini/GEMINI.md`. **Ajustes de agy** abre `~/.gemini/antigravity-cli/settings.json` (y ofrece crearlo si falta), y **Actualizar CLI** ejecuta `agy update` en un terminal.

Si PlanSwap no puede saber con qué cuenta de Google tiene la sesión iniciada agy, la pestaña muestra un aviso y el cambio se desactiva para no perder esa sesión; vuelve a iniciar sesión en agy (`/logout` y luego `/login`). En Linux, si agy guarda su sesión en el llavero del sistema, o PlanSwap no puede descartarlo, no se puede cambiar.

## Usar una tarjeta API

Una tarjeta API permite que la extensión oficial de Codex y la CLI usen otro servicio de IA en lugar de un inicio de sesión de ChatGPT: DeepSeek, OpenRouter, Z.ai, Kimi, xAI, Ollama o LM Studio en este equipo, o cualquier endpoint personalizado que ofrezca la API Responses de OpenAI. Codex solo admite la API Responses, por lo que no se pueden usar servicios que solo ofrecen Chat Completions.

En el formulario de Codex, elige **Servicio de API**, introduce un nombre nuevo y elige el modo vinculado o independiente. Todo se hace en la barra lateral:

1. Elige el servicio en la lista. Con **Endpoint personalizado**, introduce la dirección, como `https://gateway.example.com/v1`. Las direcciones deben empezar por `https://`; `http://` solo se acepta para este equipo (`localhost`).
2. Introduce la clave API en el campo de clave (muestra puntos). Es obligatoria para DeepSeek, OpenRouter, Z.ai, Kimi y xAI; para Ollama, LM Studio y endpoints personalizados puedes dejarla vacía si el endpoint no la necesita.
3. Elige el modelo. La lista está lista al momento para DeepSeek, para OpenRouter (PlanSwap mantiene su lista pública al día en segundo plano tras abrir el editor) y para Ollama y LM Studio si están en marcha. Para Kimi, xAI y Z.ai se carga en cuanto dejas de escribir la clave y se guarda para la próxima vez; la de un endpoint personalizado se carga en cuanto dejas de escribir su dirección o clave. Se elige el primer modelo; puedes elegir otro. Elige un modelo de la lista (escribe para filtrarla). Si la carga falla, el motivo aparece debajo; corrígelo y la lista se vuelve a cargar, o pulsa **Cargar modelos** para reintentar. Si el endpoint no ofrece lista de modelos, puedes escribir entonces el ID del modelo en la lista y elegir la entrada `Add "…"`.
4. Pulsa la marca de verificación (**Añadir**). Para cancelar, cierra el formulario con **×**.

Requiere un directorio nuevo; una cuenta de suscripción existente no se convierte. No se necesitan credenciales de suscripción de Claude ni de ChatGPT.

La tarjeta muestra el servicio, el modelo configurado, el host del endpoint (salvo en DeepSeek) y si la configuración está completa. Es una comprobación local, no una prueba de conexión. Pulsa **Editar configuración de API** (el engranaje) para editar en la tarjeta: el endpoint (salvo en DeepSeek), una clave nueva (déjala vacía para conservar la guardada) y el modelo, cuya lista se carga al momento con la clave guardada. Pulsa **Guardar**. Si cambia el endpoint y deja vacío el campo de la clave, se conserva la clave guardada y se envía al nuevo endpoint; el formulario lo indica y puede introducir otra clave en su lugar. También puede elegir otro servicio en la lista de servicios de la tarjeta. La clave guardada no pasa a otro servicio: introduzca la clave del nuevo servicio, o deje el campo vacío para un servicio que no la necesite, como un servidor local. Antes de cambiar, haga clic en el botón del ojo al final del campo de la clave para mostrar la clave guardada y cópiela si la necesitará de nuevo; es posible que las sesiones iniciadas con el servicio anterior no puedan continuar con el nuevo. Al editar se conservan los ajustes que Codex añade al archivo por su cuenta; los cambios no compatibles en el proveedor, la autenticación o las líneas del modelo y la clave se conservan y se notifican, sin sobrescribirlos. Una configuración ausente o inválida impide cambiar a la tarjeta o abrir su terminal. Los servicios distintos de DeepSeek no tienen catálogo de modelos en la tarjeta, así que Codex arranca con un aviso de modelo desconocido y usa ajustes de modelo predeterminados.

La acción de terminal inicia Codex con el directorio de esta tarjeta sin el flujo de inicio de sesión de ChatGPT. El cambio usa el procedimiento existente de confirmación y reinicio de Codex. Crear o editar una tarjeta no cambia de cuenta, no reinicia ventanas ni cambia el modelo de una conversación activa. Selecciona tu cuenta anterior para volver a su configuración de suscripción. Las tarjetas API no tienen actualización de cuota de suscripción ni recomendación basada en cuota.

La clave se guarda en texto plano en el `config.toml` propio de esta tarjeta, nunca en la barra lateral ni en el estado de PlanSwap, y solo se envía al endpoint de la tarjeta. Incluso en modo vinculado, la configuración del proveedor, la clave y el catálogo de modelos siguen independientes. Solo se copian una vez los ajustes escalares compatibles de aprobación y sandbox de la configuración predeterminada; no se importan definiciones MCP ni la confianza de proyectos, y los cambios posteriores en la configuración predeterminada no se sincronizan. Las demás instrucciones, habilidades e historial permitidos siguen el modo de uso compartido elegido. Puede que el historial compartido no se pueda reanudar entre proveedores; reanudarlo con un servicio de API puede enviarle ese contexto. Consulta [Privacidad](privacy.md).

Las ventanas del mismo editor en una distribución WSL comparten la selección de Codex; estas tarjetas no aíslan el backend por ventana de proyecto. VS Code y VSCodium mantienen sus selecciones separadas. Windows nativo sigue requiriendo reiniciar el editor por completo. La aceptación pendiente con clientes reales figura en [TODO](../TODO.md).

## Usar una tarjeta API de Claude

Una tarjeta API de Claude permite que la extensión oficial de Claude Code y la CLI usen otro servicio de IA en lugar de un inicio de sesión de Claude: DeepSeek, Kimi, OpenRouter, Z.ai, Ollama en este equipo, o cualquier endpoint personalizado que ofrezca la API Messages de Anthropic. El servicio debe ofrecer un endpoint compatible con Anthropic; uno que solo ofrece la API de OpenAI no se puede usar directamente.

En el formulario de Claude, elige **Servicio de API**, introduce un nombre nuevo y elige el modo vinculado o independiente. Todo se hace en la barra lateral:

1. Elige el servicio en la lista. Con **Endpoint personalizado**, introduce la dirección que Claude Code debe usar en lugar de la de Anthropic, como `https://gateway.example.com` (Claude Code añade `/v1/messages` por su cuenta). Las direcciones deben empezar por `https://`; `http://` solo se acepta para este equipo (`localhost`).
2. Introduce la clave API en el campo de clave (muestra puntos). Es obligatoria para DeepSeek, Kimi, OpenRouter y Z.ai; para Ollama y endpoints personalizados puedes dejarla vacía si el endpoint no la necesita.
3. Elige el modelo. DeepSeek muestra sus dos modelos al momento, y también OpenRouter y Ollama (si está en marcha), cuyas listas PlanSwap mantiene al día en segundo plano tras abrir el editor. Para Kimi y Z.ai la lista se carga en cuanto dejas de escribir la clave y se guarda para la próxima vez; la de un endpoint personalizado se carga en cuanto dejas de escribir su dirección o clave. Si la carga falla, el motivo aparece debajo; corrígelo y la lista se vuelve a cargar, o pulsa **Cargar modelos** para reintentar. Si el endpoint no ofrece lista de modelos, puedes escribir entonces el ID del modelo en la lista y elegir la entrada `Add "…"`.
4. Pulsa la marca de verificación (**Añadir**). Para cancelar, cierra el formulario con **×**.

Requiere un directorio nuevo; una cuenta de Claude existente no se convierte. No se necesita una suscripción de Claude.

La tarjeta muestra el servicio, el modelo, el host del endpoint y si la configuración está completa. Es una comprobación local, no una prueba de conexión. Pulsa **Editar configuración de API** (el engranaje) para cambiar el endpoint, introducir una clave nueva (déjala vacía para conservar la guardada) o elegir otro modelo, y después pulsa **Guardar**. Si cambia el endpoint y deja vacío el campo de la clave, se conserva la clave guardada y se envía al nuevo endpoint; el formulario lo indica y puede introducir otra clave en su lugar. También puede elegir otro servicio en la lista de servicios de la tarjeta. La clave guardada no pasa a otro servicio: introduzca la clave del nuevo servicio, o deje el campo vacío para un servicio que no la necesite, como un servidor local. Antes de cambiar, haga clic en el botón del ojo al final del campo de la clave para mostrar la clave guardada y cópiela si la necesitará de nuevo; es posible que las sesiones iniciadas con el servicio anterior no puedan continuar con el nuevo. Al editar se conservan los ajustes que Claude Code añade por su cuenta al `settings.json` de la tarjeta.

Cambia a la tarjeta como a cualquier cuenta de Claude y recarga la ventana: las nuevas sesiones de Claude usan entonces el servicio y el modelo sin pantalla de inicio de sesión, y lo mismo hace el terminal de la tarjeta. El modelo se usa para todas las elecciones de modelo de Claude Code, incluidas las tareas en segundo plano y los subagentes. Crear o editar una tarjeta no cambia de cuenta. Vuelve a una cuenta de suscripción para usar Claude de nuevo. Las tarjetas API de Claude no tienen barras de uso, actualización de uso ni recomendación, y las funciones que necesitan una cuenta de claude.ai, como el dictado por voz, no están disponibles mientras una tarjeta es la actual.

La clave se guarda en texto plano en el `settings.json` propio de la tarjeta (como `ANTHROPIC_AUTH_TOKEN`), nunca en los ajustes del editor ni en el estado de PlanSwap, y solo se envía al endpoint de la tarjeta. Incluso en modo vinculado, el `settings.json` de la tarjeta sigue siendo propio, así que los cambios posteriores en tus ajustes predeterminados de Claude Code no le llegan; el resto del contenido vinculado (historial, instrucciones, habilidades) sigue el modo elegido. Reanudar una conversación vinculada en una tarjeta envía esa conversación al servicio de la tarjeta. Anthropic no da soporte a Claude Code con modelos que no son de Claude, así que algunas funciones pueden no funcionar con todos los servicios. Consulta [Privacidad](privacy.md).

## Elegir cuentas vinculadas o independientes

| Contenido | Cuenta vinculada | Cuenta independiente |
| --- | --- | --- |
| Ajustes, reglas y Skills | Usa los de la cuenta predeterminada | Empieza con una copia; los cambios posteriores son independientes |
| Historial de prompts y sesiones | Usa los de la cuenta predeterminada | Tiene los suyos |
| Inicio de sesión | Independiente | Independiente |
| Memories de Codex | Independientes | Independientes |
| Bases de datos de conversaciones de Codex | Compartidas en WSL y en Linux; independientes en Windows nativo | Independientes |

Vincular no garantiza que otra cuenta pueda reanudar una sesión, sobre todo entre organizaciones de ChatGPT distintas. No abras la misma sesión desde dos cuentas a la vez.

Algunos ajustes nunca se vinculan. Claude: un `settings.json` que aporta o restringe un inicio de sesión (por ejemplo, una clave de API, un asistente de clave de API o un método de inicio de sesión forzado) no se vincula; la cuenta recibe su propia copia sin ese ajuste (en el caso de una clave de API o un asistente de clave de API, también sin la dirección del servicio y el modelo configurados para ella), que ya no sigue los cambios posteriores. Codex: un `config.toml` que define `forced_login_method` o `forced_chatgpt_workspace_id` (que cerrarían la sesión de las cuentas que inician sesión de otra forma) o un valor no admitido de `sqlite_home` no se vincula, y la cuenta funciona con los ajustes integrados de Codex hasta que quites ese ajuste y uses **Revincular**. El mensaje de resultado nombra el archivo y, en Codex, el ajuste. Se permite `sqlite_home = "."` en una sola línea (o un equivalente formado solo por componentes `.`, como `"./"`): cada cuenta usa su propio directorio como base de las rutas SQLite, manteniendo las reglas existentes para compartir bases de datos. Los demás valores siguen sin admitirse; quita el ajuste o usa `"."` y después **Revincular**.

Las cuentas de Claude vinculadas también comparten con la cuenta predeterminada los servidores MCP, los ajustes por proyecto como la confianza y las autorizaciones de servidores MCP (por ejemplo, una autorización de Stripe o Notion). Cada vez que cambias de cuenta, la cuenta que dejas y la que abres se sincronizan con la cuenta predeterminada en ambos sentidos, así que un servidor que añades, cambias o eliminas en cualquier cuenta vinculada, o directamente en la cuenta predeterminada (por ejemplo, con `claude mcp add` en una terminal fuera de PlanSwap), llega a todas las cuentas vinculadas, y un servidor MCP autorizado en una cuenta funciona en las demás. Si ambos lados cambiaron el mismo servidor o ajuste desde la última sincronización, gana la versión de la cuenta. Borrar una autorización MCP en una cuenta no la elimina de las demás, y el siguiente cambio de cuenta la recupera. Tu inicio de sesión de Claude sigue siendo propio de cada cuenta. Cuando la cuenta tiene la sesión iniciada, PlanSwap también copia el estado de configuración inicial de la cuenta predeterminada, para que Claude Code no repita su configuración inicial. Si una sincronización falla, el cambio de cuenta se cancela y el mensaje indica el motivo. **Revincular** también informa de lo que le falta a la cuenta en uso respecto a la cuenta predeterminada; las sesiones que ya están en marcha solo reciben un cambio cuando inicias una nueva.

### Cambiar el modo de una cuenta existente

Antes de convertir una cuenta:

1. Cambia a otra cuenta. En Codex, completa el reinicio para que la cuenta no sea ni la efectiva ni la seleccionada.
2. Cierra sus sesiones y sus pestañas de terminal de PlanSwap.

Después:

- **Vincular a la cuenta predeterminada:** haz clic en el icono de enlace de la fila de una cuenta con nombre independiente, o ejecuta el comando **Compartir con la cuenta predeterminada** del producto. Los ajustes y el historial propios de la cuenta se mueven a la cuenta predeterminada. Los archivos que difieren de los de la cuenta predeterminada se conservan uno junto al otro para que los fusiones a mano, y el resultado los enumera.
- **Desvincular de la cuenta predeterminada:** haz clic en el icono de desconexión de una fila con nombre vinculada. La cuenta recibe su propia copia de la configuración predeterminada y conserva su inicio de sesión y los archivos que no estaban vinculados. El historial y las sesiones permanecen en la cuenta predeterminada y no se copian de vuelta. Desvincular no deshace la fusión hecha al vincular la cuenta.
- **Revincular:** haz clic en **Revincular** en **Herramientas** después de cambiar la configuración de la cuenta predeterminada, o cuando haya que reparar enlaces. Primero revisa todas las cuentas vinculadas de esa pestaña sin cambiar nada. Si todo está bien, lo indica y enumera lo que se mantiene como está a propósito o por ser de la cuenta, como un enlace que apuntaste a otro sitio o un archivo propio de la cuenta. Si no, una sola notificación enumera los problemas de cada cuenta, como enlaces que faltan o una cuenta en uso. Haz clic en **Reparar** para resolver lo que se pueda; no se sobrescribe nada de la cuenta predeterminada. En Claude, la revisión también busca servidores MCP, proyectos de confianza y autorizaciones MCP que la cuenta predeterminada obtuvo y que le faltan a una cuenta vinculada, incluida la que está en uso, y **Reparar** los añade. En Claude, Reparar solo modifica las cuentas y entradas enumeradas en esa notificación y conserva lo que una cuenta cambió por su cuenta. La ausencia de destinos opcionales como `tasks` y `uploads` no se considera un fallo; se preparan al añadir una cuenta o cambiar a ella. El directorio antiguo `todos` ya no se comprueba ni se crea, y se conservan los datos existentes. Crear un destino de historial vacío no recupera su contenido anterior. Claude también mantiene como notas los directorios de historial propios de la cuenta cuando falta el destino predeterminado que no utilizan, e ignora las copias de seguridad de instalación de plugins que ya han caducado de forma normal. En Codex, la ausencia del directorio opcional `themes` no genera un aviso de reparación; los temas existentes siguen necesitando un enlace válido.
- **Revisión automática:** PlanSwap hace la misma revisión en segundo plano al iniciar el editor y al volver a su ventana (como mucho cada 10 minutos). Solo muestra la notificación cuando **Reparar** puede resolver algo; una cuenta en uso, un enlace que apuntaste a otro sitio o un proyecto de confianza solo en la cuenta predeterminada solo se enumeran al hacer clic en **Revincular**; al cambiar a la cuenta, esa confianza se copia de todos modos. Solo hace una cosa por su cuenta: si la cuenta predeterminada tiene servidores MCP que le faltan a una cuenta vinculada de Claude, incluida la que está en uso, los añade a esa cuenta y te dice cuáles. Nunca quita ni cambia un servidor que la cuenta ya tiene, nunca cambia la cuenta predeterminada y no vuelve a añadir un servidor que quitaste de la cuenta. Abre una conversación nueva de Claude para usarlos. Todo lo demás espera a **Reparar**. Los mismos problemas se muestran una sola vez, aunque haya varias ventanas del editor abiertas, y de nuevo al cabo de un día si siguen ahí.

### Vincular en Windows

- Los directorios vinculados usan uniones de directorio (junctions), que funcionan sin permisos adicionales.
- Vincular archivos sueltos requiere el Modo de desarrollador de Windows o ejecutar el editor como administrador. Sin ello, PlanSwap ofrece copiar una vez los archivos de configuración pequeños; los cambios posteriores en esas copias son independientes.
- Para vincularlos correctamente más adelante, elige **Abrir configuración para desarrolladores**, activa el Modo de desarrollador y haz clic en **Revincular**. Crea los enlaces que faltan y convierte en enlaces las copias sin cambios.
- Si el terminal de PlanSwap de la cuenta se abre mientras PlanSwap pregunta por la copia, la conversión se detiene sin cambiar nada. Cierra el terminal y vuelve a intentarlo.
- Las bases de datos de conversaciones de Codex (`*.sqlite`) nunca se vinculan en Windows, porque allí SQLite puede perder datos escritos a través de un enlace. Cada cuenta conserva las suyas, mientras que las sesiones, el historial y la configuración se siguen compartiendo.
- En Windows, PlanSwap no puede saber a qué cuenta pertenece un proceso de Claude o Codex en ejecución. Cierra las sesiones de la cuenta y sus pestañas de terminal de PlanSwap antes de vincularla, desvincularla o quitarla, aunque la CLI ya haya terminado.

### Cuentas vinculadas en macOS

- Claude Code guarda los inicios de sesión de cada cuenta, incluidos los de servidores MCP con OAuth, en el llavero de macOS, así que las cuentas de Claude vinculadas no comparten los inicios de sesión de servidores MCP: inicia sesión en cada uno de esos servidores una vez en cada cuenta.
- Como en Windows, PlanSwap no puede saber a qué cuenta pertenece un proceso de Claude o Codex en ejecución. Cierra las sesiones de la cuenta y sus pestañas de terminal de PlanSwap antes de vincularla, desvincularla o quitarla.

## Consultar y actualizar los límites de uso

Las barras de uso y los porcentajes muestran lo que **queda**; pon `planswap.usageDisplay` en `used` en los [ajustes](#cambiar-el-idioma-y-los-ajustes-de-visualización) para que muestren lo que se ha usado. La duración junto a cada límite, como `2d 5h`, es el tiempo hasta que se restablece. Pasa el puntero sobre una barra para ver ambos valores, por ejemplo `97% restante (3% usado)`. Una barra se vuelve amarilla cuando queda un 30 % o menos y roja con un 10 % o menos, también cuando muestra lo usado; puedes cambiar estos niveles con `planswap.usageWarningThreshold` y `planswap.usageErrorThreshold`. Un límite agotado muestra su porcentaje y su hora de restablecimiento en rojo. Si no hay línea de uso, es que aún no hay datos, no que el uso sea cero ni que la cuota sea ilimitada.

Las consultas de uso requieren un inicio de sesión con suscripción de Claude, o un inicio de sesión de ChatGPT en Codex (no el modo de clave de API). Ejecutan la CLI oficial.

### Actualizar desde la barra lateral

Los iconos junto a **Todas las cuentas**:

- **Actualizar los límites de uso de la cuenta actual** (icono de actualizar): consulta la cuenta actual de Claude, o la cuenta efectiva de Codex. Se muestra cuando esa cuenta se puede consultar.
- **Actualizar los límites de uso de todas las cuentas** (icono de capas apiladas): consulta, una por una, todas las cuentas con sesión iniciada de esa pestaña, para que puedas compararlas antes de cambiar. Cada fila se actualiza en cuanto termina su consulta. Nunca cambia de cuenta, y puedes cancelarlo en la notificación de progreso. Se muestra cuando al menos una cuenta de la lista se puede consultar.

En la pestaña Codex no aparece ninguno de los dos iconos mientras el cambio de cuenta de Codex está desactivado, ni en Windows mientras Codex se ejecuta dentro de WSL.

La paleta de comandos ofrece las mismas acciones: **Actualizar límites de uso de Claude**, **Actualizar límites de uso de todas las cuentas de Claude**, **Actualizar límites de uso de Codex** y **Actualizar límites de uso de todas las cuentas de Codex**.

Una cuenta consultada hace menos de un minuto no se vuelve a consultar. En ese caso, una actualización manual muestra «Los límites de uso se consultaron hace menos de un minuto; vuelve a intentarlo en N s.». Cuenta cualquier consulta, incluidas las automáticas; en Claude, también una hecha en otra ventana o en un terminal. La actualización de todas las cuentas omite esas cuentas e indica cuántas omitió.

### Consultas automáticas

Por defecto, las consultas automáticas incluyen las cuentas aptas con sesión iniciada de cada producto: primero la actual de Claude o la efectiva de Codex y después las otras registradas, una a una. La primera comprobación ocurre unos 20 segundos después del inicio. Con la ventana enfocada, el planificador busca cuentas pendientes cada 120 segundos por defecto, con un umbral de antigüedad de 15 minutos por cuenta. Las consultas pueden esperar en cola y una caché reciente puede evitarlas; no es un horario exacto de 15 minutos. Activa `planswap.usageAutoRefreshCurrentOnly` para limitar el alcance o cambia los intervalos y las consultas automáticas en [ajustes](#cambiar-el-idioma-y-los-ajustes-de-visualización).

Las demás filas muestran el resultado de su última consulta. Los valores desaparecen tras su hora de restablecimiento o pasadas 24 horas, y se ocultan si la cuenta ha vuelto a iniciar sesión desde entonces.

### Cuenta recomendada

Cuando el porcentaje restante más bajo de los límites generales de la cuenta actual es igual o inferior a `planswap.sidebar.recommendationThreshold` (10 % por defecto), una tarjeta verde encima de la lista recomienda otra cuenta con sesión iniciada de la misma pestaña: la que tiene más restante en su límite más bajo, siempre que le quede más que a la cuenta actual, ninguno de sus límites esté agotado y no tenga la sesión iniciada con la misma cuenta que la actual. La tarjeta muestra los límites de esa cuenta y cuánto hace que se consultaron, con los botones **Cambiar** y **Terminal**, que hacen lo mismo que los botones de la tarjeta de esa cuenta (Claude: sigue la confirmación habitual; Codex: se selecciona la cuenta y sigue el reinicio del servidor del editor). En la pestaña Codex no se muestra la tarjeta mientras una cuenta seleccionada espera el reinicio del servidor. Los límites por modelo no se comparan, y la tarjeta nunca consulta nada por sí misma: sus cifras son tan recientes como la última consulta de esa cuenta.

Para dejar una cuenta fuera de las recomendaciones, por ejemplo una cuenta de trabajo, pulsa el icono de bombilla en su tarjeta; púlsalo de nuevo para incluirla. Desactiva `planswap.sidebar.showRecommendation` en los [ajustes](#cambiar-el-idioma-y-los-ajustes-de-visualización) para ocultar la tarjeta y los iconos de bombilla.

Para ocultar solo la tarjeta por ahora, pulsa **×** en ella (**Ocultar hasta que cambie la recomendación**). Vuelve a aparecer cuando se recomienda otra cuenta o la cuenta actual es otra, y cuando la cuenta actual se recupera por encima del umbral y vuelve a quedarse baja.

Si el acceso por suscripción de una cuenta de Claude no está disponible, el icono de bombilla se oculta sin cambiar tu preferencia de incluir o excluir la cuenta. Cuando se restaura el acceso, vuelve a aparecer si se cumplen las condiciones habituales de visualización.

### Barra de estado

La barra de estado muestra el límite corto de cada producto, por ejemplo `Claude 97% · Codex 82%`: lo que queda, o lo que se ha usado cuando `planswap.usageDisplay` está en `used`. Cuando el que se está agotando es un límite más largo, el elemento muestra ese límite con su duración, por ejemplo `Claude 2% (7 d)`, porque esa cifra tarda días en recuperarse. Su fondo cambia al color de advertencia del tema cuando algún límite general, incluidos los más largos, está al 30 % o menos, y al color de error al 10 % o menos. Puedes cambiar estos umbrales, mostrar un solo producto, mover el elemento a la izquierda u ocultarlo ([Cambiar el idioma y los ajustes de visualización](#cambiar-el-idioma-y-los-ajustes-de-visualización)).

Pasa el puntero sobre ella para ver una tabla con una sección por producto, separadas por líneas: el nombre del producto, una fila de encabezado (correo, plan y, cuando la cuenta se puede consultar, un icono de actualizar) y una fila por límite general. Haz clic en ella para abrir PlanSwap. Con `planswap.sidebar.showEmail` desactivado, la información sobre herramientas usa el alias o el nombre de cada cuenta en lugar de correos; los nombres y alias personalizados no cambian.

## Renombrar o quitar cuentas

### Cambiar un nombre visible

Pasa el puntero sobre una cuenta con nombre, o enfócala, y haz clic en el lápiz junto a su nombre. Escribe un nombre visible y pulsa Enter, haz clic en la marca de verificación o haz clic fuera para guardar; Escape cancela.

Un nombre visible puede contener espacios, tener hasta 32 caracteres y no puede coincidir con el nombre o el nombre visible de otra cuenta de esa pestaña. Renombrar no cambia el directorio ni el inicio de sesión. Las filas predeterminada y externa no se pueden renombrar.

### Quitar una cuenta

1. Primero cambia a otra cuenta. En Codex, completa el reinicio para que la cuenta no sea ni la efectiva ni la seleccionada. Cierra las sesiones y terminales de esa cuenta.
2. Haz clic en el icono de la papelera y confirma con **Quitar** en la fila, o usa el comando de eliminar del producto en la paleta de comandos.
3. Un segundo diálogo pregunta si también quieres eliminar el directorio de la cuenta.

Si conservas el directorio, solo se quitan la entrada de la lista y su nombre visible. PlanSwap deja de detectar la cuenta hasta que vuelvas a añadir el mismo nombre.

Si eliminas el directorio, su inicio de sesión y todo lo guardado en él se eliminan de forma permanente:

- En una cuenta vinculada, los datos de la cuenta predeterminada se conservan; se eliminan el inicio de sesión propio de la cuenta, sus copias de seguridad y los demás archivos que no estaban vinculados. En Codex esto incluye las Memories de la cuenta.
- Si PlanSwap se niega porque la cuenta está en uso, cierra las sesiones o procesos que indica y vuelve a intentarlo.
- En macOS, eliminar el directorio de una cuenta de Claude cierra primero su sesión, lo que quita su inicio de sesión del llavero de macOS. Si no se puede cerrar la sesión, PlanSwap pregunta si quieres **Eliminar de todos modos**; el inicio de sesión queda entonces en el llavero, y una cuenta que crees más adelante con el mismo nombre empezará con esa sesión iniciada.

Los directorios de cuenta con nombres válidos que PlanSwap encuentra en tu directorio personal se añaden automáticamente a la lista al iniciarse o al actualizar.

## Usar las herramientas

**Herramientas**, debajo de la lista de cuentas, reúne las acciones propias de esa pestaña:

| Herramienta | Acción |
| --- | --- |
| `CLAUDE.md` o `AGENTS.md` | Abre el archivo de reglas de la cuenta actual de Claude o de la cuenta efectiva de Codex. Si el archivo no existe, pregunta antes de crearlo. |
| Ajustes de Claude o Ajustes de Codex | Abre los ajustes de la extensión oficial de Claude Code o de Codex (los ajustes de PlanSwap están en el engranaje de la barra de título del panel). |
| Actualizar CLI | Abre un terminal que ejecuta el comando de actualización del producto. Sigue allí el progreso y las preguntas que aparezcan; si instalaste la CLI de otra forma, puede que tengas que actualizarla de esa forma. |
| Revincular | Revisa los enlaces de las cuentas vinculadas de esta pestaña y ofrece **Reparar** para los problemas que encuentre (en Claude también sus servidores MCP y autorizaciones MCP). Solo se muestra si existe una cuenta vinculada. |

El pie ofrece:

| Botón | Acción |
| --- | --- |
| Ver versiones de CLI y extensiones | Muestra u oculta una tarjeta con las CLI de Claude Code, Codex y agy y las dos extensiones oficiales. Lo que no esté instalado muestra **No encontrado**. |
| Guía de uso | Abre esta guía en GitHub. |
| Recargar ventana | Recarga la ventana actual de inmediato, sin preguntar. |
| Reiniciar Extension Host | Reinicia el Extension Host de inmediato, sin preguntar. |
| Star | Abre el repositorio de PlanSwap en GitHub. |

Para obtener un informe de diagnóstico, ejecuta **PlanSwap: Vista previa del informe de diagnóstico** (PlanSwap: Preview Diagnostics Report) desde la paleta de comandos. Léelo y elige **Copiar informe** si quieres compartirlo. El informe se refiere a las cuentas por número y omite nombres de cuenta, correos, directorios y credenciales. No se sube nada automáticamente.

## Cambiar el idioma y los ajustes de visualización

Haz clic en el icono de ajustes de la barra de título del panel, o ejecuta **PlanSwap: Abrir ajustes de PlanSwap**. El editor de configuración los agrupa en General, Barra lateral, Barra de estado, Cuentas y Avanzado; la tabla sigue ese orden. Para encontrar un ajuste, escribe su nombre de la tabla en el cuadro de búsqueda de la configuración. Los cambios se aplican al instante:

En Cuentas, los ajustes de Claude aparecen juntos, seguidos por los de Codex.

| Ajuste | Predeterminado | Función |
| --- | --- | --- |
| `planswap.language` | `auto` | Idioma de la barra lateral, la barra de estado y los mensajes. Los títulos de comandos siguen el idioma del editor. |
| `planswap.usageDisplay` | `remaining` | Mostrar porcentajes restantes o usados en la barra lateral y de estado. Los colores siempre siguen lo que queda. |
| `planswap.usageWarningThreshold` | `30` | Color de advertencia cuando un límite tiene este porcentaje restante o menos. Se aplica a las barras de la barra lateral y al fondo de la barra de estado. Rango: 0–100. |
| `planswap.usageErrorThreshold` | `10` | Color de error cuando un límite tiene este porcentaje restante o menos. Se aplica a las barras de la barra lateral y al fondo de la barra de estado; el error tiene prioridad. Rango: 0–100. |
| `planswap.usageAutoRefreshCurrentOnly` | `false` | Las consultas automáticas solo revisan la cuenta actual de Claude y la efectiva de Codex. Al desactivarlo, también revisan otras cuentas con sesión iniciada. No afecta a las consultas manuales. |
| `planswap.notifications.enabled` | `true` | Avisar cuando el límite de 5 horas o 7 días de la cuenta actual llegue al umbral de notificación. Una vez por límite hasta su restablecimiento; sin aviso si está agotado. |
| `planswap.notifications.threshold` | `20` | Avisar con este porcentaje restante o menos. Requiere las notificaciones de uso activadas. Rango: 1–99. |
| `planswap.sidebar.showEmail` | `true` | Mostrar correos en la barra lateral y la información sobre herramientas de la barra de estado. Al ocultarlos, esta muestra el alias o el nombre de cada cuenta; los nombres y alias no cambian. |
| `planswap.sidebar.showFiveHourLimit` | `true` | Mostrar el límite de 5 horas de cada cuenta en la barra lateral. |
| `planswap.sidebar.showWeeklyLimit` | `true` | Mostrar el límite de 7 días de cada cuenta en la barra lateral. |
| `planswap.sidebar.showModelLimits` | `false` | Mostrar los límites por modelo de Claude debajo de sus límites generales. |
| `planswap.sidebar.showRecommendation` | `true` | Mostrar recomendaciones y los botones de bombilla para excluir cuentas. |
| `planswap.sidebar.recommendationThreshold` | `10` | Recomendar cuando el porcentaje restante general más bajo de la cuenta actual sea igual o inferior a este valor. Requiere las recomendaciones; es independiente de los colores. Rango: 0–100. |
| `planswap.statusBar.enabled` | `true` | Mostrar PlanSwap en la barra de estado. |
| `planswap.statusBar.products` | `both` | Servicios mostrados en la barra de estado. Solo afecta al texto, la información sobre herramientas y el color; las consultas automáticas continúan. |
| `planswap.statusBar.alignment` | `right` | Colocar PlanSwap a la izquierda o a la derecha de la barra de estado. |
| `planswap.claude.confirmSwitch` | `true` | Claude: pedir confirmación antes de cambiar de cuenta desde la barra lateral. Codex siempre pide confirmación. |
| `planswap.claude.usageAutoRefresh` | `true` | Claude: consultar automáticamente el uso cuando esta ventana tenga el foco. Las cuentas dependen de `planswap.usageAutoRefreshCurrentOnly`. Las consultas manuales siguen disponibles. |
| `planswap.claude.usageRefreshMinutes` | `15` | Claude: minutos hasta que el uso almacenado o la última consulta puedan actualizarse automáticamente. Requiere consultas automáticas; no es un horario exacto. Rango: 10–1440. |
| `planswap.codex.usageAutoRefresh` | `true` | Codex: consultar automáticamente el uso cuando esta ventana tenga el foco. Las cuentas dependen de `planswap.usageAutoRefreshCurrentOnly`. Se omiten cuentas con API key; las consultas manuales siguen disponibles. |
| `planswap.codex.usageRefreshMinutes` | `15` | Codex: minutos hasta que el uso almacenado o la última consulta puedan actualizarse automáticamente. Requiere consultas automáticas; no es un horario exacto. Rango: 5–1440. |
| `planswap.usageCheckIntervalSeconds` | `120` | Segundos entre revisiones de las cuentas pendientes de consulta automática. La antigüedad para actualizar cada cuenta se configura en Cuentas. Rango: 30–600. |
| `planswap.claude.usageTimeoutSeconds` | `30` | Claude: segundos antes de que una consulta de uso agote el tiempo. Se aplica a consultas automáticas y manuales. Rango: 10–120. |
| `planswap.codex.usageTimeoutSeconds` | `15` | Codex: segundos antes de que una consulta de uso agote el tiempo. Se aplica a consultas automáticas y manuales. Rango: 5–120. |

Con las consultas automáticas desactivadas, los iconos y comandos de actualizar siguen funcionando. El ajuste de correo también controla la información sobre herramientas de la barra de estado. Los colores usan los umbrales compartidos de General; las recomendaciones y los ajustes de visibilidad de límites en la barra lateral no afectan a la barra de estado. Los títulos de la paleta de comandos y el nombre de la barra lateral siguen el idioma de visualización del editor, no `planswap.language`.

## Solucionar problemas comunes

| Lo que ves | Qué comprobar |
| --- | --- |
| Claude sigue usando la cuenta anterior | Recarga la ventana para pasar los paneles de Claude abiertos a la nueva cuenta. Comprueba si hay un aviso de PlanSwap de que credenciales del entorno o ajustes de proveedor sustituyen el inicio de sesión de la cuenta. |
| Codex muestra una selección pendiente | Completa el reinicio correspondiente a tu entorno. Recargar la ventana no sustituye reiniciar el editor ni el servidor WSL. |
| No se puede activar el cambio de cuenta de Codex | Lee el conflicto de shell o de `CODEX_HOME` indicado. En Windows, comprueba si Codex está configurado para ejecutarse dentro de WSL. |
| Una cuenta sigue mostrando **Sin sesión** | Inicia sesión con el botón **Acceder** de esa fila y actualiza. Un inicio de sesión de Codex guardado solo en el llavero del sistema operativo no se puede detectar, porque PlanSwap busca el `auth.json` de la cuenta. En macOS, una cuenta cuyo `config.toml` de Codex guarda el inicio de sesión en el llavero muestra en su lugar una nota. |
| Dos cuentas generan un aviso de inicio de sesión duplicado | Ambas tienen la sesión iniciada con la misma cuenta y espacio de trabajo, así que cambiar entre ellas no te da límites separados. Inicia sesión con la identidad que corresponda en una de ellas. |
| No hay barras de uso, o una consulta falló | Comprueba que la cuenta tiene un inicio de sesión con suscripción (Claude) o de ChatGPT (Codex) y que el comando `claude` o la extensión oficial de Claude Code está instalado (Claude). Actualiza a mano y lee el mensaje de error; si indica que los límites de uso se consultaron hace menos de un minuto, espera antes de reintentar. Si dice que la CLI no respondió a tiempo, aumenta `planswap.claude.usageTimeoutSeconds` o `planswap.codex.usageTimeoutSeconds`. |
| Los ajustes o el historial no se comparten como esperabas | Revisa la insignia de enlace y el resultado de la conversión o de Revincular. Algunos archivos siguen siendo independientes o requieren fusión manual; en Windows, comprueba si los enlaces de archivo están disponibles. |
| Una lista parece desactualizada | Haz clic en el botón de actualizar de la barra de título del panel. Los cambios hechos en otra ventana aparecen tras actualizar. |

### Inicios de sesión que se aplican a todas las cuentas

Estos tienen prioridad sobre el inicio de sesión propio de cada cuenta, así que cambiar de cuenta de Claude no tiene efecto mientras haya uno definido. PlanSwap avisa cuando encuentra uno en el entorno:

- una clave de API, un token de autenticación o un token OAuth de larga duración: `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN`;
- un perfil de Anthropic con nombre (`ANTHROPIC_PROFILE`) o las variables de federación (`ANTHROPIC_FEDERATION_RULE_ID` con `ANTHROPIC_ORGANIZATION_ID`);
- un ajuste de proveedor en la nube: `CLAUDE_CODE_USE_BEDROCK`, `CLAUDE_CODE_USE_VERTEX`, `CLAUDE_CODE_USE_FOUNDRY`.

Un inicio de sesión de Claude Console sin clave de API se guarda fuera de los directorios de las cuentas (`~/.config/anthropic`, en Windows `%APPDATA%\Anthropic`) y cierra todas las sesiones de claude.ai del equipo, así que no se puede mantener por cuenta ([autenticación de Claude Code](https://code.claude.com/docs/en/authentication#sign-in-without-an-api-key)).

### OneDrive en Windows

PlanSwap avisa cuando tu carpeta de usuario se sincroniza con OneDrive. Se sabe que la sincronización de OneDrive daña el `.claude.json` de Claude Code, y todos los directorios de cuentas están dentro de esa carpeta.

Para otras limitaciones, como continuar la sesión de otra cuenta, consulta las [limitaciones conocidas](../README.md#known-limitations). Consulta la [privacidad](privacy.md) para saber qué lee, guarda y envía PlanSwap.

## Desactivar el cambio de cuenta o desinstalar

1. Vuelve a cambiar Claude a `default` y recarga la ventana.
2. Si el cambio de cuenta de Codex está activado, ejecuta **Desactivar el cambio de cuentas de Codex** (Disable Codex Account Switching; en **Cuenta de Codex** en la paleta de comandos) y confirma. Esto quita los bloques delimitados de PlanSwap de `~/.profile`, `~/.bashrc` y del `server-env-setup` de cada editor (o, en Windows, su `CODEX_HOME` de usuario) y borra la selección. Las ventanas abiertas conservan la cuenta anterior hasta que las reinicies como se describe en [Seleccionar una cuenta y aplicarla](#seleccionar-una-cuenta-y-aplicarla).
3. Si quieres, desinstala PlanSwap desde la vista Extensiones.

Los directorios de las cuentas se conservan. Para borrar también las listas de cuentas, los nombres visibles y los registros de uso guardados por PlanSwap, consulta las [instrucciones de desinstalación](../README.md#uninstall). Esto no toca los archivos propios de las cuentas.
