# Fret Trainer

Fret Trainer es una aplicación web para practicar la ubicación de las notas en el diapasón de una guitarra usando sonido real. La aplicación propone una nota y analiza la señal recibida desde el micrófono o una interfaz de audio USB para comprobar si la nota tocada es correcta.

Todo el procesamiento de audio se realiza localmente en el navegador. La aplicación no guarda ni envía grabaciones.

## Funciones principales

- Entrenamiento de notas naturales o de las doce notas cromáticas.
- Afinación estándar en **E** y afinación estándar en **D**.
- Ejercicios para una cuerda concreta o para cualquier cuerda.
- Detección de frecuencia y nota mediante un detector monofónico basado en YIN.
- Selección de entrada de audio, canal y sensibilidad.
- Tolerancia ajustable entre 10 y 40 cents.
- Medidor de nivel de entrada y aviso de saturación.
- Instrucciones habladas opcionales mediante la síntesis de voz del navegador.
- Visualización de las soluciones en los trastes 0 al 12.
- Contadores de aciertos, intentos fallidos y ejercicios omitidos.
- Interfaz responsive construida con Bootstrap 5.

## Estructura del proyecto

```text
FretTrainner/
├── guitar_trainer_v2.html  # Estructura de la aplicación
├── css/
│   └── styles.css          # Estilos específicos del afinador y diapasón
├── js/
│   └── app.js              # Detección de audio y lógica de los ejercicios
└── README.md
```

Bootstrap se carga desde un CDN. Por este motivo, la interfaz necesita conexión a Internet para obtener sus estilos y componentes.

## Cómo ejecutar el proyecto

El acceso al micrófono normalmente requiere un contexto seguro. Ejecuta la aplicación desde `localhost` o desde un servidor HTTPS; no es recomendable abrir el archivo HTML directamente con `file://`.

Por ejemplo, si tienes Python instalado, abre una terminal en la carpeta del proyecto y ejecuta:

```bash
python -m http.server 8000
```

Después abre esta dirección en el navegador:

```text
http://localhost:8000/guitar_trainer_v2.html
```

También puedes utilizar cualquier servidor web local, como Live Server de Visual Studio Code.

## Cómo utilizarlo

1. Conecta el micrófono o la interfaz de audio antes de iniciar la aplicación.
2. Selecciona la afinación, el tipo de ejercicio y el conjunto de notas.
3. Pulsa **Detectar entradas** y concede el permiso solicitado por el navegador.
4. Selecciona la entrada y el canal donde está conectada la guitarra.
5. Pulsa **Activar audio y comenzar**.
6. Toca una sola cuerda y procura apagar su sonido antes del siguiente ejercicio.

Si utilizas una interfaz USB, se recomienda conectar la guitarra a una entrada de instrumento o **Hi-Z**, usar una señal limpia y ajustar la ganancia para evitar la saturación.

## Compatibilidad

La aplicación utiliza las siguientes APIs del navegador:

- Web Audio API.
- MediaDevices y `getUserMedia`.
- Speech Synthesis para las instrucciones habladas.

Se recomienda utilizar una versión reciente de Chrome, Edge o Firefox. Los nombres de las entradas de audio pueden permanecer ocultos hasta que el usuario conceda permiso al navegador.

## Limitaciones

- El detector es monofónico: debe tocarse una sola nota a la vez.
- Los acordes, el ruido de fondo y la distorsión intensa pueden reducir la precisión.
- Dos posiciones del diapasón que producen exactamente la misma frecuencia no pueden distinguirse solo mediante audio.
- La detección depende de la calidad de la señal, la afinación y la latencia del dispositivo.
- El navegador accede únicamente a las entradas que expone el sistema operativo y no controla directamente los dispositivos ASIO.
- La aplicación no reproduce la entrada de audio para evitar realimentación.

## Tecnologías

- HTML5.
- CSS3.
- Bootstrap 5.3.9.
- JavaScript sin frameworks.
- Web Audio API.
