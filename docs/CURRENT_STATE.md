# Current State — Hotel Exchange Engine

**Última actualización:** 2026-06-07 (FASE 9B)

---

## Estado actual

- [x] FASE 0 — Documentación base
- [x] FASE 1 — Monorepo creado (npm workspaces)
- [x] FASE 2 — Room Engine puro (47 tests)
- [x] FASE 3 — Server base con Colyseus (18 tests)
- [x] FASE 4 — Web base con React + PixiJS + Colyseus client
- [x] FASE 5 — Render isométrico polish
- [x] FASE 6 — Furniture básico visual
- [x] FASE 6.1 — Furniture Visual Polish
- [x] FASE 6.2 — Sprite Asset Pipeline
- [x] FASE 7 — Inventory placeholder
- [x] FASE 8A — Placement Preview Frontend-Only
- [x] FASE 8A.1 — Placement Ghost Visual
- [x] FASE 8B — Place Furniture Server-Authoritative
- [x] FASE 8C — Pickup Furniture
- [x] FASE 8D — Rotate Furniture
- [x] FASE 8E — Move Furniture Server-Authoritative
- [x] FASE 8F — Furniture UX Polish / Stabilization
- [x] FASE 8G — Login & Lobby Retro UI Migration
- [x] FASE 8G.1 — Login & Lobby Visual Match Pass
- [x] FASE 8H — Room Shell UI Redesign
- [x] FASE 9A — PostgreSQL Persistence Foundation
- [x] FASE 9B — Load initial room/inventory/furniture from DB
- [ ] FASE 9C — Persist furniture mutations to DB

---

## Features implementadas

### Room Engine (`packages/room-engine`)
- Decodificación de floorMap string → `Tile[][]`
- Detección de tiles (x=void, 0-9=walkable, b=blocked)
- Footprint de furniture con rotación (0/4=original, 2/6=girado)
- Validación de placement de furniture
- Validación de movimiento de avatar
- Pathfinding BFS (evita furniture bloqueante y tiles no walkables)
- Cálculo de posición isométrica y depth

