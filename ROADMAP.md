ROADMAP.md — Documento Maestro de Dr. Swipe

Este es el primer archivo que se abre cada sesión de trabajo.
Toda decisión de código, contenido o diseño debe poder rastrearse hasta aquí.
Si algo no está en este documento, no existe todavía. Si algo cambia, se actualiza aquí antes de tocar código.

Última actualización: 2026-12-15
Versión del proyecto: 1.0.1
Estado global: 🟢 En producción continua (1.0.1 · ver `DEFICIENCIAS.md` para prueba manual en móvil y curaduría clínica en `banco-clinico`)

🧭 Índice
1. Propósito del documento
2. Snapshot del estado actual
3. Principios arquitectónicos no negociables
4. Modelos de datos (fuente de verdad)
5. Mapa del proyecto (estructura de archivos)
6. Inventario de funciones por módulo
7. Roadmap por fases
8. Registro de decisiones (ADR ligero)
9. Preguntas abiertas
10. Cómo usar este documento

1. Propósito del documento
Este archivo es la única fuente de verdad del proyecto Dr. Swipe. Resuelve tres problemas:
- Onboarding: alguien nuevo (o tú en 3 semanas) entiende el proyecto en 10 min.
- Trazabilidad: cada fase tiene criterios de aceptación. Si algo no cumple, no se avanza.
- Foco: se evita la tentación de saltar entre features sin cerrar la anterior.
Regla de oro: nunca se empieza una fase nueva sin marcar la anterior como ✅ Cerrada.

2. Snapshot del estado actual
| Área | Estado | Notas |
|---|---|---|
| Stack base (React 19 + Vite 8 + Tailwind 3 + TS 5.9) | ✅ | Estable; fuentes `@fontsource-variable` (Outfit/Fraunces) autoalojadas |
| Motor lógico (XState 5) | ✅ | `gameMachine.ts` puro con Simulacro ENARM y Modo Estudio |
| Persistencia (Zustand 5 + safeStorage) | ✅ | `useCodexStore.ts` v2, respaldo/importación JSON (`progressFile.ts`) |
| Validación (Zod 4) | ✅ | `caseSchema.ts` activo sobre 599 casos sincronizados desde `banco-clinico` |
| UI Triage (SwipeDeck) | ✅ | 6 categorías clínicas por franja/ícono, sin spoiler de riesgo en guardia |
| Tema Claro / Guardia Nocturna (C10) | ✅ | Tokens semánticos (`paper`, `surface`, `muted-*`, `success/danger/gold/study`) |
| Arte Kawaii + PWA / Open Graph | ✅ | 22 sprites WebP (`5` mentores × `4` + `2` internos), emblema, `favicon.svg`, `og-image.png` |
| Metajuego (Rangos, Fundas, Meta Diaria) | ✅ | 7 rangos (`rankEngine.ts`), Tienda (`cosmetics.ts`), Meta de 40 aciertos/día |
| Motor háptico / audio | ✅ | `useGameAudio` (Web Audio procedural), `hapticFeedback.ts` |
| Boss Fight (ShockRoom) | ✅ | Opciones en Outfit, paso fijo de 12 s, alarma de últimos 5 s |
| CI + E2E (Playwright) | ✅ | `.github/workflows/cloudflare-deploy.yml`: casos, banco clínico, Vitest, Playwright (`full-shift` + `triage-shift`); el despliegue lo hace la integración de Git de Cloudflare Pages |
| "Favores del Adjunto" (moneda blanda) | ✅ | Tope 7, revive 2 (`FAVORS_BALANCE_ANALYSIS.md`). Falta prueba manual en teléfono real |

Leyenda: ✅ Cerrado · 🟡 En progreso · ❌ No iniciado · ⏸️ Pausado · 🔴 Bloqueado

3. Principios arquitectónicos no negociables
Estos son los contratos del proyecto. Romperlos requiere una entrada en el Registro de decisiones.

