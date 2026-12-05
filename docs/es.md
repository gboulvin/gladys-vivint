# Vivint

Alarma Vivint para Gladys: armar y desarmar el panel, sensores de apertura y movimiento, cerraduras, termostatos y miniaturas de las cámaras.

## Funcionamiento

Vivint no tiene API local: la integración usa la **nube de Vivint** (el mismo servicio que la app de Vivint y la integración de Home Assistant [ha-vivint](https://github.com/natekspencer/ha-vivint)). El servicio está disponible en **Estados Unidos y Canadá**.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Vivint** y haga clic en **Instalar**.
3. Espere a que el contenedor arranque.

## Configuración

1. Obtenga un **token de actualización** OAuth de su cuenta Vivint (el que la integración de Home Assistant guarda tras su inicio de sesión, MFA incluida) y péguelo en el campo **Token de actualización**. Use un usuario de Vivint dedicado si es posible.
2. Elija el **intervalo de actualización** (60 s por defecto, mínimo 30 s).
3. Guarde. Vivint renueva el token en cada uso: la integración conserva el más reciente en su volumen privado. Pegue un token nuevo solo si el estado de la conexión indica un problema.

## Dispositivos

Abra la pestaña **Descubrimiento** y añada lo que quiera:

- **Alarma** (una por partición): interruptores `Armada (fuera)` y `Armada (en casa)` (apagar = desarmar) e indicador `Alarma disparada` de solo lectura.
- **Cerraduras**: bloquear/desbloquear, batería baja.
- **Termostatos**: temperatura, humedad y temperatura objetivo (consigna de calor, de frío en modo frío).
- **Sensores**: apertura (puerta/ventana) y movimiento, batería baja. Los otros tipos (agua, helada...) aún no se exponen.
- **Cámaras**: última miniatura (una imagen, no un flujo de vídeo).

## Escenas y paneles

Disparadores: **Estado de la alarma cambiado** (filtro por alarma y nuevo estado), **Sensor activado**, **Cerradura cambiada**, **Dispositivo sin conexión**.

Acciones: **Armar la alarma** (fuera o en casa), **Desarmar la alarma** (un panel o todos, devuelve cuántos se ordenaron) y **Actualizar Vivint ahora**.

Widget **Alarma Vivint**: estado de la alarma, mosaicos en directo de las cerraduras y botones armar/desarmar.

## Límites

El armado pasa por el endpoint REST de la nube que Vivint mantiene por compatibilidad. Las temperaturas de la API se leen en °F. Ambos se basan en el código de la integración de Home Assistant y aún no se han verificado con un panel real: comunique cualquier diferencia.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una incidencia en el [repositorio de GitHub](https://github.com/gboulvin/gladys-vivint/issues).