### Game Server (`apps/server`)
- Colyseus 0.15.x game server con Express + CORS
- `HotelRoom` — room class con state sincronizado
- `HotelRoomState` — schema Colyseus (users, furniture, chatMessages)
- `HotelRoomService` — lógica pura testeable sin Colyseus
- Room hardcodeada: `exchange_lobby_01` (12×12 octágono, spawn 5,5)
- Command `MOVE_TO` — valida con room-engine, server es autoritativo
- Command `SEND_CHAT` — validación (no vacío, max 140 chars, trim)
- Error reporting al cliente: `ERROR_MESSAGE` con code y message
- Usuarios fake por `options.username` en onJoin (sin auth real)
- FASE 6: furniture inicial en `state.furniture` sin DB, creado desde `apps/server/src/data/initialRoomFurniture.ts`
- FASE 6: `green_leather_sofa` en `(3,4)`, `dark_wood_coffee_table` en `(5,6)`, `red_executive_chair` en `(8,5)`
- FASE 6: movimiento server-authoritative rechaza tiles ocupados por furniture con `blocksMovement=true`
- FASE 6 regression fix: `apps/server/tsconfig.json` usa `useDefineForClassFields=false` para que `@colyseus/schema` serialice users/furniture a clientes
- FASE 6.2: `table_silo_med` se agrega al furniture inicial en `(7,7)` si el catálogo lo contiene
- FASE 7: inventario en memoria por `sessionId` publicado en `state.inventories`
- FASE 7: seed por username (`trader`, `broker`, default), validado contra `FURNITURE_CATALOG`
- FASE 7: `onLeave` remueve usuario e inventario del state
- FASE 8B: command `PLACE_FURNITURE` — valida inventory + placement, crea furniture `placed-N`, decrementa inventory, sync a todos los clientes
- FASE 8C: command `PICKUP_FURNITURE` — valida ownership (no system furniture), elimina furniture, incrementa inventory, sync a todos los clientes
- FASE 8D: command `ROTATE_FURNITURE` — valida ownership, rotación válida (0/2/4/6), footprint con self-exclusion; actualiza `rotation` en state (en lugar de delete+set); frontend muestra botón Rotate en context menu (nextRotation = (current + 2) % 8)
- FASE 8E: command `MOVE_FURNITURE` — valida ownership (no system), payload `{furnitureId, x, y, rotation?}`, placement con self-exclusion; actualiza `x/y/rotation` en state in-place; no toca inventory; frontend: botón Move (primero en context menu), banner "Moving: {name}", ghost preview con self-exclusion igual que placement, click confirma, ESC/right-click cancela
- FASE 8F: UX polish — context menu backdrop (click fuera cierra), auto-cierre si furniture desaparece, highlight cian del furniture seleccionado (`selectionLayer`), cursor polish (own furniture=pointer, foreign=default, structural block=not-allowed, placement valid=pointer, invalid=not-allowed), error banner flex con close button + código en debug, logs de comandos en ROOM_DEBUG
- FASE 8G: migración visual Login + Lobby — `LoginPage.tsx` retro window azul con fondo `home.jpg`, logo, badge managers, password visual-only, botón amarillo; `LobbyPage.tsx` Hotel Navigator con 5 room cards (solo Main Lobby activo), scanlines CSS; CSS refactorizado con clases retro
- FASE 8G.1: visual match pass — ventana login más grande (420px) crema con borde negro duro; logo "HOTEL EXCHANGE" amarillo/dorado con sombra pixel azul; inputs fondo crema `#fff7d7` con sombra inset; botón amarillo con gradiente y box-shadow naranja; lobby Navigator crema/café con cards en grid 2 columnas, franja lateral de color por sala, badges OPEN/COMING SOON, botón Enter amarillo; overlay azul marino más denso en ambas pantallas
- FASE 8H: RoomPage rediseñada como cliente social retro/pixel con topbar, sidebar izquierda, canvas central checkerboard, inventory flotante y chat/online flotante; UI-only sin cambios server
- FASE 9A: PostgreSQL foundation agregada: `docker-compose.yml`, `.env.example`, `apps/server/src/db`, migración SQL inicial, seed idempotente, repositorios base y tests aislados.
- FASE 9B: `HotelRoom` carga room/catalog/room_furniture inicial desde DB cuando `DATABASE_URL` está disponible, con fallback seguro a memoria. `onJoin` busca/crea user DB, carga inventory por `dbUserId` y lo publica bajo `sessionId`. Las mutaciones Place/Pickup/Rotate/Move siguen siendo memoria runtime y no escriben DB.

### DB Foundation (`apps/server/src/db`)
- Cliente `pg` en `client.ts` con `DATABASE_URL` requerido solo al ejecutar operaciones DB.
- Migraciones SQL propias en `migrations/`, ejecutadas por `migrate.ts` y registradas en `schema_migrations`.
- Schema FASE 9A: `users`, `rooms`, `furniture_catalog`, `room_furniture`, `user_inventory`.
- Seeds idempotentes en `seed.ts`:
  - users `trader` / `broker`;
  - room `exchange_lobby_01` desde `packages/shared`;
  - catalog completo desde `packages/assets-metadata`;
  - inventory trader/broker.
- No se seedéa `room_furniture` todavía: FASE 9B usa `createInitialFurniture(...)` como fallback si la tabla está vacía.
- Repositorios preparados: user, room, furniture catalog, inventory y room furniture.

### Runtime DB bootstrap (`apps/server/src/rooms`)
- Nuevo `RoomPersistenceLoader.ts`:
  - `loadRoomBootstrap` carga `rooms`, `furniture_catalog` y `room_furniture`;
  - `loadUserBootstrap` busca/crea user DB y carga `user_inventory`;
  - exports de mapping para tests (`mapRoomDbRowToRoomModel`, `mapFurnitureCatalogDbRowsToCatalog`, `mapRoomFurnitureDbRowToRuntime`, `mapInventoryDbRowsToRecords`).