3.1 Separación estricta de responsabilidades
| Capa | Responsabilidad | Nunca hace |
|---|---|---|
| XState (gameMachine.ts) | Reglas del juego, transiciones, estado de sesión | DOM, audio, hápticos, fetch, LocalStorage |
| Zustand (useCodexStore.ts) | Persistencia de largo plazo (XP, monedas, SRS, perlas) | Estado de partida activa |
| React components | Render, animación, input | Lógica de juego |
| Hooks (useGameAudio, etc.) | Efectos secundarios reaccionando a XState | Estado propio de juego |
| Utils (scoringEngine, srsEngine, etc.) | Funciones puras, testables | Cualquier side effect |

3.2 XState es puro
- No usa fetch, localStorage, Audio(), navigator.vibrate.
- Los efectos viven en useEffect de App.tsx que escuchan state.value y state.context.lastAction.
- lastAction se resetea a null tras consumirse (ya implementado).

3.3 Los tipos son el contrato
- Todo modelo de datos vive en src/types/. Cambiar un tipo requiere actualizar a todos sus consumidores y el esquema Zod.
- Zod es la última línea de defensa: si un JSON no pasa, el juego no crashea, se salta el caso.

3.4 Un efecto, una fuente
- Nunca dos componentes disparan el mismo sonido/háptico.
- Nunca dos stores guardan el mismo dato.
- Nunca dos useEffect reaccionan al mismo evento sin coordinación (useRef guard).

4. Modelos de datos (fuente de verdad)
Estos tipos viven en src/types/. Son inmutables sin ADR.

4.1 types/game.ts — Contenido clínico y sesión
Los tipos reales del juego viven en `src/types/game.ts` (`Card`, `ClinicalCase`, `BossQuestion`, `SessionMetrics`, `CaseResult`) y `src/types/srs.ts` (`CaseProgress`). El esquema de validación en tiempo de carga está en `src/utils/caseSchema.ts`.

4.2 types/game.ts — Estado de sesión
export type CaseOutcome = 'perfect' | 'correct_with_errors' | 'rescued' | 'failed';
export type CaseResult = {
  caseId: string;
  specialty: Specialty;
  outcome: CaseOutcome;
  mistakes: number;
  lethalErrors: number;
  timeSpentMs: number;
  cardsSeen: number;
  xpEarned: number;
  coinsEarned: number;
  pearlId: string | null;
};
// XP, monedas y perlas se derivan de caseResults (ADR 007).
export type SessionState = {
  startedAt: number;
  caseResults: CaseResult[];
  maxCombo: number;
};
export type SessionMetrics = {
  precision: number;
  survivalRate: number;
  grade: 'S' | 'A' | 'B' | 'C';
  xpEarned: number;
  coinsEarned: number;
  maxCombo: number;
  casesCompleted: number;
  casesFailed: number;
  casesScheduledAhead: number;
};

4.3 types/srs.ts — Spaced Repetition
export type CaseProgress = {
  caseId: string;
  easeFactor: number;
  interval: number;
  repetitions: number;
  nextReviewDate: number;
  lastReviewDate: number;
  lapses: number;
  totalReviews: number;
  lastQuality: number;
  mastered: boolean;
};

4.4 types/state.ts — Estados XState válidos
export type GameState =
  | 'idle'
  | 'triage'
  | 'triage.evaluandoCartas'
  | 'triage.eventosAleatorios'
  | 'ghosted'
  | 'fail_protection'
  | 'debrief'
  | 'critical_alert'
  | 'boss_fight'
  | 'reward'
  | 'victoria_guardia';

