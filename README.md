# Training Log

PWA para registrar una rutina de fuerza Full Body 3x con progresión automática (doble progresión con reinicio de reps), revisión semanal y biblioteca de técnica. Funciona sin conexión y se instala desde Chrome en Android.

## Datos

La app no guarda datos en este repositorio. Todo vive primero en el dispositivo (IndexedDB) y, si conectas un repositorio **privado** en Ajustes, se refleja ahí como un JSON por documento:

```
plan.json · settings.json · sessions/<fecha>_<día>.json · notes/<lunes>.json · health/<fecha>.json
```

Reprogramar: el plan fija el día de cada sesión (A lunes, B miércoles, C viernes). `settings.moves` mueve una sesión a otro día de esa misma semana sin tocar el plan, con la clave del día planeado: `{"2026-12-02_B": "2026-12-03"}`. La semana siguiente vuelve al plan.

Pausas: `settings.pauses` guarda `[{from, until, note}]` (`until` = día de regreso). Durante una pausa nada cuenta como perdido y la racha espera. Si dura 14 días o más, el ciclo de 6 semanas se reinicia al volver con adaptación, y la primera sesión de cada día repite la última carga de cada ejercicio.

El token es un fine-grained personal access token limitado a ese repositorio (Contents: read and write). Se guarda solo en el dispositivo.

## Desarrollo

```
npm install
npm run dev      # servidor local
npm test         # pruebas del motor y del espejo de GitHub
npm run build    # PWA en dist/ (base /training-log/)
```

Cada push a `main` compila, prueba y publica en GitHub Pages (`.github/workflows/deploy.yml`). La app muestra "Actualización lista" cuando hay una versión nueva.

## Estructura

- `src/engine/core.js`: motor de progresión portado sin cambios de lógica desde Training Log v10 (más el RIR registrado por serie).
- `src/engine/figures.js` y `src/engine/library.js`: figuras animadas y contenido de la biblioteca.
- `src/lib/`: almacenamiento local, espejo de GitHub, sesión en curso.
- `src/screens/`: Inicio, Hoy, Calendario, Progreso, Biblioteca, Semana, Plan, Ajustes.
- `src/lib/summary.ts`: resumen que se guarda con cada sesión. `src/lib/momentum.ts`: XP, niveles, rachas y logros derivados del historial. `src/lib/color.ts`: colores RGB con ajuste de contraste por tema.

Librerías: React, Base UI (Drawer, NumberField, Switch), Sonner, NumberFlow, cmdk, Motion, Recharts, dnd kit, Zustand, idb, vite-plugin-pwa.