- `HotelRoom.onCreate`:
  - con DB disponible: carga `exchange_lobby_01` desde DB;
  - si DB falta/falla: usa `EXCHANGE_LOBBY_01`, `FURNITURE_CATALOG` e `initialRoomFurniture` en memoria;
  - si `room_furniture` DB está vacío: conserva room/catalog DB y usa `initialRoomFurniture` para poblar el lobby.
- `HotelRoom.onJoin`:
  - mantiene `RoomUser.userId`, `UserInventoryState.userId` y ownership runtime como `sessionId`;
  - guarda `dbUserId` solo como dato interno de `HotelRoomService`;
  - inventory vacío/fallido vuelve al seed en memoria.
- Logs:
  - `[Persistence] Loaded room exchange_lobby_01 from DB`
  - `[Persistence] Using in-memory fallback for room exchange_lobby_01: <reason>`
  - `[Persistence] Loaded inventory for trader from DB`
  - `[Persistence] Using in-memory inventory fallback for trader: <reason>`

### Shared (`packages/shared`)
- `types.ts` — Direction, ChatMessage, UserSnapshot, FurnitureSnapshot, ErrorPayload
- FASE 7: `InventoryItemSnapshot`, `UserInventorySnapshot`
- `commands.ts` — CMD constants + payload types para todos los commands
- `events.ts` — EVT constants

### Web Client (`apps/web`)
- React 18 + Vite 5 + TypeScript
- PixiJS 7.x — canvas isométrico del room
- colyseus.js 0.15.x — WebSocket state sync con el server
- LoginPage → LobbyPage → RoomPage (state machine sin router)
- Floor isométrico renderizado desde `EXCHANGE_LOBBY_01` (shared)
- Avatares con círculos de color diferenciados (yo=amarillo, otros=azul)
- Click-to-move: screen → tile inverso isométrico → `MOVE_TO` al server
- Chat panel: `SEND_CHAT`, auto-scroll, límite 140 chars
- State sync Colyseus: `room.onStateChange` (primario) + `syncAllUsers` inmediato (fallback) + `users.onAdd/onRemove/onChange`, `chatMessages.onAdd`
- Error banner al recibir `ERROR_MESSAGE` del server
- Variables de entorno: `VITE_COLYSEUS_URL`, `VITE_ROOM_DEBUG`, `VITE_NET_DEBUG`

### Web Client — FASE 5 Polish (`apps/web`)
- Camera Container central — room siempre centrado en el canvas dinámicamente
- ResizeObserver responsive — canvas se adapta al tamaño del contenedor flex
- 5 capas PixiJS: `floor → path → furniture(stub) → overlay → avatar`
- Hover tile: highlight blanco-cian en tiles walkable, rojo en blocked (b/B), sin efecto en x/X
- Cursor `pointer` sobre tiles walkable, `not-allowed` sobre blocked
- Destination tile: highlight verde en tile destino tras click
- Path preview: `findPath` (room-engine BFS) cliente-side → puntos cyan en tiles intermedios
- Destination limpiado automáticamente cuando avatar llega a la posición
- FASE 5 dejo `furnitureLayer` como stub; FASE 6 lo reemplazo por `worldLayer`

### Web Client — FASE 6 Furniture visual (`apps/web`)
- `RoomPage` sincroniza `room.state.furniture` con snapshot inicial + `onAdd/onRemove/onChange`
- `PixiRoomCanvas` pasa furniture a `RoomRenderer.updateFurniture`
- Nuevo `apps/web/src/game/renderers/furnitureRenderer.ts` con placeholders propios para sofa, mesa y silla
- `RoomRenderer` usa `worldLayer` para ordenar furniture + avatars por depth compartido
- `AvatarRenderer` usa `Map` propio por sessionId; no limpia `worldLayer` completo
- Path preview usa `findPath` con furniture actual y `FURNITURE_CATALOG`
- Hover/click consideran no caminables los tiles ocupados por furniture bloqueante
- Debug opcional con `VITE_ROOM_DEBUG=true`: footprint sutil y catalogCode