5. Mapa del proyecto (estructura de archivos)
Dr_Swipe_Specs/
├── ROADMAP.md                   ← Este documento
├── cases/                       ← 599 casos en JSON crudo
│
├── dr-swipe/
│   ├── public/cases/
│   │   ├── manifest.json        ← generado: ids por especialidad
│   │   └── CASE_*.json          ← generados desde ../cases (un archivo por caso)
│   │
│   ├── src/
│   │   ├── components/
│   │   │   ├── overlays/
│   │   │   │   ├── FailProtectionOverlay.tsx
│   │   │   │   ├── LootScreen.tsx
│   │   │   │   ├── PerformanceReview.tsx
│   │   │   │   ├── ReloadPrompt.tsx
│   │   │   │   └── RewardToast.tsx
│   │   │   ├── ui/
│   │   │   │   └── DoodleToggle.tsx
│   │   │   ├── AvatarFeedback.tsx
│   │   │   ├── CodexScreen.tsx
│   │   │   ├── RetrospectiveView.tsx
│   │   │   ├── ShockRoom.tsx
│   │   │   ├── StatsDashboard.tsx
│   │   │   ├── SwipeDeck.tsx
│   │   │   ├── TelemetryHUD.tsx
│   │   │   └── TutorialOverlay.tsx
│   │   │
│   │   ├── data/lore/               ← JSONs de diálogos, logros, perlas y eventos
│   │   │
│   │   ├── hooks/
│   │   │   ├── useCountUp.ts
│   │   │   ├── useFocusTrap.ts
│   │   │   ├── useGameAudio.ts
│   │   │   ├── useImpactFeedback.ts
│   │   │   └── useSessionCommit.ts
│   │   │
│   │   ├── machines/
│   │   │   └── gameMachine.ts
│   │   │
│   │   ├── store/
│   │   │   └── useCodexStore.ts
│   │   │
│   │   ├── types/
│   │   │   ├── game.ts
│   │   │   └── srs.ts
│   │   │
│   │   └── utils/
│   │       ├── caseSchema.ts
│   │       ├── codexStats.ts
│   │       ├── cosmetics.ts
│   │       ├── dataLoader.ts
│   │       ├── dialogEngine.ts
│   │       ├── favorsEngine.ts
│   │       ├── hapticFeedback.ts
│   │       ├── progressFile.ts
│   │       ├── rankEngine.ts
│   │       ├── scoringEngine.ts
│   │       └── srsEngine.ts

6. Inventario de funciones por módulo
6.1 utils/scoringEngine.ts
| Función | Firma | Estado |
|---|---|---|
| evaluateSwipe | (card, action, combo) => SwipeResult | ✅ |
| computeCombo | (currentCombo, result) => number | ✅ |
| computeXP | (result, combo, difficulty) => number | ✅ |

6.2 utils/dataLoader.ts
| Función | Firma | Estado |
|---|---|---|
| loadCases | (specialty, count, excludeIds) => Promise<ClinicalCase[]> | ✅ |
| loadManifest / idsForSpecialty | () => Promise<CaseManifest> / (manifest, specialty) => string[] | ✅ |
| loadRandomCases | (count, specialty, excludeIds) => Promise<ClinicalCase[]> | ✅ |
| loadCaseById | (caseId) => Promise<ClinicalCase> | ✅ (usado por el repaso SRS) |

6.3 utils/srsEngine.ts (Fase 3)
| Función | Firma | Estado |
|---|---|---|
| applySM2 | (prev, caseId, quality, now) => CaseProgress | ✅ |
| outcomeToQuality | (CaseResult) => number | ✅ |

6.4 store/useCodexStore.ts
| Función / campo | Estado |
|---|---|
| coins, totalXP, streak, lastPlayedAt | ✅ |
| pearlsUnlocked, sessionsPlayed | ✅ |
| caseProgress: Record<string, CaseProgress> | ✅ |
| commitSession(results, now?) | ✅ Solo alimenta el SRS; XP/monedas se pagan por caso en la pantalla de recompensa |
| getCasesDueForReview(now?) | ✅ |
| favors, earnFavors(n), spendFavors(n) | ✅ Tope 5; solo paga el revive (ADR 011) |
| updateDailyStreak (1 día de gracia, +1 favor por día nuevo) | ✅ ADR 012 |
| migrateCodexState (persist v2) | ✅ |
| getSpecialtyStats() | ✅ `utils/codexStats.ts` (puro, lee `caseProgress`) |
| achievements, counters, unlockEarnedAchievements(), recordRevive(), noteCombo() | ✅ ADR 015 |

6.5 machines/gameMachine.ts
| Estado / Acción | Estado |
|---|---|
| idle, triage, ghosted, boss_fight, reward | ✅ |
| victoria_guardia (reward → FINISH_SHIFT) | ✅ |
| debrief con RetrospectiveView | ✅ |
| session.startedAt inicializado en START_GUARD / RESUME_GUARD | ✅ |
| session.caseResults en reward (éxito) y debrief (fracaso) | ✅ |
| session.maxCombo | ✅ |
| session.pearlsEarned | ➖ Descartado: se deriva de caseResults (ADR 007) |

