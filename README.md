# Dr. Swipe - Especificaciones y Motor Clínico 🩺✨

Bienvenido al repositorio central de **Dr. Swipe**. Este proyecto aloja tanto el motor de juego en React (dentro de `dr-swipe/`) como la base de datos de casos clínicos (`cases/`).

## 🚀 Estado Actual (Septiembre 2026)
- **Motor:** React + Vite + Tailwind CSS + XState (Máquina de estados para el flujo del juego).
- **Estética:** *Medical Notebook / Scrapbook*, implementando un sistema altamente cohesivo con doodles, z-index overlays y animaciones hápticas.
- **Contenido:** **599 Casos Clínicos** integrados, balanceados y probados sin errores.

> 🩺 **Banco clínico único.** `cases/` se genera desde `pataforista/banco-clinico` (compartido con Gacha Hospital, ENARM Motor y Railshooter), clonado junto a este repositorio. Los casos se corrigen allí; aquí: `npm run banco:sync` y `npm run banco:verificar`. Ver [`GUIA_CASOS.md`](GUIA_CASOS.md).

> 🗺️ **¿Vas a trabajar con un modelo o llegas nuevo?** Empieza por [`PROJECT_MAP.md`](PROJECT_MAP.md): dónde está cada cosa, el modelo de datos, los comandos y las trampas conocidas.

## 📁 Estructura del Proyecto

\`\`\`text
Dr_Swipe_Specs/
├── cases/                 # Casos en JSON, generados desde el banco clínico único (npm run banco:sync)
├── dr-swipe/              # Código fuente de la aplicación (Frontend)
│   ├── src/               # Componentes React, hooks, store y estilos (Tailwind)
│   └── public/cases/      # Casos sincronizados para el build final
├── generate_csv.ts        # Herramienta para generar catálogo de casos
├── export_qa.ts           # Herramienta para exportar preguntas del Boss Fight
├── README.md              # Este archivo
└── GUIA_CASOS.md          # Manual para crear y editar casos
\`\`\`

## 🛠️ Comandos de Desarrollo

Todo el desarrollo del frontend se ejecuta dentro del directorio `dr-swipe/`:

\`\`\`bash
cd dr-swipe
npm install       # Instalar dependencias
npm run dev       # Levantar servidor de desarrollo en localhost:5173
npm run build     # Sincronizar casos y compilar para producción
npm run lint      # Correr linter de código
\`\`\`

### Scripts de Auditoría (Raíz)
Si deseas revisar o exportar el contenido médico sin abrir el código:
\`\`\`bash
npx tsx generate_csv.ts    # Genera CATALOGO_CASOS_COMPLETO.csv
npx tsx export_qa.ts       # Genera REVISION_PREGUNTAS_RESPUESTAS.csv
\`\`\`

## 🎨 Aspectos Técnicos Destacados
- **XState (`gameMachine.ts`):** Maneja transiciones complejas (Idle -> Triage -> Boss Fight -> Reward/Ghosted).
- **Diseño Inmersivo:** Uso intensivo de CSS Modules y variables CSS (`.medical-grid`, `.paper-sheet`, `.washi-tape-pink`) para una UI lúdica pero profesional.
- **Validación Estricta:** Uso de **Zod** (`caseSchema.ts`) para garantizar que ningún caso clínico rompa el motor del juego.

## 🔒 Privacidad y Almacenamiento Local

- **Progreso y Estadísticas:** Todo el progreso (monedas, experiencia, racha, SRS, perlas desbloqueadas) se almacena 100% de manera local en el dispositivo del usuario (localStorage).
- **Sin cuentas ni rastreadores:** No se recolectan nombres, correos ni datos personales.
- **Tipografías:** Outfit y Fraunces van incluidas en la app (paquetes `@fontsource-variable`); no se hace ninguna petición a Google Fonts.
- **Reporte de errores:** Se incluye integración opt-in con Sentry para fallos técnicos, activo únicamente si se define SENTRY_DSN en tiempo de compilación, sin registro de IPs ni datos de usuario.
