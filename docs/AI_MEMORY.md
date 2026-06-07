# AI Memory — Hotel Exchange Engine

## Propósito
Este archivo registra el progreso del proyecto fase por fase, decisiones técnicas, archivos clave, problemas encontrados y próximos pasos. Debe actualizarse al terminar cada fase.

---

## Stack técnico

| Capa | Tecnología |
|------|-----------|
| Frontend | React + TypeScript + Vite + PixiJS |
| Game server | Node.js 20 + TypeScript + Colyseus 0.15.x |
| DB | PostgreSQL + node-postgres/pg (FASE 9B bootstrap inicial con fallback a memoria) |
| Monorepo | npm workspaces |
| Tests | Vitest 1.6.x |

---

## Fases implementadas

### FASE 0 — Documentación base (2026-06-06)
**Estado:** Completada

- Creados todos los docs base en `docs/`.

---

### FASE 1 — Monorepo base (2026-06-06)
**Estado:** Completada

**Estructura:**
```
hotel-exchange-engine/
  apps/web/          (scaffold)
  apps/server/       (implementado en FASE 3)
  packages/shared/   (implementado en FASE 3)
  packages/room-engine/
  packages/assets-metadata/
  docs/
```

**Decisiones técnicas:**
- npm workspaces (pnpm no disponible en la máquina)
- TypeScript 5.x, target ES2022, moduleResolution "bundler"
- Vitest para tests — IMPORTANTE: el server NO declara vitest como dep propia, usa la del root (evita conflicto con vite/rolldown que requieren Node >=20.19)

---

### FASE 2 — Room Engine puro (2026-06-06)
**Estado:** Completada — 47 tests pasando

**Implementado en `packages/room-engine/src/`:**
- `types.ts` — RoomModel, Tile, FurnitureCatalogItem, RoomFurniture, AvatarState, Point, ValidationResult
- `floorMap.ts` — decodeFloorMap, getTileAt, tileExists, isStructurallyWalkable
- `furniture.ts` — getFurnitureFootprint, getRotatedFootprintDimensions, validateFurniturePlacement
- `movement.ts` — validateMovement
- `pathfinding.ts` — findPath (BFS)
- `isometric.ts` — calculateIsoPosition, calculateDepth

**FloorMap rules:**
- `x` / `X` → tile no existe
- `0`–`9` → tile existe, walkable, height = número
- `b` / `B` → tile existe, bloqueado estructuralmente (no walkable)

**Furniture rotation:**
- rotation 0 / 4 → dimensiones originales (width × height)
- rotation 2 / 6 → dimensiones giradas (height × width)

---

### FASE 3 — Server base con Colyseus (2026-06-06)
**Estado:** Completada — 18 tests pasando

#### Colyseus

- Versión: `colyseus@0.15.57` + `@colyseus/schema@2.0.37`
- Requiere Node.js 20 (compatible con la máquina actual)
- Versión 0.17.x requiere Node >= 22, se eligió 0.15.x deliberadamente

#### Archivos creados

| Archivo | Descripción |
|---------|-------------|
| `apps/server/src/index.ts` | Entrypoint: express + cors + WebSocketTransport + Server |
| `apps/server/src/rooms/HotelRoom.ts` | Colyseus Room class (thin wrapper sobre HotelRoomService) |
| `apps/server/src/rooms/HotelRoomState.ts` | Schema Colyseus: RoomUser, RoomFurnitureState, ChatMessageState, HotelRoomState |
| `apps/server/src/rooms/HotelRoomService.ts` | Lógica pura (testeable sin Colyseus) |
| `apps/server/src/data/roomModels.ts` | exchange_lobby_01 hardcodeado (12×12 octágono) |
| `apps/server/tests/HotelRoomService.test.ts` | 18 tests de integración/unidad |
| `apps/server/vitest.config.ts` | Aliases para resolver packages workspace desde source |
| `packages/shared/src/types.ts` | Direction, UserId, ChatMessage, UserSnapshot, etc. |
| `packages/shared/src/commands.ts` | CMD constants + payload interfaces |
| `packages/shared/src/events.ts` | EVT constants |

#### RoomModel hardcodeado: exchange_lobby_01

```
xxxx0000xxxx   width=12, height=12
xxx000000xxx
xx00000000xx
x0000000000x   spawnX=5, spawnY=5
000000000000
000000000000   spawnDirection=2 (East)
000000000000
000000000000
x0000000000x
xx00000000xx
xxx000000xxx
xxxx0000xxxx
```

#### Arquitectura del server

```
HotelRoom (Colyseus)
  ├── onCreate()  → inicializa HotelRoomState + HotelRoomService + registra handlers
  ├── onJoin()    → HotelRoomService.addUser() + sync a HotelRoomState
  ├── onLeave()   → HotelRoomService.removeUser() + sync a HotelRoomState
  ├── MOVE_TO     → HotelRoomService.handleMoveTo() → validateMovement (room-engine) → actualiza state
  └── SEND_CHAT   → HotelRoomService.handleSendChat() → valida → agrega a chatMessages

HotelRoomService (lógica pura, testeable)
  ├── addUser / removeUser / getUser
  ├── handleMoveTo  → usa validateMovement(@hotel-exchange/room-engine)
  └── handleSendChat → validación: no vacío, max 140 chars, trim
```

#### Commands implementados

| Command | Payload | Implementado |
|---------|---------|-------------|
| MOVE_TO | `{x, y}` | ✓ |
| SEND_CHAT | `{message}` | ✓ |
| PLACE_FURNITURE | `{catalogCode, x, y, rotation}` | definido, no implementado |
| PICKUP_FURNITURE | `{furnitureId}` | definido, no implementado |
| ROTATE_FURNITURE | `{furnitureId, rotation}` | definido, no implementado |

#### Setup del server

```typescript
// Colyseus 0.15.x con Express + WebSocketTransport
const httpServer = createServer(expressApp);
const gameServer = new Server({
  transport: new WebSocketTransport({ server: httpServer }),
});
gameServer.define('hotel_room', HotelRoom);
httpServer.listen(2567);
```

#### CORS permitido para

- `http://localhost:5173` (futuro web Vite)
- `http://localhost:3000`

#### Problemas encontrados y soluciones