6.6 hooks/ (Fase 2+)
| Hook | Firma | Estado |
|---|---|---|
| useSessionCommit | (startedAt, caseResults, commit) => void (confirma cada caso una sola vez por guardia) | ✅ |

6.7 components/overlays/PerformanceReview.tsx
| Elemento | Estado |
|---|---|
| Grade stamp con spring | ✅ |
| XP + Coins animados | ✅ |
| 3 columnas (precisión, combo, supervivencia) | ✅ |
| SRS placeholder | ✅ |
| Vignette médica | ✅ |
| Conectado a computeSessionMetrics | ✅ |

7. Roadmap por fases

🟩 Fase 0 — Fundación ✅ CERRADA
Objetivo: Stack, tipos, esquema Zod, estructura de carpetas.
DoD: npm run dev levanta, npm run build pasa sin errores, caseSchema valida 599 casos.

🟩 Fase 1 — Núcleo jugable ✅ CERRADA
Objetivo: Triage funcional con swipe, audio, hápticos, scoring.
DoD:
☑ SwipeDeck con swipe + botones + teclado.
☑ gameMachine transiciona idle → triage → ghosted/reward.
☑ useGameAudio y hapticFeedback reaccionan a lastAction.
☑ Sin solapamiento de sonidos en render.

🟩 Fase 2 — Cierre de sesión ✅ CERRADA (pendiente de prueba manual en dispositivo)
Objetivo: La guardia tiene final. El jugador ve su recompensa antes de volver al menú.
Tareas:
- [x] Añadir session: SessionState al contexto de gameMachine.
- [x] Inicializar session.startedAt al iniciar/reanudar la guardia.
- [x] Acumular CaseResult en reward (éxito) y debrief (fracaso; ADR 008).
- [x] Estado victoria_guardia con transición reward → victoria_guardia (evento FINISH_SHIFT cuando la cola de casos está vacía).
- [x] Distinguir victoria_guardia de debrief (cierre por fracaso).
- [x] Implementar computeSessionMetrics(session, payout?).
- [x] Implementar commitSession en Zustand.
- [x] Crear useSessionCommit con useRef guard para StrictMode.
- [x] Conectar PerformanceReview a state.matches('victoria_guardia').
- [x] Botón "Regresar al Menú" → send('RESTART').
DoD:
- [x] El jugador puede jugar 3 casos y ver PerformanceReview (flujo cubierto por test de máquina; falta prueba manual).
- [x] Recargar no duplica XP (el estado de la máquina no se persiste; el hook confirma cada caso una vez).
- [x] Fracaso va a debrief.
- [x] commitSession testeado.

🟩 Fase 3 — Aprendizaje (SRS SM-2) ✅ CERRADA
Objetivo: El juego recuerda lo que fallaste y te lo reprograma.
Tareas:
- [x] Crear types/srs.ts con CaseProgress.
- [x] Crear utils/srsEngine.ts con applySM2 y outcomeToQuality.
- [x] Migrar useCodexStore de mistakes a caseProgress (caseStats se conserva para estadísticas).
- [x] Añadir migrate en persist (v0/v1 → v2).
- [x] Implementar getCasesDueForReview(now).
- [x] Conectar botón "REPASAR MIS ERRORES 🖍️" (casos con nextReviewDate vencido).
- [x] PerformanceReview lee casesScheduledAhead (casos con calidad SM-2 < 4).
- [x] Tests de progresión SM-2.
DoD:
- [x] Caso dominado (interval >= 21).
- [x] Fallo reprograma a now + 1d.
- [x] Migración v1 a v2 sin pérdida.

🟩 Fase 4 — Escalado de contenido ✅ CERRADA
Objetivo: Soportar 3,000+ casos sin degradar rendimiento móvil.
Tareas:
- [x] Segmentar por especialidad vía `manifest.json` (ver ADR 010: se mantiene un archivo por caso en vez de `{specialty}.json`).
- [x] Crear manifest.json (lo genera `regen_index.js` en predev/prebuild con `manifest.js`).
- [x] dataLoader resuelve la especialidad desde el manifest y descarga solo los casos elegidos.
- [x] Validación Zod diferida (por caso, al cargarlo).
- [x] Caché PWA con holgura para 3,000+ casos (maxEntries 4000) y manifest con StaleWhileRevalidate.

