# Architecture — Hotel Exchange Engine

## Visión general

Hotel Exchange Engine es un monorepo que separa limpiamente la lógica pura del juego, la capa de red multiplayer, el renderizado visual y los tipos compartidos.

```
hotel-exchange-engine/
  apps/
    web/          → cliente React + PixiJS (solo renderiza, no tiene reglas)
    server/       → Colyseus game server (autoridad final del estado)
  packages/
    shared/       → tipos, DTOs, eventos, comandos (sin lógica)
    room-engine/  → lógica pura del juego (sin UI, sin red, sin DB)
    assets-metadata/ → metadata de furniture propia (sin assets con copyright)
  docs/           → documentación técnica
```

---

## Responsabilidades

### `apps/web` — Cliente visual
- Login temporal (username sin auth real)
- Lobby temporal con botón de entrada a room
- Canvas PixiJS para renderizar el room
- UI React para chat, inventory, toolbar, modals
- **NO contiene reglas críticas del juego**
- Solo renderiza el estado que llega del server
- Puede importar `packages/room-engine` para:
  - Preview visual de placement (ghost)
  - Highlight de path
  - calculateIsoPosition para render

### `apps/server` — Game server autoritativo
- Colyseus server con `HotelRoom`
- Maneja rooms multiplayer y sincronización de estado
- **Autoridad final**: valida todo antes de aplicar
- Valida movimiento usando `packages/room-engine`
- Valida placement de furniture usando `packages/room-engine`
- Sin lógica visual, sin React, sin PixiJS

### `packages/shared` — Contratos compartidos
- Tipos TypeScript compartidos entre web y server
- DTOs (Data Transfer Objects)
- Eventos WebSocket / Colyseus
- Commands (JOIN_ROOM, MOVE_TO, etc.)
- Interfaces de Room state
- Sin lógica de negocio

### `packages/room-engine` — Lógica pura
- **Sin React, sin PixiJS, sin Colyseus, sin base de datos**
- 100% testeable con unit tests puros
- Importado por `apps/server` para validaciones
- Importado por `apps/web` para previews visuales

### `packages/assets-metadata` — Catálogo propio
- Metadata de furniture (no assets con copyright)
- Formato propio inspirado conceptualmente en furnidata
- Solo ejemplos propios o placeholders

---

## Reglas de separación

```
┌─────────────────────────────────────────────────┐
│  apps/web                                       │
│  React UI + PixiJS render + Colyseus client     │
│  Puede importar: shared, room-engine            │
│  No puede decidir: estado autoritativo          │
└──────────────┬──────────────────────────────────┘
               │ WebSocket (Colyseus protocol)
               │ Commands → Server
               │ State sync ← Server
┌──────────────▼──────────────────────────────────┐
│  apps/server                                    │
│  Colyseus + Node.js                             │
│  Puede importar: shared, room-engine            │
│  No puede: render, DOM, PixiJS                  │
└──────────────┬──────────────────────────────────┘
               │ import
┌──────────────▼──────────────────────────────────┐
│  packages/room-engine                           │
│  Funciones puras, sin dependencias externas     │
│  Solo TypeScript estándar                       │
└─────────────────────────────────────────────────┘
```

---

## Flujo de datos

```
Usuario hace click para moverse
    │
    ▼ (apps/web)
Predice path visualmente (room-engine.findPath)
Muestra animación local
Envía comando MOVE_TO al server
    │
    ▼ (apps/server)
Recibe MOVE_TO
Valida con room-engine.validateMovement
Si válido → actualiza state → Colyseus broadcast
Si inválido → rechaza → cliente vuelve a posición correcta
    │
    ▼ (todos los clientes)
Colyseus state sync actualiza posición del avatar
PixiJS renderer actualiza la posición en pantalla
```

---

## Dependencias del monorepo

```
apps/web       → @hotel-exchange/shared
               → @hotel-exchange/room-engine

apps/server    → @hotel-exchange/shared
               → @hotel-exchange/room-engine
               → @hotel-exchange/assets-metadata

packages/room-engine      → (ninguna dependencia interna)
packages/shared           → (ninguna dependencia interna)
packages/assets-metadata  → @hotel-exchange/shared (tipos)
```

---

## Configuración TypeScript

- `tsconfig.base.json` en la raíz define las opciones base
- Cada package extiende el base con su `tsconfig.json`
- `target: ES2022`, `strict: true`, `moduleResolution: bundler`
- Build output en `dist/` de cada package

---

## Testing

- **Unit tests:** `packages/room-engine` usa Vitest
- **Integration tests (futuro):** `apps/server` usará Vitest o Jest
- **E2E (futuro):** Playwright cuando haya UI

```bash
npm run test --workspace=packages/room-engine
npm run test --workspaces --if-present
```
