# 🎭 ¡A Puro Gesto! — Caras, Gestos y Mimos

Juego de fiesta multijugador local en tiempo real (estilo *Charades* + *Heads Up!*), 100 % en español, pensado para usar una **tablet o TV como pantalla principal (`/host`)** y **celulares como controles personales (`/join`)** escaneando un código QR sin instalar ninguna app.

## ✨ Características principales

- **Pantalla compartida (`/host`):** diseñada para tablet/TV en horizontal con código QR dinámico, código de sala de 4 letras, gestión de 2 a 4 equipos (nombres editables, colores, arrastre o cambio rápido y balanceo automático), configuración completa, ruleta animada, temporizador gigante sincronizado con el servidor y podio final con premios divertidos.
- **Control personal (`/join`):** entrada con código QR o 4 letras, 24 avatares, reconexión automática vía `localStorage` (si bloqueas el celular o recargas vuelves a tu sala, equipo y turno exacto), privacidad de palabra secreta (toca para ocultar/mostrar) y envío de palabras personalizadas.
- **3 mecánicas de ronda:**
  1. **Actúa la palabra (Mímica clásica):** solo el celular del actor recibe la palabra secreta por Socket.io; ni la tablet ni los demás celulares la reciben.
  2. **En la frente (estilo *Heads Up!*):** texto gigante auto-ajustable en horizontal, control por inclinación con giroscopio (incluye botón explícito de permiso iOS `DeviceOrientationEvent.requestPermission()`), botones táctiles gigantes de respaldo en ambos lados y opción de mostrar la palabra gigante en la tablet.
  3. **Modo Mixto / Ruleta:** sortea automáticamente la mecánica y categoría al iniciar cada turno.
- **Banco de +580 palabras en español neutro** (`src/data/words.json`): 10 categorías con niveles de dificultad (`facil`, `medio`, `dificil`), categoría *"Todo mezclado"*, palabras personalizadas del grupo e historial anti-repetición.
- **Audio y experiencia móvil:** efectos de sonido sintetizados con **Web Audio API** (sin MP3 externos), vibración háptica (`navigator.vibrate`), **Wake Lock API** para mantener las pantallas encendidas y soporte PWA instalable.

---

## 🛠️ Requisitos previos

- **Node.js 20 o superior** (recomendado Node.js 22).

Instala las dependencias una sola vez:

```bash
npm install
```

---

## 🚀 Opción 1: Probar en red local (PC + Tablet + Celulares en el mismo Wi-Fi)

Esta es la forma ideal para jugar en casa sin internet externo:

1. Compila la app y arranca el servidor unificado:
   ```bash
   npm run build
   npm start
   ```
2. En la consola verás algo similar a:
   ```text
   Local:        http://localhost:8080
   Red Wi-Fi:    http://192.168.1.42:8080
   Tablet /Host: http://192.168.1.42:8080/host
   ```
3. Abre la URL `http://<TU_IP_LOCAL>:8080/host` en tu **tablet** (o `http://localhost:8080/host` en la PC/TV; la app detecta automáticamente tu IP Wi-Fi mediante `/api/server-info` para construir el QR).
4. Cada jugador escanea el **código QR** con la cámara de su celular (conectado al mismo Wi-Fi) ¡y listo!

> **Nota sobre Firewall / Wi-Fi:** si los celulares no cargan la página en red local, asegúrate de permitir conexiones entrantes al puerto `8080` en el firewall de tu PC y de que tu router no tenga activado *"AP Isolation / Aislamiento de clientes"*.
>
> **Nota sobre giroscopio en iOS Safari:** Apple exige **HTTPS** para habilitar los sensores de movimiento (`DeviceOrientationEvent`). En red local HTTP los **botones táctiles gigantes laterales** de «¡Acierto!» y «Pasar» funcionan siempre sin restricciones; para usar el giroscopio en iPhone, despliega en la nube con HTTPS (Opción 3).

---

## ⚡ Opción 2: Probar rápido en una sola computadora (varias pestañas)

Para desarrollar o probar sin sacar teléfonos:

1. Ejecuta el modo desarrollo (servidor + frontend con recarga en vivo):
   ```bash
   npm run dev
   ```
2. Abre la pantalla principal en una pestaña:
   - `http://localhost:5173/host`
3. Haz clic en el botón **«Abrir pestaña»** debajo del código QR (o abre 2 o 3 pestañas nuevas en **ventana normal + ventana de incógnito** apuntando a `http://localhost:5173/join/<CODIGO>` para simular distintos jugadores con su propio `localStorage`).
4. Configura equipos o modo *Todos contra todos* y pulsa **«¡Empezar Partida!»**.

---

## ☁️ Opción 3: Desplegar en la nube con HTTPS (jugar desde cualquier lugar y activar giroscopio iOS)

Al desplegar en la nube obtienes **HTTPS automático**, lo que permite jugar con datos móviles desde cualquier lugar y habilita tanto la **Wake Lock API** como el **giroscopio en iOS Safari**.

El servidor escucha automáticamente en `process.env.PORT` (por defecto `8080`) y `0.0.0.0`, y cuando la app corre en un dominio público el QR usa automáticamente `window.location.origin`.

### Despliegue en Render
1. Sube este proyecto a un repositorio en GitHub.
2. En [Render](https://render.com), crea un nuevo **Web Service** conectado al repositorio.
3. Configura:
   - **Runtime:** Node
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
4. Al terminar el deploy, abre `https://tu-app.onrender.com/host` en la tablet y escanea el QR con los celulares.

### Despliegue en Railway
1. Crea un proyecto nuevo en [Railway](https://railway.app) desde tu repositorio de GitHub.
2. Railway detectará automáticamente Node.js:
   - **Build Command:** `npm run build`
   - **Start Command:** `npm start`
3. Genera un dominio público en **Settings → Networking → Generate Domain** y abre `/host`.

### Despliegue en Fly.io
1. Instala `flyctl` e inicia sesión (`fly auth login`).
2. Ejecuta `fly launch` en la raíz del proyecto (acepta el build de Node.js y el puerto `8080`).
3. Despliega con `fly deploy` y abre `https://tu-app.fly.dev/host`.

> **Importante:** usa **1 sola instancia** (`min_machines_running = 1` / 1 réplica) porque las salas viven en memoria del proceso Node.js y Socket.io mantiene las conexiones activas en tiempo real.

---

## 📁 Estructura del proyecto

```text
├── server/
│   ├── index.js            # Express, Socket.io, detección IP local y /api/server-info
│   ├── gameManager.js      # Motor autoritativo: salas, turnos, rotación, puntos, premios
│   └── socketHandlers.js   # Eventos Socket.io y privacidad estricta de palabras secretas
├── src/
│   ├── data/words.json     # +580 palabras en español neutro (fácil de editar y ampliar)
│   ├── hooks/              # useSocket, useWakeLock, useTiltControls, useSyncedTimer
│   ├── utils/              # audio.ts (Web Audio API + vibración), storage.ts, labels.ts
│   ├── components/         # TeamManager, SettingsPanel, ForeheadDisplay, RouletteOverlay, etc.
│   └── pages/              # HomePage (/), HostPage (/host), JoinPage (/join/:code)
└── public/                 # manifest.webmanifest, sw.js e ícono PWA
```

## ✏️ Cómo ampliar el banco de palabras

Edita directamente [src/data/words.json](src/data/words.json). Cada categoría tiene objetos con `{ "word": "Texto", "difficulty": "facil" | "medio" | "dificil" }`. Al reiniciar el servidor, las nuevas palabras estarán disponibles automáticamente.