🟪 Fase 5 — Meta-progresión
Objetivo: Razones para volver mañana.
Tareas:
- [x] Moneda blanda "Favores del Adjunto" (`utils/favorsEngine.ts`, store, revive, HUD).
- [x] Diálogos del Dr. Navarro/Vázquez (`data/lore/mentorDialogs.json`, `utils/dialogEngine.ts`): saludo del menú, hoja de expediente (`guardia_inicio`), botín de guardia (`caso_perfecto` / `caso_con_errores`), paciente perdido, revive y logros. Los 8 contextos están conectados.
- [x] Pantalla "Codex" (`components/CodexScreen.tsx`): logros, perlas y casos por especialidad. Las perlas salieron de `StatsDashboard` (una sola fuente).
- [x] Logros / achievements: 17 en `data/lore/achievements.json`, evaluados por `utils/achievementsEngine.ts`.

🟪 Fase 6 — Accesibilidad y pulido
Tareas:
- [x] prefers-reduced-motion (CSS + MotionConfig reducedMotion="user").
- [x] aria-label en botones icónicos.
- [x] Foco visible / teclado completo.

🟥 Fase 7 — Producción
Tareas:
- [x] Sentry / Analytics (opt-in vía `VITE_SENTRY_DSN` en `utils/monitoring.ts`, sin PII).
- [x] CI/CD (GitHub Actions → Cloudflare Pages).
- [ ] Tests E2E.
- [x] Versión 1.0.0 en `package.json` (visible en Ajustes). Falta la etiqueta git `v1.0.0` al publicar.

8. Registro de decisiones (ADR ligero)
| # | Decisión | Motivo | Alternativas |
|---|---|---|---|
| 001 | XState para lógica | Evita bugs de flujo, testeable | Redux, useState disperso |
| 002 | Zustand para persistencia | Separación sesión vs. largo plazo | Context API, Redux |
| 003 | Zod para validar JSON | Evita crasheos | Validación manual |
| 004 | "Llamar Adjunto" | Ludonarrativa médica | Pay-to-win |
| 005 | SM-2 en lugar de errores | SRS real, educativo | Leitner simple |
| 006 | caseQueue empty = victoria | Un turno fallido no es victoria | Unificar debrief con victoria |
| 007 | session solo guarda caseResults; XP/coins se derivan | Evita doble fuente de verdad (Principio 3.4) | Acumular totalXP/totalCoins |
| 008 | CaseResult se graba en reward/debrief, no en ghosted | ghosted es transitorio (rescate lo revierte) | Grabar en ghosted y actualizar si rescata |
| 010 | Manifest por especialidad con un archivo por caso (no `{specialty}.json`) | Un bundle por especialidad obligaría a descargar cientos de casos para jugar 3; el archivo por caso ya escala y se cachea | Bundles por especialidad; paginar el índice |
| 009 | commitSession solo alimenta el SRS | El XP/monedas ya se pagan por caso; pagarlos al cerrar duplicaría | Mover el pago al cierre de guardia |
| 011 | "Favores del Adjunto" se ganan, no se compran: +2 por caso perfecto, +1 por caso con un solo error, +1 por día nuevo jugado; tope 5; "Llamar al Adjunto" cuesta 3 y ya no usa monedas | Mantiene ADR 004 (nada de pay-to-win). El tope obliga a gastar; el costo 3 exige ~2 casos perfectos, así que salvar un caso se siente ganado | Comprarlos con monedas; ganarlos solo por racha |
| 012 | La racha diaria perdona 1 día de ausencia y se rompe con 2 seguidos | Un fin de semana de guardia no debe borrar semanas de hábito; con 2 días ya es abandono | Romper con 1 día (castiga de más); sin límite |
| 013 | `ghosted` cuenta como error letal (SM-2 calidad 0) | Perder al paciente es el desenlace letal; el caso debe volver pronto al repaso. Test en `sessionFlow.test.ts` | Contar solo errores letales explícitos (calidad 1) |
| 014 | La guardia estándar dura 3 casos (~5 min); SM-2 no penaliza el tiempo de respuesta | 3 casos caben en una sesión móvil y ya se descargan por lote (ADR 010). El reloj ya castiga la lentitud en el juego; penalizarla otra vez en el SRS mezclaría rapidez con retención | 5 o 10 casos; calidad SM-2 ajustada por tiempo |
| 015 | Los logros son chistes de guardia con tono respetuoso; se evalúan por umbral sobre un snapshot único (`buildAchievementSnapshot`) y no dan recompensas | Un solo lugar mapea el estado a métricas (principio 3.4). Sin recompensas, el logro no desbalancea la economía de monedas y Favores. Un test impide groserías en logros y diálogos | Logros que pagan monedas o Favores; evaluarlos dentro de la máquina |
| 016 | El swipe imita a Tinder: pivote bajo la carta, seguimiento vertical de ±70 px, umbral 32 % del ancho o flick ligero (0.5 px/ms con 24 px de recorrido), velocidad media para gestos cortos, salida con impulso y sin desvanecer hasta el final | La velocidad que reporta el puntero se suaviza por fotograma y subestima flicks cortos; la decisión vive en `swipePhysics.ts` (pura y con tests) | Umbral fijo de 40 %; solo velocidad del puntero |