1. **Colyseus 0.17.x requiere Node >=22** → Usar Colyseus 0.15.x.
2. **Vitest 4.x instalado localmente en server** (por npm devDependencies) causaba `rolldown binding` error con Node 20 → Solución: NO declarar vitest en server devDependencies. El server usa el vitest 1.6.x del root (hoisted).
3. **`@hotel-exchange/room-engine` no tiene dist/** → vitest no puede resolverlo sin build. Solución: `resolve.alias` en `vitest.config.ts` apuntando a `src/index.ts`.
4. **ESM/CJS interop con Colyseus** → `import { Room } from 'colyseus'` fallaba con `SyntaxError: does not provide an export named 'Room'` cuando el server tenía `"type": "module"`. Colyseus es CJS-only (`main: ./build/index.js`) y sus re-exports con getters no son detectados por el lexer ESM de Node. Solución: remover `"type": "module"` de `apps/server/package.json` y agregar `"module": "CommonJS"` + `"moduleResolution": "node"` al `tsconfig.json` del server. Así tsx usa semántica CJS y `require('colyseus').Room` funciona.
5. **tsx + tsconfig paths: el CWD importa** → tsx resuelve `tsconfig.json` desde el directorio del entry file hacia arriba. `npm run dev` hace cd al workspace antes de ejecutar el script, así tsx encuentra `apps/server/tsconfig.json` y aplica los paths. Invocar tsx.cmd directamente desde el root falla porque tsconfig de root no tiene los mismos paths. Los paths en `tsconfig.json` del server apuntan workspace packages a sus fuentes `.ts` sin necesidad de build previo.

---

### FASE 4 — Web base con React + PixiJS + Colyseus client (2026-06-06)
**Estado:** Completada — build OK, 65/65 tests siguen pasando

#### Stack web

| Librería | Versión | Rol |
|----------|---------|-----|
| React | 18.3.x | UI: login, lobby, chat, users panel |
| Vite | 5.2.x | Dev server (port 5173) + bundler |
| PixiJS | 7.4.x | Canvas isométrico |
| colyseus.js | 0.15.x | WebSocket state sync |
| TypeScript | 5.4.x | Tipos + tsc check (`noEmit: true`) |

#### Archivos creados

| Archivo | Descripción |
|---------|-------------|
| `packages/shared/src/rooms.ts` | `EXCHANGE_LOBBY_01` como `RoomData` — fuente única del floorMap |
| `apps/web/package.json` | deps: react, pixi.js, colyseus.js, vite |
| `apps/web/vite.config.ts` | resolve.alias apunta workspace packages a su src/ |
| `apps/web/tsconfig.json` | noEmit, jsx: react-jsx, paths a workspace packages |
| `apps/web/index.html` | entry point HTML |
| `apps/web/.env.example` | VITE_COLYSEUS_URL, VITE_ROOM_DEBUG, VITE_NET_DEBUG |
| `apps/web/src/main.tsx` | ReactDOM.createRoot → App |
| `apps/web/src/App.tsx` | State machine: login → lobby → room |
| `apps/web/src/styles.css` | Estilos dark/retro, sin framework CSS |
| `apps/web/src/pages/LoginPage.tsx` | Input username, sugeridos: trader/broker |
| `apps/web/src/pages/LobbyPage.tsx` | Botón Enter Main Lobby, Logout |
| `apps/web/src/pages/RoomPage.tsx` | Colyseus connection, chat, users panel |
| `apps/web/src/game/PixiRoomCanvas.tsx` | React wrapper del canvas PixiJS |
| `apps/web/src/game/RoomRenderer.ts` | Application PixiJS, capas, click-to-move |
| `apps/web/src/game/renderers/floorRenderer.ts` | Tiles isométricos con decodeFloorMap |
| `apps/web/src/game/renderers/avatarRenderer.ts` | Círculos con depth sorting |
| `apps/web/src/game/renderers/wallRenderer.ts` | Stub para FASE 5 |
| `apps/web/src/services/colyseusClient.ts` | joinRoom() → Client.joinOrCreate() |
| `apps/web/src/state/session.ts` | saveUsername/loadUsername en localStorage |
| `apps/web/src/types/room.types.ts` | ClientUser, ClientChatMessage, ConnectionStatus |

#### Arquitectura de navegación

```
App.tsx (state machine)
  ├── 'login'  → LoginPage   (username input)
  ├── 'lobby'  → LobbyPage   (room selection)
  └── 'room'   → RoomPage    (juego activo)
                  ├── PixiRoomCanvas (canvas + RoomRenderer)
                  ├── UsersPanel (sidebar React)
                  └── ChatPanel (sidebar React)
```

#### State sync Colyseus 0.15.x (client-side)

```typescript
// Colyseus 0.15.x: onStateChange se dispara ANTES de que joinOrCreate resuelve.
// Al registrar callbacks en .then(), el estado inicial ya fue procesado.
// Solución: usar onStateChange como primario + syncAllUsers inmediato como fallback.

room.onStateChange((state) => { syncAllUsers(state.users); });  // primario: futuras patches
syncAllUsers(room.state.users);                                  // fallback: estado inicial ya en room.state
room.state.users.onAdd = (user, sessionId) => { ... };          // backup: posiciones individuales
room.state.users.onRemove = (user, sessionId) => { ... };
user.onChange = () => { ... };
room.state.chatMessages.onAdd = (msg) => { ... };
room.onMessage('ERROR_MESSAGE', payload => { ... });
```

#### Click-to-move (inverse iso projection)

```typescript
// Dado (pointerX, pointerY) en canvas space:
const relX = pointerX - ISO_OFFSET_X;
const relY = pointerY - ISO_OFFSET_Y;
const a = relX / (TILE_WIDTH / 2);   // = x - y
const b = relY / (TILE_HEIGHT / 2);  // = x + y
const tileX = Math.round((a + b) / 2);
const tileY = Math.round((b - a) / 2);
// → room.send('MOVE_TO', { x: tileX, y: tileY })
```

#### tsconfig.json para web

- `noEmit: true` — tsc solo type-checks, Vite hace el build real
- `allowImportingTsExtensions: true` — paths a .ts files para workspace packages
- `"@hotel-exchange/shared"`: apunta a `packages/shared/src/index.ts`
- `"@hotel-exchange/room-engine"`: apunta a `packages/room-engine/src/index.ts`
- Vite: mismo mapeo en `resolve.alias` en `vite.config.ts`

#### Cómo correr (dev)

```bash
# Terminal 1 — server
npm run dev --workspace=apps/server
# → http://localhost:2567

# Terminal 2 — web
npm run dev --workspace=apps/web
# → http://localhost:5173
```

#### RoomData compartida

`EXCHANGE_LOBBY_01` se movió de `apps/server/src/data/` a `packages/shared/src/rooms.ts`.
- Server importa desde `@hotel-exchange/shared` y lo usa como `RoomModel` (estructuralmente compatible)
- Web importa desde `@hotel-exchange/shared` directamente
- No hay duplicación del floorMap

---

## Tests totales

| Package | Tests |
|---------|-------|
| packages/room-engine | 47 |
| packages/assets-metadata | 2 |
| apps/server | 31 |
| apps/web | — (visual, sin unit tests) |
| **Total** | **80** |

---

---

### FASE 5 — Render isométrico polish (2026-06-06)
**Estado:** Completada — build OK, 65/65 tests siguen pasando

#### Cambios

| Archivo | Cambio |
|---------|--------|
| `apps/web/src/game/RoomRenderer.ts` | Reescritura: Camera Container, 5 capas, hover, destination, path preview, resize() |
| `apps/web/src/game/renderers/overlayRenderer.ts` | **Nuevo** — hover tile, destination tile, path dots |
| `apps/web/src/game/renderers/floorRenderer.ts` | Polish colores, consistencia visual |
| `apps/web/src/game/PixiRoomCanvas.tsx` | ResizeObserver responsive, container fill |

#### Arquitectura de capas PixiJS

```
app.stage
  └── camera (Container — centrado dinámico)
        ├── floorLayer    — tiles isométricos
        ├── pathLayer     — path preview (dots BFS)
        ├── furnitureLayer — stub vacío (FASE 6)
        ├── overlayLayer  — hover tile, destination tile
        └── avatarLayer   — avatares (sortableChildren=true)
```

#### Camera centering (dinámico)

```typescript
// roomIsoH = (W-1 + H-1) * (TILE_HEIGHT/2) + TILE_HEIGHT
// camera.x = Math.floor(logicalW / 2)   // siempre centrado horizontalmente
// camera.y = Math.floor(Math.max(24, (logicalH - roomIsoH) / 2))
// Para 12×12 a 900×520: camera = (450, 68) — 68px top padding
```

#### Hover & destination tiles

- Todos los renderers usan coords relativas a camera (offsetX=0, offsetY=0)
- `pointerToTile`: resta camera.x/y al pointer → inverse iso → bounds check → tile.exists
- Hover: blanco-cian si walkable, rojo si b/B, null si x/X
- Cursor: `pointer` sobre walkable, `not-allowed` sobre blocked
- Click → destination green highlight + `findPath(roomData, [], {}, myPos, dest)` → path dots
- Path limpiado automáticamente cuando `myPosition === destinationTile`

#### Responsive resize

```typescript
// PixiRoomCanvas: ResizeObserver en el container div
// → renderer.resize(w, h) → app.renderer.resize(w, h) + updateCameraPosition()
// Container div: width:100% height:100% (fills canvas-wrapper flex cell)
```

---

### FASE 6 - Furniture basico visual (2026-06-06)
**Estado:** Completada - build OK, 71/71 tests pasando

#### Alcance mantenido

- No se agrego DB, inventory, placement, pickup, rotate ni marketplace.
- El server sigue siendo autoridad: el cliente solo renderiza `state.furniture`.
- Furniture inicial se crea en memoria al iniciar `HotelRoom`, usando catalogo propio desde `packages/assets-metadata`.

#### Furniture inicial

| ID | Catalog code | Posicion | Rotacion |
|----|--------------|----------|----------|
| `initial-green-leather-sofa` | `green_leather_sofa` | `(3,4)` | `0` |
| `initial-dark-wood-coffee-table` | `dark_wood_coffee_table` | `(5,6)` | `0` |
| `initial-red-executive-chair` | `red_executive_chair` | `(8,5)` | `0` |

`apps/server/src/data/initialRoomFurniture.ts` valida cada instancia con `validateFurniturePlacement` antes de publicarla.

#### Server

- `HotelRoomState` ya tenia `furniture: MapSchema<RoomFurnitureState>`.
- `HotelRoom` ahora llama `createInitialFurniture(EXCHANGE_LOBBY_01, FURNITURE_CATALOG)`, pasa esa lista a `HotelRoomService` y sincroniza `state.furniture`.
- `HotelRoomService.handleMoveTo` ya valida con `validateMovement(roomModel, furniture, catalog, from, to)`, por lo que los muebles bloqueantes impiden caminar sobre su footprint.
- Tests server subieron de 18 a 23: furniture inicial, no-overlap, state Colyseus inicial, movimiento bloqueado y movimiento libre.

#### Web/PixiJS

- `RoomPage` sincroniza `room.state.furniture` con snapshot inicial + `onAdd/onRemove/onChange`, siguiendo el patron de users.
- `PixiRoomCanvas` pasa `furniture` a `RoomRenderer.updateFurniture`.
- Nuevo `apps/web/src/game/renderers/furnitureRenderer.ts`:
  - usa metadata de `FURNITURE_CATALOG`;
  - calcula footprint con `getFurnitureFootprint`;
  - calcula depth con `calculateDepth(..., footprint)`;
  - renderiza placeholders propios para sofa, mesa y silla;
  - muestra footprint/catalogCode solo con `VITE_ROOM_DEBUG=true`.
- `RoomRenderer` reemplazo `furnitureLayer + avatarLayer` por `worldLayer` para ordenar furniture y avatars juntos por `zIndex`.
- Path preview usa `findPath(roomData, furnitureList, FURNITURE_CATALOG, myPosition, destination)`.
- Hover/click marcan como no caminables los tiles ocupados por furniture bloqueante.

#### Regresion reparada

- Sintoma: floor/hover/path visibles, pero avatares y furniture no aparecian.
- Causa raiz: `apps/server/tsconfig.json` no fijaba `useDefineForClassFields=false`; con class fields ES2022, `@colyseus/schema` podia quedar con estado local aparentemente correcto pero sin serializar `roomId`, `users` ni `furniture` hacia clientes.
- Fix: `apps/server/tsconfig.json` ahora usa `useDefineForClassFields: false`.
- Test agregado: `HotelRoom schema serializes users and initial furniture for clients`, con encode/decode de `HotelRoomState`.
- Endurecimiento adicional: `AvatarRenderer` paso a tener `Map` propio por sessionId, igual que `FurnitureRenderer`, para que ningun renderer limpie `worldLayer` completo.
- Debug dev-only: `VITE_ROOM_DEBUG=true` ahora loguea sync de users/furniture, update de renderer, conteo de `worldLayer` y coords de avatars/furniture.

#### Verificacion ejecutada

- `npm run test --workspace=apps/server` -> 24/24.
- `npm run build --workspace=apps/web` -> tsc OK + Vite build OK.
- `npm run test --workspaces --if-present` -> 71/71.

---

### FASE 6.1 - Furniture Visual Polish (2026-06-06)
**Estado:** Completada - build OK, 71/71 tests pasando

#### Alcance mantenido

- Cambio exclusivamente visual en `apps/web/src/game/renderers/furnitureRenderer.ts`.
- No se modifico server, DB, inventory, placement, pickup, rotate ni room-engine.
- No se cambiaron contratos de Colyseus ni catalog metadata.

#### Cambios visuales

- `FurnitureRenderer` ahora deriva una silueta isometrica completa desde el footprint (`getFootprintShape`) y la reutiliza para sombra, volumen y alineacion visual.
- `green_leather_sofa`: placeholder verde con base alineada al footprint 3x1, asiento isometrico, respaldo visible, brazos laterales y sombra simple.
- `dark_wood_coffee_table`: tablero cafe 2x2 como prisma isometrico, patas simples y sombra alineada al footprint.
- `red_executive_chair`: asiento rojo, respaldo, pedestal/base simple y proporciones ajustadas al footprint 1x1.
- El debug opcional se mantiene apagado por defecto con `VITE_ROOM_DEBUG`; cuando esta activo muestra footprint y `catalogCode`.

#### Depth

- Furniture sigue usando `calculateDepth(furniture.x, furniture.y, footprint) + item.depthOffset`, por lo que el orden avatar/furniture depende del footprint completo.
- `worldLayer.sortChildren()` se mantiene como punto unico para ordenar avatares y furniture.

#### Verificacion ejecutada

- `npm run build --workspace=apps/web` -> tsc OK + Vite build OK.
- `npm run test --workspaces --if-present` -> 71/71.

---

### FASE 6.2 - Sprite Asset Pipeline (2026-06-06)
**Estado:** Completada - build OK, 73/73 tests pasando

#### Alcance mantenido

- No se agrego DB, inventory, placement, pickup, rotate ni marketplace.
- No se reimplemento room-engine.
- Cambio server acotado: `createInitialFurniture` ahora puede publicar `table_silo_med` si el catalogo lo contiene, sin cambiar reglas de gameplay.
- El runtime del juego no ejecuta Nitro/SWF ni depende de emuladores; consume PNG/WebP/atlas futuro + metadata propia.

#### Asset pipeline

- Carpeta publica creada: `apps/web/public/assets/furniture/`.
- No se encontro `table_silo_med_icon.png` en `d:\MakingGames`, por lo que se agrego `apps/web/public/assets/furniture/README.md` como guia de ubicacion.
- Nuevo doc `docs/ASSET_PIPELINE.md`:
  - runtime PNG/WebP/atlas;
  - Nitro/SWF solo como fuentes externas offline futuras;
  - diferencia entre catalog icon, room sprite y atlas futuro;
  - pasos para agregar un furniture sprite.

#### Metadata

- `FurnitureCatalogItem` ahora soporta `scale?`, `anchorX?`, `anchorY?`.
- `packages/assets-metadata/src/catalog.ts` agrega `table_silo_med`:
  - `width=2`, `height=2`, `blocksMovement=true`, `canStack=true`;
  - `spriteKey=table_silo_med`;
  - `spritePath=/assets/furniture/table_silo_med_icon.png`;
  - `renderOffsetY=-8`, `scale=1`, `anchorX=0.5`, `anchorY=1`.

#### Web/PixiJS

- Nuevo `apps/web/src/game/assets/furnitureTextureLoader.ts`:
  - carga texturas async con Pixi `Assets.load`;
  - cachea por `spriteKey:spritePath`;
  - cachea fallos para no spamear reintentos;
  - devuelve `null` en fallo y no rompe la escena;
  - loguea loaded/fallback solo con `VITE_ROOM_DEBUG=true`.
- `FurnitureRenderer` ahora soporta:
  - sprite mode si hay textura cacheada/cargada;
  - fallback procedural inmediato mientras carga o si falla;
  - `anchorX`, `anchorY`, `scale`, `renderOffsetX`, `renderOffsetY`;
  - `calculateDepth(furniture.x, furniture.y, footprint) + item.depthOffset`.
- `table_silo_med` usa el placeholder procedural de mesa si el PNG no existe.
- Los renderers siguen usando Maps propios y nunca limpian `worldLayer` completo.

#### Tests

- Nueva suite `packages/assets-metadata/tests/catalog.test.ts`: 2 tests para `table_silo_med` y metadata existente.
- Tests server actualizados para furniture inicial con 4 items cuando el catalogo incluye `table_silo_med`.

#### Verificacion ejecutada

- `npm run build --workspace=apps/web` -> tsc OK + Vite build OK.
- `npm run test --workspace=packages/assets-metadata` -> 2/2.
- `npm run test --workspace=apps/server` -> 24/24.
- `npm run test --workspaces --if-present` -> 73/73.
- Smoke dev: `http://localhost:5173` responde con Hotel Exchange Engine; Colyseus join como `trader` recibe `roomId=exchange_lobby_01`, 1 user y 4 furniture incluyendo `initial-table-silo-med`.

---

### FASE 7 - Inventory Placeholder (2026-06-06)
**Estado:** Completada - build OK, 80/80 tests pasando

#### Alcance mantenido

- Inventario en memoria por usuario/sessionId.
- No se agrego DB, placement, pickup, rotate ni marketplace.
- No se modifico room-engine.
- No hay decremento de inventario: el boton `Place` existe en UI pero queda deshabilitado.

#### Server / Colyseus

- `HotelRoomState` agrega `inventories: MapSchema<UserInventoryState>`.
- `UserInventoryState` contiene `userId` y `items: MapSchema<InventoryItemState>`.
- `InventoryItemState` contiene `catalogCode` y `quantity`.
- `HotelRoomService` mantiene `inventories` en memoria:
  - `createInitialInventoryForUser(username)`;
  - `getInventoryForUser(sessionId)`;
  - cleanup en `removeUser`.
- Seeds validados contra `FURNITURE_CATALOG`:
  - `trader`: sofa, coffee table, chair, `table_silo_med`;
  - `broker`: coffee table, chair, `table_silo_med`;
  - otros: `table_silo_med`, chair.
- `HotelRoom.onJoin` publica inventory con `syncInventoryToState(sessionId)`.
- `HotelRoom.onLeave` remueve `state.inventories[sessionId]`.

#### Shared / Web

- `packages/shared/src/types.ts` agrega `InventoryItemSnapshot` y `UserInventorySnapshot`.
- `apps/web/src/types/room.types.ts` agrega `ClientInventoryItem`.
- `RoomPage` sincroniza `room.state.inventories` con:
  - `onStateChange` como primario;
  - sync inmediato desde `room.state`;
  - `inventories.onAdd/onRemove` y `items.onAdd/onRemove/onChange` como backup.
- La UI toma solo el inventario local (`room.sessionId`) y lo enriquece con metadata de `FURNITURE_CATALOG`.

#### UI

- Nuevos componentes:
  - `apps/web/src/components/inventory/InventoryPanel.tsx`;
  - `apps/web/src/components/inventory/InventoryItemCard.tsx`.
- `RoomPage` agrega boton `Inventory` sin reconectar Colyseus ni reiniciar Pixi.
- Panel muestra nombre, quantity, footprint, badges `SEAT/WALKABLE/STACK/BLOCKS`, preview HTML y boton `Coming soon` deshabilitado.
- Preview usa `<img src={spritePath}>`; si falla, muestra fallback visual y no rompe la UI.

#### Tests

- Tests server suben a 31:
  - seed trader;
  - seed broker;
  - seed guest/default;
  - filtro de catalogCodes existentes;
  - inventory publicado en state;
  - inventory removido en leave;
  - encode/decode serializa inventory.

#### Verificacion ejecutada

- `npm run build --workspace=apps/web` -> tsc OK + Vite build OK.
- `npm run test --workspace=apps/server` -> 31/31.
- `npm run test --workspaces --if-present` -> 80/80.
- Smoke dev: Colyseus join como `trader` recibe inventory con 4 items; join como `broker` recibe inventory con 3 items.

#### Nota de tooling

- No usar `npm run build --workspace=apps/server` como validacion de esta fase: el tsconfig build actual emite artefactos en `packages/*/src` antes de fallar por deprecaciones TS (`baseUrl`, `moduleResolution=node10`). Si se ejecuta por accidente, eliminar los `.js/.d.ts/.map` generados en `packages/*/src` antes del build web.

---

---

### FASE 8A — Placement Preview Frontend-Only (2026-06-06)
**Estado:** Completada — build OK, 80/80 tests pasando

#### Alcance mantenido

- No se tocó el server (PLACE_FURNITURE no implementado).
- No hay decremento de inventario.
- No hay furniture real creado.
- No se modificó room-engine.
- No hay pickup, rotate ni marketplace.
- La validación frontend es preview-only; el server será la autoridad real en FASE 8B.

#### Archivos creados

| Archivo | Descripción |
|---------|-------------|
| `apps/web/src/game/renderers/placementRenderer.ts` | Renderiza footprint coloreado (verde=válido, rojo=inválido) en capa PixiJS propia |

#### Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `apps/web/src/game/RoomRenderer.ts` | `enterPlacementMode / exitPlacementMode`, `updatePlacementGhost`, `handleContextMenu`, `placementLayer`, `contextMenuHandler` |
| `apps/web/src/game/PixiRoomCanvas.tsx` | Props `placementItem`, `onPlacementConfirm`, `onPlacementCancel`; effect que llama a `enterPlacementMode / exitPlacementMode` |
| `apps/web/src/pages/RoomPage.tsx` | Estado `selectedPlacementItem`, banner de colocación, `handlePlace / handlePlacementConfirm / handlePlacementCancel`, ESC key handler |
| `apps/web/src/components/inventory/InventoryPanel.tsx` | Prop `onPlace` propagada a `InventoryItemCard` |
| `apps/web/src/components/inventory/InventoryItemCard.tsx` | Botón Place activo si `quantity > 0`; deshabilitado si `quantity <= 0` |
| `apps/web/src/styles.css` | `.inventory-place-btn`, `.placement-banner`, `.placement-cancel` |

#### Arquitectura de capas PixiJS (actualizada)

```
app.stage
  └── camera (Container)
        ├── floorLayer    — tiles isométricos
        ├── pathLayer     — path preview (dots BFS)
        ├── worldLayer    — furniture + avatares (sortableChildren=true)
        ├── overlayLayer  — hover tile, destination tile
        └── placementLayer — ghost/footprint de placement (nuevo)
```

#### Decisiones técnicas

- Se usó **props** (no forwardRef) para pasar `placementItem / onPlacementConfirm / onPlacementCancel` a `PixiRoomCanvas`, ya que encaja con la arquitectura React existente.
- `placementLayer` va sobre `overlayLayer` para que el ghost siempre sea visible sobre hover y destino.
- La validación usa `validateFurniturePlacement` del room-engine directamente. `RoomData` (shared) es estructuralmente idéntico a `RoomModel` (room-engine) → TypeScript structural typing permite pasar uno donde se espera el otro sin cast.
- Cuando se entra en placement mode, `destinationTile` y `currentPath` se limpian para evitar conflicto visual con el overlay normal.
- Click derecho maneja `contextmenu` event (no `pointerdown button===2`) para poder llamar `e.preventDefault()` y evitar el menú contextual del browser.
- `pointerdown` solo procesa `button === 0` (left click) para evitar que el click derecho dispare movimiento.
- Al presionar Place, el Inventory se cierra automáticamente para dar espacio visual al canvas.
- `handlePlacementConfirm` en `RoomPage` hace `console.log` del payload y setea `selectedPlacementItem(null)` — NO envía comando al server.
- `PlacementRenderer` usa un único `Graphics` persistente que se llama con `.clear()` en cada frame, evitando crear/destruir objetos en cada movimiento del mouse.

#### Flujo de placement

```
Inventory.Place click
  → handlePlace(item)
  → setSelectedPlacementItem(item) + setInventoryOpen(false)
  → PixiRoomCanvas recibe placementItem no-null
  → renderer.enterPlacementMode(item, onConfirm, onCancel)
  → mouse move → updatePlacementGhost(tile)
     → getFurnitureFootprint + validateFurniturePlacement
     → placementRenderer.update(catalogItem, tile, isValid, footprint)
     → footprint dibujado: verde si válido, rojo si inválido

Left click válido → onPlacementConfirmCb → handlePlacementConfirm → log + setSelectedPlacementItem(null)
Left click inválido → no acción
ESC → window keydown handler → setSelectedPlacementItem(null)
Right click → contextmenu handler → onPlacementCancelCb → handlePlacementCancel → setSelectedPlacementItem(null)
Cancel button → handlePlacementCancel → setSelectedPlacementItem(null)
Any cancel → selectedPlacementItem = null → PixiRoomCanvas effect → renderer.exitPlacementMode()
```

#### Validaciones ejecutadas

- `npm run build --workspace=apps/web` → tsc OK + vite build OK.
- `npm run test --workspaces --if-present` → 80/80 ✓ (sin cambios en tests existentes).

---

---

### FASE 8A.1 — Placement Ghost Visual (2026-06-06)
**Estado:** Completada — build OK, 80/80 tests pasando

#### Alcance mantenido

- No se tocó el server.
- No hay placement real, decremento de inventario, pickup, rotate ni marketplace.
- No se modificó room-engine.
- Frontend-only, igual que FASE 8A.

#### Archivos creados

| Archivo | Descripción |
|---------|-------------|
| `apps/web/src/game/renderers/furnitureVisuals.ts` | Helper compartido de visuales: interfaces, helpers geométricos, drawing primitives y `drawFurnitureIntoContainer` |

#### Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `apps/web/src/game/renderers/furnitureRenderer.ts` | Refactorizado para importar de `furnitureVisuals`; eliminada la lógica duplicada de drawing |
| `apps/web/src/game/renderers/placementRenderer.ts` | Ghost visual semi-transparente; `ghostContainer` persistente; parámetro `rotation` en `update()`; cache de último tile para evitar redraw innecesario |
| `apps/web/src/game/RoomRenderer.ts` | `updatePlacementGhost` pasa `this.placementRotation` a `placementRenderer.update()` |

#### Arquitectura de furnitureVisuals.ts

`furnitureVisuals.ts` exporta:
- Interfaces: `ScreenBounds`, `IsoPoint`, `FootprintShape`, `FurniturePosition`
- Geometry helpers: `getScreenBounds`, `getFootprintShape`, `shiftShape`, `scaleShape`, `shiftPoint`, `scalePoint`, `lerpPoint`
- Drawing primitives: `drawIsoPolygon`, `drawIsoDiamond`, `drawDiamond`, `drawSprite`
- Procedural shapes: `drawSofa`, `drawCoffeeTable`, `drawChair`, `drawGenericBlock`
- `drawFurnitureIntoContainer(container, furniture, catalogItem, texture | null): void`
  - Agrega shadow + visual al container sin limpiar ni setear zIndex
  - Usada por `FurnitureRenderer` (furniture real) y `PlacementRenderer` (ghost preview)

#### Decisiones técnicas

- Se extrae `furnitureVisuals.ts` en vez de copiar código. Ambos renderers usan la misma fuente de verdad visual.
- `drawFurnitureIntoContainer` toma `FurniturePosition` (catalogCode, x, y, rotation). Internamente hace `as unknown as RoomFurniture` para `getFurnitureFootprint` — seguro porque la función solo usa x, y, rotation.
- Ghost visual usa `ghostContainer.alpha`: 0.60 si válido, 0.38 si inválido. La alpha afecta shadow + body, dando apariencia semi-transparente natural.
- `PlacementRenderer` tiene un `footprintG` (footprint colorido) y un `ghostContainer` (visual del mueble) persistentes en `placementLayer`. Se renderizan en ese orden: footprint debajo, ghost encima.
- Cache de `lastTile` + `lastIsValid`: evita redraw del ghost en cada pixel de pointer move; solo re-renderiza cuando cambia el tile o la validez.
- Sprite mode: si la textura ya está cacheada, usa sprite. Si no, usa procedural Y dispara `loadFurnitureTexture()` para cachear. En el próximo hover sobre ese tile con textura cargada, se usará sprite automáticamente.
- El `FurnitureRenderer` conserva su lógica de texture-queue con callback para re-render cuando carga async; el ghost no tiene este callback (acepta que se muestre procedural hasta el próximo hover).

#### Validaciones ejecutadas

- `npm run build --workspace=apps/web` → tsc OK + vite build OK.
- `npm run test --workspaces --if-present` → 80/80 ✓.

---

---

### FASE 8B — Place Furniture Server-Authoritative (2026-06-06)
**Estado:** Completada — build OK, 48/48 tests server pasando (17 tests nuevos)

#### Alcance implementado

- `PLACE_FURNITURE` command recibido por el server y validado.
- Server es la autoridad: valida inventario + placement antes de aceptar.
- Furniture nuevo creado con ID único `placed-N` (secuencia ascendente).
- Inventario decrementado (item queda en lista con quantity=0).
- Todos los clientes ven el nuevo furniture via Colyseus state sync.
- Errores no modifican estado.
- No hay DB, pickup, rotate ni marketplace.

#### Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `apps/server/src/rooms/HotelRoomService.ts` | `handlePlaceFurniture`: valida usuario/catalog/inventory/placement, genera ID, agrega furniture, decrementa inventory |
| `apps/server/src/rooms/HotelRoom.ts` | Registra handler `CMD.PLACE_FURNITURE`, llama `handlePlaceFurniture`, sync furniture + inventory al state |
| `apps/web/src/pages/RoomPage.tsx` | `handlePlacementConfirm` ahora envía `room.send(CMD.PLACE_FURNITURE, payload)` en vez de hacer `console.log` |
| `apps/server/tests/HotelRoomService.test.ts` | 17 tests nuevos: 13 de service + 4 de HotelRoom Colyseus integration |

#### Errores de `handlePlaceFurniture`

| Código | Condición |
|--------|-----------|
| `NOT_JOINED` | `userId` no está en la sala |
| `INVALID_CATALOG` | `catalogCode` no existe en el catálogo |
| `NOT_IN_INVENTORY` | El usuario no tiene ese item en inventario |
| `INSUFFICIENT_QUANTITY` | `quantity <= 0` |
| `INVALID_PLACEMENT` | `validateFurniturePlacement` retorna `valid=false` |

#### Flujo completo de placement (FASE 8B)

```
Inventory.Place click
  → handlePlace(item)
  → setSelectedPlacementItem(item) + setInventoryOpen(false)
  → PixiRoomCanvas.enterPlacementMode → ghost preview activo

Left click en tile válido:
  → onPlacementConfirmCb(catalogCode, x, y, rotation)
  → handlePlacementConfirm → room.send(CMD.PLACE_FURNITURE, payload)
  → setSelectedPlacementItem(null) → exitPlacementMode

Server recibe PLACE_FURNITURE:
  → HotelRoom.handlePlaceFurniture (validación payload)
  → HotelRoomService.handlePlaceFurniture:
       1. validar usuario
       2. validar catalogCode en catalog
       3. validar item en inventory
       4. validar quantity > 0
       5. validateFurniturePlacement (room-engine)
       6. crear furniture id=placed-N, push a this.furniture
       7. inventoryItem.quantity -= 1
  → si ok: state.furniture.set(id, stateFurniture)
  → syncInventoryToState(sessionId)
  → todos los clientes reciben el nuevo furniture + inventory actualizado
```

#### Decisiones técnicas

- `placementSequence` es un contador privado de `HotelRoomService`. Cada instancia de service tiene su propia secuencia (no global), lo cual es correcto para una sala Colyseus (una instancia de service por sala).
- El item de inventario **se mantiene** en la lista con `quantity=0` después del decremento. Esto permite que el cliente vea el item agotado (botón Place deshabilitado).
- `syncInventoryToState` reconstruye el `UserInventoryState` completo — simple y correcto para la escala actual (sin DB, sin muchos items).
- La validación de payload en `HotelRoom` es `typeof x !== 'number'` en vez de `x == null` para atrapar NaN y undefined a la vez.
- Tests de HotelRoom usan `(room as any).handlePlaceFurniture(client, msg)` — patrón consistente con los otros tests de la suite que prueban métodos privados de HotelRoom.
- En tests, tile (1,4) es el tile de referencia para `EXCHANGE_LOBBY_01` (row 4 = `000000000000`, sin furniture inicial ocupando esa posición).

#### Validaciones ejecutadas

- `npm run test --workspace=apps/server` → 48/48 ✓ (17 tests nuevos de FASE 8B).
- `npm run build --workspace=apps/web` → tsc OK + vite build OK.

---

### FASE 8C — Pickup Furniture Server-Authoritative (2026-06-06)
**Estado:** Completada — build OK, 64/64 tests server (16 tests nuevos)

#### Alcance implementado

- `PICKUP_FURNITURE` command recibido por el server y validado.
- Solo el owner puede recoger su furniture (NOT_OWNER si es ajeno).
- System furniture (ownerUserId = 'system' o vacío) no se puede recoger (SYSTEM_FURNITURE).
- Furniture eliminado de la room; inventory incrementado.
- Si el item no estaba en inventory, se crea con quantity=1.
- Todos los clientes ven desaparecer el furniture via Colyseus state sync.
- Inventory UI refleja quantity actualizada; Place se reactiva.
- Click sobre furniture propio abre context menu HTML (no Pixi).
- Click sobre floor sigue moviendo avatar (sin regresión).

#### Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `apps/server/src/rooms/HotelRoomService.ts` | `handlePickupFurniture`: valida usuario/payload/furniture/ownership/catalog, elimina furniture, incrementa inventory |
| `apps/server/src/rooms/HotelRoom.ts` | Registra handler `CMD.PICKUP_FURNITURE`, llama `handlePickupFurniture`, sync state |
| `apps/web/src/game/RoomRenderer.ts` | `getFurnitureAtTile`, `setFurnitureClickCallback`, `onFurnitureClickCb`, update `handleClick` |
| `apps/web/src/game/PixiRoomCanvas.tsx` | Prop `onFurnitureClick`, ref estable, wire a `renderer.setFurnitureClickCallback` |
| `apps/web/src/pages/RoomPage.tsx` | Estado `furnitureMenu`, `handleFurnitureClick`, `handlePickup`, ESC handler, context menu JSX, cierra menú en tile click y enter placement |
| `apps/web/src/styles.css` | `.furniture-context-menu`, `.context-menu-item`, `.context-menu-cancel` |
| `apps/server/tests/HotelRoomService.test.ts` | 16 tests nuevos: 11 de service + 4 de HotelRoom Colyseus integration |

#### Errores de `handlePickupFurniture`

| Código | Condición |
|--------|-----------|
| `NOT_JOINED` | `userId` no está en la sala |
| `INVALID_PAYLOAD` | `furnitureId` vacío o no es string |
| `FURNITURE_NOT_FOUND` | `furnitureId` no existe en `this.furniture` |
| `SYSTEM_FURNITURE` | `ownerUserId` es `''` o `'system'` |
| `NOT_OWNER` | `ownerUserId !== userId` |
| `INVALID_CATALOG` | `catalogCode` no existe en el catálogo |

#### Arquitectura de click detection

```
Canvas pointerdown (DOM)
  → RoomRenderer.handleClick(e)
      → placement mode check (early return if active)
      → pointerToTile(e) → tile | null
      → if tile && !tile.walkable:
           getFurnitureAtTile(x, y) → RoomFurniture | null
           if furniture.ownerUserId === mySessionId:
             onFurnitureClickCb(id, ownerUserId, clientX, clientY)
           return
      → if tile.walkable:
           movement logic (unchanged)
```

`getFurnitureAtTile` itera `furnitureList` y usa `getFurnitureFootprint` para chequear si el tile cae dentro del footprint de algún furniture. Es tile-based (no screen-space), coherente con el sistema isométrico.

#### Decisiones técnicas

- Hit detection es tile-based (no screen-space PixiJS interactivity). Se determina qué furniture hay en el tile no-walkable clicado. Más simple y sin dependencia de PixiJS bounds.
- `getFurnitureAtTile` itera la lista entera de furniture (O(n)) — aceptable para la escala actual (< 50 furniture).
- El context menu es HTML React (no Pixi) positioned con `position: fixed, left: clientX, top: clientY`. No requiere transformación de coordenadas.
- `setFurnitureClickCallback` se llama en el mount effect de `PixiRoomCanvas`, después de crear el renderer pero antes de `renderFloor`. La ref estable garantiza que la callback siempre usa el `handleFurnitureClick` más reciente.
- Al hacer click en floor (tile walkable), `setFurnitureMenu(null)` cierra cualquier menú abierto antes de enviar MOVE_TO.
- Al entrar en placement mode, `setFurnitureMenu(null)` cierra el menú.

#### Validaciones ejecutadas

- `npm run test --workspace=apps/server` → 64/64 ✓ (16 tests nuevos FASE 8C).
- `npm run build --workspace=apps/web` → tsc OK + vite build OK.
- `npm run test --workspaces --if-present` → 113/113 ✓.

---

---

### FASE 8D — Rotate Furniture Server-Authoritative (2026-06-06)
**Estado:** Completada — build OK, 83/83 tests server (+19 tests nuevos)

#### Alcance implementado

- `ROTATE_FURNITURE` command recibido y validado por el server.
- Validaciones: NOT_JOINED, INVALID_PAYLOAD, FURNITURE_NOT_FOUND, SYSTEM_FURNITURE, NOT_OWNER, INVALID_CATALOG, INVALID_ROTATION, INVALID_PLACEMENT.
- Rotaciones válidas: 0, 2, 4, 6. Set `VALID_ROTATIONS = new Set([0, 2, 4, 6])`.
- Self-exclusion: `otherFurniture = this.furniture.filter(f => f.id !== furnitureId)` para que el furniture no colisione consigo mismo.
- No-op si misma rotación: retorna ok inmediatamente.
- State sync in-place: `stateFurniture.rotation = result.data.rotation` (NO delete+set).
- Frontend: botón "Rotate" en context menu, `nextRotation = (f.rotation + 2) % 8`.

#### Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `packages/shared/src/commands.ts` | `ROTATE_FURNITURE` + `RotateFurniturePayload` |
| `apps/server/src/rooms/HotelRoomService.ts` | `handleRotateFurniture` con cadena de validación completa |
| `apps/server/src/rooms/HotelRoom.ts` | Handler `CMD.ROTATE_FURNITURE`, state sync in-place |
| `apps/web/src/pages/RoomPage.tsx` | `handleRotate`, botón Rotate en context menu |
| `apps/server/tests/HotelRoomService.test.ts` | 19 tests nuevos |

---

### FASE 8E — Move Furniture Server-Authoritative (2026-06-06)
**Estado:** Completada — build OK, 103/103 tests server (+20 tests nuevos)

#### Alcance implementado

- `MOVE_FURNITURE` command recibido y validado por el server. Distinto de `MOVE_TO` (avatar).
- Payload: `{ furnitureId: string; x: number; y: number; rotation?: number }`.
- Validaciones: NOT_JOINED, INVALID_PAYLOAD, FURNITURE_NOT_FOUND, SYSTEM_FURNITURE, NOT_OWNER, INVALID_CATALOG, INVALID_ROTATION (si rotation dado), INVALID_PLACEMENT.
- `finalRotation = rotation !== undefined ? rotation : furniture.rotation` (preserva rotación actual si no se especifica).
- Self-exclusion: `otherFurniture = this.furniture.filter(f => f.id !== furnitureId)`.
- State sync in-place: `stateFurniture.x/y/rotation` (NO delete+set).
- Move NO toca inventory.
- Frontend: botón "Move" como primer ítem del context menu, banner "Moving: {name}", ghost preview con self-exclusion (igual que placement), click confirma, ESC/right-click cancela.
- Move mode y placement mode son mutuamente excluyentes.

#### Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `packages/shared/src/commands.ts` | `MOVE_FURNITURE` + `MoveFurniturePayload` |
| `apps/server/src/rooms/HotelRoomService.ts` | `handleMoveFurniture` con cadena completa |
| `apps/server/src/rooms/HotelRoom.ts` | Handler `CMD.MOVE_FURNITURE`, state sync in-place |
| `apps/web/src/game/RoomRenderer.ts` | `enterMoveMode`, `exitMoveMode`, `updateMoveGhost`, `activeMoveFurniture` fields, handleClick/handlePointerMove/handleContextMenu actualizados |
| `apps/web/src/game/PixiRoomCanvas.tsx` | Props `moveFurniture`, `onMoveConfirm`, `onMoveCancel`; refs estables; effect de move mode |
| `apps/web/src/pages/RoomPage.tsx` | Estado `selectedMoveFurniture`, ESC handler, `handleMove/handleMoveConfirm/handleMoveCancel`, banner de move, botón Move en context menu, props a PixiRoomCanvas |
| `apps/server/tests/HotelRoomService.test.ts` | 20 tests nuevos (service unit + Colyseus integration) |

#### Patrones clave

- **Self-exclusion en RoomRenderer**: `updateMoveGhost` filtra `this.furnitureList.filter(f => f.id !== this.activeMoveFurniture!.id)` antes de llamar `validateFurniturePlacement`.
- **Ghost reutiliza PlacementRenderer**: `enterMoveMode` llama `enterPlacementMode` internamente con los parámetros del furniture a mover; `exitMoveMode` llama `exitPlacementMode`.
- **Colyseus integration test destination**: usar (2,4) no (3,4) porque la posición (3,4) está ocupada por el sofa inicial.

---

### FASE 8F — Furniture UX Polish / Stabilization (2026-06-06)
**Estado:** Completada — build OK, 152/152 tests (sin cambios server)

#### Alcance implementado

No se agregaron features nuevas. Solo UX polish y estabilización.

#### Context menu

- **Backdrop invisible** (`position: fixed; inset: 0; z-index: 199`) detrás del menú: cualquier click fuera del menú cierra el menú via `onPointerDown` del backdrop.
- Right-click en backdrop también cierra (`onContextMenu`).
- `onPointerDown={(e) => e.stopPropagation()}` en el menú evita que clicks dentro se propaguen.
- **Auto-cierre si furniture desaparece**: `useEffect` en RoomPage observa `furniture` y `furnitureMenu`; si `furnitureMenu.furnitureId` ya no existe en el array, `setFurnitureMenu(null)`.

#### Selected furniture highlight

- Nueva capa `selectionLayer` en `RoomRenderer` entre `overlayLayer` y `placementLayer` (6 capas total).
- `setSelectedFurniture(id: string | null)` método público — llamado desde `PixiRoomCanvas.tsx` via effect sobre `selectedFurnitureId` prop.
- `renderSelectionLayer()` dibuja footprint cyan tenue (lineStyle 2px `0x44bbff` alpha 0.85, fill alpha 0.10) usando `getFurnitureFootprint`.
- `updateFurniture()` llama `renderSelectionLayer()` al final para mantener el highlight sincronizado cuando el furniture rota o se mueve.
- `selectedFurnitureId` pasado desde RoomPage como `furnitureMenu?.furnitureId ?? null`.

#### Cursor polish

`handlePointerMove` actualizado:
- **Placement/move mode**: ghost update se ejecuta ANTES de setear cursor (usa `lastPlacementValid`):
  - tile válido → `pointer`
  - tile inválido → `not-allowed`
  - sin tile → `default`
- **Modo normal**:
  - tile walkable → `pointer`
  - tile con own furniture → `pointer`
  - tile con foreign/system furniture → `default`
  - tile `b` estructural → `not-allowed`
  - sin tile → `default`

#### lastPlacementValid

Nuevo campo `lastPlacementValid: boolean` en `RoomRenderer`.
- `updatePlacementGhost`: sets `true`/`false` según `result.valid && quantity > 0`. Falso en early returns.
- `updateMoveGhost`: sets `true`/`false` según `result.valid`. Falso en early returns.
- Cursor placement/move lo lee después de que el ghost se actualiza.

#### Error banner

- Flex layout con `room-error-message` (flex: 1) y botón close (`room-error-close`).
- Nuevo `serverErrorCode` state. `ERROR_MESSAGE` handler guarda `payload.code`.
- Con `ROOM_DEBUG=true`: muestra `[CODE]` en el banner y loguea `code + message` en consola.
- Botón ✕ cierra el banner inmediatamente.
- Auto-dismiss en 3500ms sigue activo.

#### Debug logs

Con `VITE_ROOM_DEBUG=true` se agregan logs en RoomPage para:
- `ROTATE_FURNITURE` payload
- `PICKUP_FURNITURE` payload
- `MOVE_FURNITURE` payload
- `PLACE_FURNITURE` payload
- `ERROR_MESSAGE` code + message (desde `ERROR_MESSAGE` handler)
- `setSelectedFurniture(id)` en RoomRenderer

#### Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `apps/web/src/game/RoomRenderer.ts` | `selectionLayer`, `selectedFurnitureId`, `lastPlacementValid`, `setSelectedFurniture`, `renderSelectionLayer`, cursor polish, ghost-before-cursor reorder |
| `apps/web/src/game/PixiRoomCanvas.tsx` | Prop `selectedFurnitureId`, effect que llama `renderer.setSelectedFurniture` |
| `apps/web/src/pages/RoomPage.tsx` | `serverErrorCode` state, backdrop, auto-cierre furniture desaparecido, error banner flex+close, debug logs, `selectedFurnitureId` prop a PixiRoomCanvas |
| `apps/web/src/styles.css` | `.context-menu-backdrop`, `.room-error-banner` flex, `.room-error-close`, `.room-error-code` |

---

### FASE 8G — Login & Lobby Retro UI Migration (2026-06-06)
**Estado:** Completada — build OK, 152/152 tests sin cambios

#### Alcance implementado

Migración visual pura de LoginPage y LobbyPage al estilo retro Habbo / Hotel Navigator.
No se modificó server, Colyseus, furniture logic, room-engine ni tests.

#### Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `apps/web/public/home.jpg` | Copiado desde `hotel-exchange/frontend/public/home.jpg` — background de Login y Lobby |
| `apps/web/src/pages/LoginPage.tsx` | Reescrito con retro window estilo Habbo (blue header, yellow X decorativo, logo, managers badge, password visual-only, yellow Enter button) |
| `apps/web/src/pages/LobbyPage.tsx` | Reescrito con Hotel Navigator (5 room cards, solo Main Lobby activo, tabs, scanlines) |
| `apps/web/src/styles.css` | Reemplazadas secciones `.login-page`/`.lobby-page` por clases retro: `.login-screen`, `.retro-window`, `.navigator-screen`, `.navigator-window`, y todos sus descendientes |

#### Visual — LoginPage

- Full viewport `background-image: url('/home.jpg')` con overlay negro semitransparente.
- `.retro-window`: ventana gris estilo Windows 9x con `inset box-shadow`.
- `.retro-window-header`: gradiente azul `#1a4a9e → #2a5abf`, título blanco, X amarillo decorativo (`aria-hidden`).
- `.retro-hotel-logo`: logo "HOTEL EXCHANGE" en azul oscuro, subtitle 10px uppercase, badge "0 managers online" fondo azul / texto amarillo.
- `.retro-field input[type="text"]`: fondo blanco, borde `inset`, override del dark theme global.
- `.retro-password-dots`: div decorativo con `••••••••` (no input real, no auth).
- `.btn-retro-suggestion`: estilo Windows 9x, hover azul.
- `.retro-enter-btn`: botón amarillo (#f0c040), uppercase, `box-shadow: 2px 2px 0 #885500`.
- Validación, Enter key y sugerencias trader/broker conservadas intactas.

#### Visual — LobbyPage

- Full viewport `background-image: url('/home.jpg')` con overlay + scanlines CSS (`repeating-linear-gradient`).
- `.navigator-window`: misma paleta retro gris/azul que login.
- Header: "HOTEL NAVIGATOR" eyebrow + "Choose a room" title, botón Exit amarillo.
- Subheader: "Welcome, {username}" + Refresh button deshabilitado.
- Tabs: Public Rooms (active), Staff Picks (disabled), Events (disabled).
- 5 room cards:
  - Main Lobby (`exchange_lobby_01`) — dot verde, botón Enter activo → `onEnterRoom`
  - Trading Floor, Startup District, Crypto Plaza, Santiago Exchange — dot gris, botón Soon disabled
- Footer: "Hotel Exchange Engine · Public Beta"
- `onLogout` conservado en botón Exit.

#### Verificación ejecutada

- `npm run build --workspace=apps/web` → tsc OK + vite build OK.
- `npm run test --workspaces --if-present` → 152/152 ✓.

---

### FASE 8G.1 — Login & Lobby Visual Match Pass (2026-06-06)
**Estado:** Completada — build OK, 152/152 tests sin cambios

#### Alcance implementado

Visual-only pass sobre FASE 8G. Mismo flujo funcional, diseño mucho más vivo.
No se tocó server, Colyseus, furniture logic, room-engine, ni tests.

#### Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `apps/web/src/pages/LobbyPage.tsx` | Reescrito: 5 room cards en grid 2 columnas, cada una con franja lateral de color, nombre, descripción, badges, botón Enter/Coming Soon |
| `apps/web/src/styles.css` | Secciones login y navigator reemplazadas completas (FASE 8G.1) |

#### Visual — LoginPage (cambios sobre FASE 8G)

- Ventana más grande (420px) y crema (`#faf5e4`), borde negro duro 3px + box-shadow 5px.
- Header azul vertical `#3b82c4 → #2f6fb0`, borde inferior `#1a4a80`.
- Botón X amarillo `#ffd84a` con borde negro, box-shadow naranja.
- Logo "HOTEL EXCHANGE" en amarillo/dorado (`#ffd84a`), texto-sombra en 2 capas azul/navy para efecto pixel.
- Subtitle color café oscuro `#7a6e50`, uppercase.
- Badge "0 managers online" verde oscuro fondo + texto `#a0ffb0`.
- Inputs fondo crema `#fff7d7`, borde `2px solid #111`, inset shadow `#d0c098`.
- Sugerencias: botones con borde 2px + box-shadow, hover crema claro.
- Botón "Enter Lobby" gradiente `#ffd84a → #e2a917`, borde negro 3px, box-shadow naranja 4px.

#### Visual — LobbyPage (cambios sobre FASE 8G)

- Ventana hasta 680px, fondo crema café `#f0ead8`, borde negro 3px, shadow 6px.
- Header mismo azul que login + eyebrow en amarillo `#ffd84a` con sombra pixel.
- Botón Exit: gradiente amarillo, borde negro, shadow naranja.
- Subheader café `#ddd5b8`; Refresh azul celeste decorativo.
- Tabs: fondo `#c8c0a4`; activa `#f0ead8` con borde-bottom que se conecta al body.
- Body: gradiente `#e8e0c4 → #f4eedc` conteniendo el grid.
- 5 room cards en `grid-template-columns: repeat(2, 1fr)` — fondo crema, borde negro, shadow.
- Cada card: franja de color en el top (6px), nombre, descripción 10px, badges de size/online/status.
- Badge OPEN verde / COMING SOON gris.
- Botón Enter: gradiente amarillo, borde negro, shadow naranja.
- Botón Coming Soon: gris opaco disabled.
- Footer café oscuro, borde top negro 2px.
- Responsive: 1 columna bajo 760px.

#### Colores clave

| Uso | Color |
|-----|-------|
| Header titlebar | `#3b82c4 / #2f6fb0` (gradiente) |
| Botón/acción principal | `#ffd84a / #e2a917` (gradiente) |
| Fondo ventana | `#faf5e4 / #f0ead8` (crema) |
| Input / card | `#fff7d7 / #fff8e8` (crema claro) |
| Franja Main Lobby | `#22a86c` (verde) |
| Franja Trading Floor | `#3b82c4` (azul) |
| Franja Startup District | `#e07b39` (naranja) |
| Franja Crypto Plaza | `#7b3bc4` (violeta) |
| Franja Santiago Exchange | `#c43b5a` (rojo) |

#### Verificación ejecutada

- `npm run build --workspace=apps/web` → tsc OK + vite build OK.
- `npm run test --workspaces --if-present` → 152/152 ✓.

---

### FASE 8H — Room Shell UI Redesign (2026-06-07)
**Estado:** Completada — build OK, 152/152 tests sin cambios

#### Alcance implementado

Fase estrictamente visual/UI shell. No se modificó server, Colyseus, commands, room-engine, DB ni lógica de Place/Pickup/Rotate/Move.

#### Referencias usadas

- `stitch/DESIGN.md` como sistema visual: retro/pixel, bordes rectos, bevel mecánico, fondo `#121414`, azul `#002d4c`, naranja `#fe9800`, teal para estados.
- `stitch/code.html` solo como referencia estructural/visual; no se copió Tailwind literal ni Material Symbols.
- `stitch/README.md` no existe; el diseño disponible está en `stitch/DESIGN.md`.

#### Room shell

- `RoomPage` ahora renderiza una shell tipo cliente social retro:
  - `room-shell`;
  - topbar `hx-topbar` con marca `Hotel Exchange`, `Main Lobby`, badge de status y botón `Leave Room`;
  - left sidebar `hx-sidebar` con `Navigator`, `Inventory`, `Shop`, `Me`, `Friends`;
  - `Inventory` abre/cierra el panel actual sin reconectar Colyseus ni reiniciar Pixi;
  - `Shop`, `Me`, `Friends` quedan disabled/placeholder visual;
  - game area `hx-game-area` con checkerboard oscuro detrás del canvas;
  - chat/online como ventana flotante `hx-chat-window`.
- `PixiRoomCanvas` conserva exactamente las props y callbacks existentes:
  - users/furniture sync;
  - placement;
  - move;
  - rotate/pickup context menu;
  - selected furniture highlight;
  - movement y chat.

#### Inventory polish

- `InventoryPanel` usa `pixel-window`.
- `InventoryItemCard` se reestructuró a estilo slot/card pixel:
  - preview 48x48 con `pixel-inset`;
  - quantity arriba derecha;
  - nombre;
  - footprint;
  - badges `SEAT/WALKABLE/STACK/BLOCKS`;
  - botón naranja `Place` activo cuando quantity > 0;
  - `Out of stock` gris cuando quantity = 0.
- Fallback de preview se mantiene si `spritePath` falla.

#### CSS

- `styles.css` agrega tokens `--hx-*` y utilidades:
  - `.pixel-window`;
  - `.pixel-inset`;
  - `.pixel-button`;
  - `.pixel-button-danger`;
  - status badge pixel.
- Se agregan estilos para topbar, sidebar, checkerboard game area, floating chat, inventory window, banners y context menu.
- Responsive básico: sidebar más angosta, chat/inventory más compactos, grid inventory a 1 columna en pantallas chicas.

#### Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `apps/web/src/pages/RoomPage.tsx` | Shell visual nueva: topbar, sidebar, game area, chat flotante; lógica existente preservada |
| `apps/web/src/components/inventory/InventoryPanel.tsx` | `pixel-window` en el panel flotante |
| `apps/web/src/components/inventory/InventoryItemCard.tsx` | Card reestructurada para layout pixel/STITCH |
| `apps/web/src/styles.css` | Tokens HX, pixel utilities, room shell, inventory/chat/context menu polish |

#### Verificación ejecutada

- `npm run build --workspace=apps/web` → tsc OK + vite build OK.
- `npm run test --workspaces --if-present` → 152/152 ✓.

---

### FASE 9A — PostgreSQL Persistence Foundation (2026-06-07)
**Estado:** Completada — runtime sigue en memoria

#### Alcance implementado

FASE 9A agrega la infraestructura PostgreSQL necesaria para preparar FASE 9B/9C, sin cambiar el comportamiento runtime del juego:

- No se reimplementó `room-engine`.
- No se cambió Colyseus state sync.
- No se reemplazaron los seeds en memoria de `HotelRoomService`.
- No se tocó gameplay de Place/Pickup/Rotate/Move.
- No se implementó auth real, marketplace, catalog/shop ni DB runtime para la sala.

#### Infraestructura DB

| Archivo | Cambio |
|---------|--------|
| `docker-compose.yml` | Servicio `postgres:16` con DB/user/password `hotel_exchange` y volumen persistente |
| `.env.example` | `DATABASE_URL=postgres://hotel_exchange:hotel_exchange@localhost:5432/hotel_exchange` |
| `apps/server/package.json` | Dependencia `pg`, devDependency `@types/pg`, scripts `db:migrate` y `db:seed` |
| `package.json` | Scripts root `db:migrate` y `db:seed` delegados al workspace server |

#### Módulo DB server

Nuevo módulo `apps/server/src/db/`:

| Archivo | Rol |
|---------|-----|
| `client.ts` | `Pool` de `pg`, helper `query`, `createDbPool`, error claro si falta `DATABASE_URL` |
| `ids.ts` | UUID determinístico para seeds idempotentes |
| `migrate.ts` | Runner SQL propio con tabla `schema_migrations` |
| `seed.ts` | Seeds idempotentes para users, room, catalog e inventory |
| `index.ts` | Barrel estable para futuras fases |
| `migrations/001_initial_schema.sql` | Schema inicial |

#### Schema inicial

Tablas creadas:

- `users`
- `rooms`
- `furniture_catalog`
- `room_furniture`
- `user_inventory`
- `schema_migrations` (propia del runner)

Índices:

- `idx_room_furniture_room_id`
- `idx_room_furniture_owner_user_id`
- `idx_user_inventory_user_id`
- `idx_user_inventory_catalog_code`

No se agregó trigger de `updated_at` en esta fase; los scripts de seed actualizan `updated_at` explícitamente en UPSERT.

#### Seeds

- Users: `trader`, `broker`.
- Room: `exchange_lobby_01`, usando `EXCHANGE_LOBBY_01` desde `packages/shared`.
- Furniture catalog: se deriva de `packages/assets-metadata` y actualmente inserta:
  - `green_leather_sofa`
  - `dark_wood_coffee_table`
  - `red_executive_chair`
  - `table_silo_med`
  - `floor_rug_small`
- `user_inventory`:
  - trader: sofa, coffee table, executive chair, table silo.
  - broker: coffee table, executive chair, table silo.
- `room_furniture`: no se seedéa en FASE 9A para no duplicar el furniture inicial que todavía vive en memoria.

#### Repositorios preparados

Nuevo folder `apps/server/src/db/repositories/`:

- `userRepository.ts`: `findUserByUsername`, `createUserIfMissing`
- `roomRepository.ts`: `findRoomByCode`
- `furnitureCatalogRepository.ts`: `listFurnitureCatalog`, `findFurnitureCatalogByCode`
- `inventoryRepository.ts`: `listInventoryByUserId`
- `roomFurnitureRepository.ts`: `listRoomFurniture`

Estos repositorios no están conectados todavía a `HotelRoomService`; quedan listos para FASE 9B/9C.

#### Tests

Nuevo archivo `apps/server/tests/dbFoundation.test.ts`:

- Valida que la migración inicial exista y contenga tablas/índices.
- Valida UUID determinístico para seeds.
- Valida mapping de `FURNITURE_CATALOG` a filas seed.
- Valida room seed desde `EXCHANGE_LOBBY_01`.
- Valida inventory seed trader/broker.
- Valida exports de repositorios sin conectar DB.
- Smoke Postgres opcional: `DATABASE_URL_TEST` requerido; si no existe, se salta.

#### Verificación ejecutada

- `npm run build --workspaces --if-present` → packages + server + web OK.
- `npm run build --workspace=apps/web` → tsc OK + Vite build OK.
- `npm run test --workspaces --if-present` → 159/159 tests efectivos + 1 smoke DB saltado por falta de `DATABASE_URL_TEST`.
- Smoke PostgreSQL real en DB temporal limpia:
  - `npm run db:migrate --workspace=apps/server` → `001_initial_schema.sql` aplicado.
  - `npm run db:seed --workspace=apps/server` → users=2, rooms=1, furnitureCatalog=5, userInventory=7, roomFurniture=0.
  - Consulta de conteos confirmó las mismas filas.

#### Comandos DB

```bash
docker compose up -d postgres
cp .env.example .env
npm run db:migrate --workspace=apps/server
npm run db:seed --workspace=apps/server
```

---

### FASE 9B — Load Room State From DB (2026-06-07)
**Estado:** Completada — bootstrap DB con fallback seguro a memoria

#### Alcance implementado

FASE 9B conecta el runtime inicial a PostgreSQL de forma incremental:

- No se reimplementó `room-engine`.
- No se cambió el protocolo Colyseus ni el schema público.
- No se tocó Pixi/React UI.
- No se persisten todavía `PLACE_FURNITURE`, `PICKUP_FURNITURE`, `ROTATE_FURNITURE` ni `MOVE_FURNITURE`.
- No se implementó auth real, marketplace, catalog/shop ni catálogo UI.

#### Runtime bootstrap

| Archivo | Cambio |
|---------|--------|
| `apps/server/src/rooms/RoomPersistenceLoader.ts` | Nuevo loader: mapea filas DB a `RoomModel`, `FurnitureCatalog`, `RoomFurniture` e inventory runtime |
| `apps/server/src/rooms/HotelRoom.ts` | `onCreate` carga `exchange_lobby_01` desde DB si `DATABASE_URL` está disponible; `onJoin` carga usuario/inventory por DB |
| `apps/server/src/rooms/HotelRoomService.ts` | `addUser` acepta inventory pre-cargado y guarda `dbUserId` internamente sin cambiar `sessionId` runtime |

Reglas clave:

- Si no hay `DATABASE_URL`, DB falla o falta el room/catalog: se usa memoria y se loguea el motivo.
- Si `room_furniture` está vacío, se mantiene el bootstrap DB de room/catalog pero se usa `createInitialFurniture(...)` para que el lobby siga poblado.
- En join se busca/crea el user DB (`trader`, `broker`, etc.), se carga `user_inventory` por `dbUserId` y se publica en Colyseus bajo `sessionId`.
- Si el inventory DB está vacío o falla, se usa el seed en memoria (`createInitialInventoryForUser`) y se mantiene `sessionId` como clave runtime.
- `ownerUserId` runtime sigue siendo `sessionId` para furniture colocado durante la sesión; `dbUserId` queda separado en `HotelRoomService`.

Logs agregados:

```text
[Persistence] Loaded room exchange_lobby_01 from DB
[Persistence] Using in-memory fallback for room exchange_lobby_01: <reason>
[Persistence] Loaded inventory for trader from DB
[Persistence] Using in-memory inventory fallback for trader: <reason>
```

#### Tests

Nuevo archivo `apps/server/tests/RoomPersistenceLoader.test.ts`:

- Mapping de filas DB a catálogo, room, inventory y roomFurniture runtime.
- Fallback a catálogo/room en memoria cuando el catálogo DB está vacío.
- `loadRoomBootstrap` desde DB, fallback por error DB y fallback de `room_furniture` vacío a `initialRoomFurniture`.
- `loadUserBootstrap` desde DB, creación de usuario faltante, fallback por inventory vacío y fallback por error DB.
- `sessionId` se mantiene como ownership runtime aunque exista `dbUserId`.

#### Verificación ejecutada

- `npm run build --workspaces --if-present` → packages + server + web OK.
- `npm run test --workspace @hotel-exchange/server` → 121 tests pasando + 1 smoke DB opcional saltado.
- `npm run test --workspaces --if-present` → 170 tests pasando + 1 smoke DB opcional saltado.
- DB local (`postgres://hotel_exchange:hotel_exchange@localhost:5432/hotel_exchange`):
  - `npm run db:migrate --workspace=apps/server` → `001_initial_schema.sql` aplicado.
  - `npm run db:seed --workspace=apps/server` → users=2, rooms=1, furnitureCatalog=5, userInventory=7, roomFurniture=0.
  - `DATABASE_URL_TEST=... npm run test --workspace=apps/server -- tests/dbFoundation.test.ts` → 8/8 tests pasando, incluido smoke DB.

#### Próxima fase

FASE 9C: persistir mutaciones de furniture (`PLACE_FURNITURE`, `PICKUP_FURNITURE`, `ROTATE_FURNITURE`, `MOVE_FURNITURE`) en DB, manteniendo el server como autoridad y cuidando compatibilidad con el estado Colyseus actual.

---

## Próximos pasos

Ver `docs/CURRENT_STATE.md`.