### Web Client — FASE 6.1 Furniture Visual Polish (`apps/web`)
- `FurnitureRenderer` genera siluetas isométricas desde el footprint completo para alinear sombra, volumen y base visual.
- `green_leather_sofa` usa base 3x1, asiento verde, respaldo visible, brazos laterales y sombra simple.
- `dark_wood_coffee_table` usa tablero café 2x2, prisma bajo y patas simples.
- `red_executive_chair` usa asiento, respaldo, pedestal/base simple y escala 1x1.
- Depth se mantiene con `calculateDepth(furniture.x, furniture.y, footprint) + item.depthOffset`; no se tocaron server, DB, inventory, placement, pickup, rotate ni room-engine.

### Web Client — FASE 6.2 Sprite Asset Pipeline (`apps/web`)
- Carpeta pública: `apps/web/public/assets/furniture/`
- Nuevo `apps/web/src/game/assets/furnitureTextureLoader.ts` carga PNG/WebP con Pixi `Assets.load`, cachea texturas y devuelve `null` en fallos.
- `FurnitureRenderer` intenta renderizar `Sprite` cuando hay textura y mantiene placeholder procedural como fallback inmediato.
- Sprite mode aplica `anchorX`, `anchorY`, `scale`, `renderOffsetX`, `renderOffsetY` y conserva depth por footprint completo.
- Debug opcional con `VITE_ROOM_DEBUG=true`: id, catalogCode, spriteKey, spritePath y render mode.
- Runtime limitado a PNG/WebP/atlas futuro + metadata propia; Nitro/SWF no se ejecutan en runtime.

### Web Client — FASE 7 Inventory placeholder (`apps/web`)
- `RoomPage` sincroniza `room.state.inventories` con `onStateChange`, sync inmediato y listeners de backup.
- La UI muestra solo el inventory local por `room.sessionId`.
- `ClientInventoryItem` se enriquece desde `FURNITURE_CATALOG`: name, quantity, footprint, spritePath y flags.
- Nuevos componentes: `InventoryPanel` e `InventoryItemCard`.
- Boton `Inventory` abre/cierra panel sin reconectar Colyseus ni reiniciar Pixi.
- Preview usa HTML `<img>` con fallback local si `spritePath` no existe.
- Boton `Place` existe como `Coming soon` deshabilitado; no hay placement ni decremento.

### Web Client — FASE 8A Placement Preview Frontend-Only (`apps/web`)
- Botón `Place` activo para items con `quantity > 0`; deshabilitado si `quantity <= 0`.
- Al presionar Place: inventory se cierra, se entra en placement mode y aparece banner superior.
- Banner muestra nombre del item y botón Cancel; ESC y right-click también cancelan.
- `PlacementRenderer` dibuja footprint coloreado sobre `placementLayer` (encima de overlayLayer).
- Footprint verde = posición válida según `validateFurniturePlacement`; rojo = inválida.
- Click-to-move queda deshabilitado mientras placement está activo.
- Click en tile válido loguea `[placement-preview] confirm {catalogCode, x, y, rotation}` sin enviar al server.
- Chat, movement (al cancelar) y furniture visual siguen funcionando sin cambios.
- Frontend preview es solo visual; el server no recibe ningún comando en esta fase.