9. Preguntas abiertas
Resueltas el 2026-10-02 (ADR 011 a 014):
- [x] Guardia estándar: 3 casos (ADR 014).
- [x] Favores: se ganan por desempeño y racha, no se compran (ADR 011).
- [x] Racha diaria: se rompe con 2 días de ausencia, no con 1 (ADR 012).
- [x] SM-2 no penaliza el tiempo de respuesta (ADR 014).
- [x] Modo "simulacro ENARM" (sin Adjunto): sí, pero después de la Pantalla Codex; el Modo Estudio actual (Sandía) cubre el caso indulgente. Pendiente de diseño, no de decisión.
Abiertas:
- [x] Logros: solo se muestran en el Códex y en un aviso al desbloquearse (ADR 015). Cosméticos quedan para después.
- [ ] Prueba manual de balance: ¿3 Favores por revive es suficiente reto en móvil? Ajustar `REVIVE_FAVOR_COST` y `FAVOR_CAP` en `utils/favorsEngine.ts` según lo que se sienta.

10. Cómo usar este documento
Cada sesión de trabajo: Abrir este archivo. Ir a la fase en progreso. Elegir tarea no marcada. Marcar ✅.
Al cerrar una fase: Verificar DoD. Marcar Fase Cerrada. Actualizar Versión.
Nunca empezar Fase N+1 con Fase N en 🟡.

📜 Historial de versiones
| Versión | Fecha | Cambio |
|---|---|---|
| 0.1.0 | — | Fundación (stack, tipos, Zod) |
| 0.2.0 | — | Triage jugable |
| 0.3.0 | — | PerformanceReview creado, SRS diseñado |
| 0.4.0 | 2026-10-01 | Documento maestro instaurado, Fase 2 en progreso |
| 0.5.0 | 2026-10-02 | Build reparado; Fases 2 y 3 cerradas (cierre de guardia, SRS, store v2) |
| 0.6.0 | 2026-10-02 | Fase 4 cerrada: manifest por especialidad, caché PWA para 3,000+ casos |
| 0.7.0 | 2026-10-02 | Fase 5 iniciada: Favores del Adjunto, racha con día de gracia, decisiones ADR 011 a 014 |
| 0.8.0 | 2026-10-02 | Fase 5 completa en lo planificado: Códex, diálogos Navarro/Vázquez y 17 logros |
| 1.0.0 | 2026-11-06 | Cierre de producción, revisión clínica 237 cartas, Sentry opt-in, rangos PALS en auditoría y Beads (bd) |

Siguiente acción concreta: prueba manual en móvil (guardia de 3 casos, Favores y Códex). Después, diseñar el simulacro ENARM y revisar el balance con la tasa de logros desbloqueados.