### Web Client — FASE 8A.1 Placement Ghost Visual (`apps/web`)
- Ghost visual del furniture durante placement preview, semi-transparente (alpha 0.60 válido / 0.38 inválido).
- Ghost usa la misma lógica visual que el furniture real: sprite si está cacheado, procedural si no.
- Nuevo módulo `furnitureVisuals.ts` compartido entre `FurnitureRenderer` y `PlacementRenderer`.
- `drawFurnitureIntoContainer()` exportado desde `furnitureVisuals` — fuente única para shadow + body visual.
- `PlacementRenderer` tiene `footprintG` (footprint colorido) + `ghostContainer` (visual del mueble) persistentes.
- Cache de último tile evita redraw innecesario en cada pixel de mouse move.
- Footprint se dibuja debajo del ghost; ghost se superpone sobre el footprint.

### Web Client — FASE 8H Room Shell UI Redesign (`apps/web`)
- `RoomPage` usa `room-shell`, `hx-topbar`, `hx-sidebar`, `hx-game-area` y `hx-chat-window`.
- Topbar: marca `Hotel Exchange`, room `Main Lobby`, badge de estado y botón `Leave Room`.
- Sidebar izquierda: `Navigator`, `Inventory`, `Shop`, `Me`, `Friends`; solo Inventory abre/cierra panel, el resto queda visual/disabled o usa el flujo existente de leave.
- Canvas central conserva `PixiRoomCanvas` y resize observer; detrás usa checkerboard oscuro pixel.
- Inventory queda como ventana flotante pixel (`pixel-window`) y no reinicia Pixi ni reconecta Colyseus.
- Chat y online users se integran en una ventana flotante inferior izquierda.
- Context menu, error banner y banners de placement/move se adaptan al tema pixel.
- No se tocó server, Colyseus, commands, room-engine, DB ni lógica de furniture.

### Scaffold
- `packages/assets-metadata` — catalog propio con 5 items

---

## Comandos

```bash
# Instalar todas las dependencias
npm install

# Correr TODOS los tests del monorepo
npm run test --workspaces --if-present

# Correr tests del room-engine únicamente
npm run test --workspace=packages/room-engine

# Correr tests del server únicamente
npm run test --workspace=apps/server

# Levantar server en dev (tsx watch) — puerto 2567
npm run dev --workspace=apps/server

# Levantar web en dev (Vite) — puerto 5173
npm run dev --workspace=apps/web

# Levantar PostgreSQL local
docker compose up -d postgres

# Configurar env local para scripts DB
cp .env.example .env

# Aplicar migraciones PostgreSQL
npm run db:migrate --workspace=apps/server

# Insertar seeds idempotentes
npm run db:seed --workspace=apps/server

# Build web (type-check + vite build)
npm run build --workspace=apps/web

# Build de todos los packages
npm run build --workspaces --if-present
```

**Flujo de desarrollo normal:**
1. Terminal 1: `npm run dev --workspace=apps/server`
2. Terminal 2: `npm run dev --workspace=apps/web`
3. Abrir: http://localhost:5173

**DB local opcional para FASE 9B:**
1. `docker compose up -d postgres`
2. `cp .env.example .env`
3. `npm run db:migrate --workspace=apps/server`
4. `npm run db:seed --workspace=apps/server`

Sin `DATABASE_URL`, el gameplay sigue funcionando con fallback en memoria. Con `DATABASE_URL`, FASE 9B carga el bootstrap inicial desde DB; los comandos de furniture aún no persisten cambios.

---

## Resultados de tests

```
packages/room-engine  → 47/47 ✓
packages/assets-metadata → 2/2 ✓
apps/server           → 121/121 ✓  (+11 FASE 9B, 1 smoke DB skipped sin DATABASE_URL_TEST)
apps/web              → (no unit tests — visual/E2E)
Total                 → 170/170 ✓  (+1 skipped opcional)
```

**Build:**
```
npm run build --workspaces --if-present → packages + server + web OK  (FASE 9B)
npm run build --workspace=apps/web → tsc OK + vite build OK  (FASE 9B)
```

**DB smoke FASE 9A:**
```
npm run db:migrate --workspace=apps/server → 001_initial_schema.sql aplicado
npm run db:seed --workspace=apps/server → users=2 rooms=1 furnitureCatalog=5 userInventory=7 roomFurniture=0
```

**DB smoke FASE 9B:**
```
DATABASE_URL_TEST=postgres://hotel_exchange:hotel_exchange@localhost:5432/hotel_exchange npm run test --workspace=apps/server -- tests/dbFoundation.test.ts → 8/8 ✓
```

---

## Siguiente fase recomendada

**FASE 9C — Persist furniture mutations to DB**

FASE 9B ya carga el bootstrap inicial desde DB. El siguiente paso natural es persistir Place/Pickup/Rotate/Move en `room_furniture`/`user_inventory`, manteniendo `HotelRoomService` como autoridad de gameplay y preservando el contrato Colyseus actual.

---

## Archivos clave

| Archivo | Descripción |
|---------|-------------|
| `packages/room-engine/src/types.ts` | Tipos del engine (RoomModel, Tile, etc.) |
| `packages/room-engine/src/floorMap.ts` | decodeFloorMap, tileExists, etc. |
| `packages/room-engine/src/furniture.ts` | getFurnitureFootprint, validateFurniturePlacement |
| `packages/room-engine/src/movement.ts` | validateMovement |
| `packages/room-engine/src/pathfinding.ts` | findPath (BFS) |
| `apps/server/src/rooms/HotelRoomService.ts` | Lógica del server, testeable |
| `apps/server/src/rooms/HotelRoom.ts` | Colyseus Room class |
| `apps/server/src/rooms/RoomPersistenceLoader.ts` | Bootstrap DB/memoria para room, catalog, room_furniture e inventory |
| `apps/server/src/rooms/HotelRoomState.ts` | Colyseus Schema (users, furniture, inventories, chatMessages) |
| `apps/server/src/data/roomModels.ts` | exchange_lobby_01 hardcodeado |
| `apps/server/src/data/initialRoomFurniture.ts` | Furniture inicial validado para FASE 6 |
| `apps/server/src/db/client.ts` | Cliente `pg` y helper `query` para scripts/repositorios DB |
| `apps/server/src/db/migrate.ts` | Runner de migraciones SQL propias |
| `apps/server/src/db/seed.ts` | Seeds idempotentes para users, room, catalog e inventory |
| `apps/server/src/db/migrations/001_initial_schema.sql` | Schema inicial PostgreSQL FASE 9A |
| `apps/server/src/db/repositories/` | Repositorios DB usados por el bootstrap FASE 9B y base para FASE 9C |
| `apps/server/tsconfig.json` | `useDefineForClassFields=false` requerido por `@colyseus/schema` |
| `packages/assets-metadata/src/catalog.ts` | Furniture catalog propio |
| `apps/web/src/components/inventory/InventoryPanel.tsx` | Panel React del inventory con prop onPlace |
| `apps/web/src/components/inventory/InventoryItemCard.tsx` | Card de item con botón Place activo (qty>0) o deshabilitado |
| `apps/web/src/pages/RoomPage.tsx` | Room shell, Colyseus sync, chat, inventory, placement/move UI |
| `apps/web/src/game/renderers/placementRenderer.ts` | Footprint coloreado + ghost visual para placement preview |
| `apps/web/src/game/renderers/furnitureVisuals.ts` | Helpers compartidos: drawing primitives + drawFurnitureIntoContainer |
| `apps/web/src/game/assets/furnitureTextureLoader.ts` | Carga cacheada de texturas furniture PNG/WebP |
| `apps/web/src/game/renderers/avatarRenderer.ts` | Avatares con objetos persistentes por sessionId |
| `apps/web/src/game/renderers/furnitureRenderer.ts` | Placeholders visuales y depth de furniture |
| `docs/ASSET_PIPELINE.md` | Pipeline runtime de assets PNG/WebP/atlas |
| `packages/shared/src/commands.ts` | CMD constants + payloads |
| `packages/shared/src/events.ts` | EVT constants |
