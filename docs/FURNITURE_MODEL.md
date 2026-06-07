# Furniture Model — Hotel Exchange Engine

## Catalog vs Instance

Hay dos conceptos distintos:

| Concepto | Tipo | Descripción |
|----------|------|-------------|
| `FurnitureCatalogItem` | Definición estática | Las propiedades del tipo de furniture (ancho, alto, si bloquea, etc.) |
| `RoomFurniture` | Instancia en room | Un furniture específico colocado en una posición con rotación |

---

## FurnitureCatalogItem

```typescript
interface FurnitureCatalogItem {
  code: string;          // identificador único, ej: "green_leather_sofa"
  name: string;          // nombre display, ej: "Green Leather Sofa"
  width: number;         // tiles que ocupa en X (dirección por defecto)
  height: number;        // tiles que ocupa en Y / profundidad (dirección por defecto)
  blocksMovement: boolean; // los avatares no pueden pasar por encima
  canSit: boolean;       // los avatares pueden sentarse en este furniture
  canWalk: boolean;      // los avatares pueden caminar sobre este furniture (ej: alfombra)
  canStack: boolean;     // se puede colocar otro furniture encima
  defaultDirection: number; // rotación por defecto (0, 2, 4, 6)
  spriteKey: string;     // clave del sprite en el atlas visual
  spritePath: string;    // ruta del asset visual
  renderOffsetX: number; // ajuste de posición visual en X (px)
  renderOffsetY: number; // ajuste de posición visual en Y (px)
  depthOffset: number;   // ajuste de depth para render correcto
  scale?: number;        // escala visual opcional del sprite
  anchorX?: number;      // anchor horizontal opcional del sprite (0..1)
  anchorY?: number;      // anchor vertical opcional del sprite (0..1)
}
```

---

## RoomFurniture

```typescript
interface RoomFurniture {
  id: string;           // ID único de esta instancia en el room
  catalogCode: string;  // referencia al FurnitureCatalogItem
  x: number;            // tile X donde está colocado (esquina NW del footprint)
  y: number;            // tile Y donde está colocado (esquina NW del footprint)
  rotation: number;     // 0, 2, 4 ó 6
  ownerUserId: string;  // quién lo colocó
  state: number;        // estado visual (ej: 0=cerrado, 1=abierto para puertas)
}
```

---

## Footprint

El footprint es el conjunto de tiles que ocupa un furniture en el floorMap. Se calcula a partir del CatalogItem y la rotación de la instancia.

### Sin rotación (0 o 4)

Un furniture con `width=3, height=1` colocado en (x=1, y=2):
```
Footprint: [(1,2), (2,2), (3,2)]

Visualización isométrica:
  [1,2] [2,2] [3,2]
```

### Con rotación 2 o 6 (girado 90°)

El mismo furniture rotado: `width` y `height` se intercambian → `width=1, height=3`
```
Footprint: [(1,2), (1,3), (1,4)]
```

### getRotatedFootprintDimensions

```typescript
getRotatedFootprintDimensions(catalogItem, rotation): { width, height }
// rotation 0, 4 → { width: item.width, height: item.height }
// rotation 2, 6 → { width: item.height, height: item.width }
```

### getFurnitureFootprint

```typescript
getFurnitureFootprint(furniture, catalogItem): Point[]
// Devuelve todos los tiles que ocupa el furniture
```

---

## Diferencia: Sprite visual vs Footprint lógico

```
Footprint lógico (tiles en floorMap):
┌───┬───┬───┐
│ 0 │ 1 │ 2 │  ← tiles afectados (blocksMovement, placement validation)
└───┴───┴───┘

Sprite visual (imagen en pantalla):
El sprite puede ser más alto que 1 tile (tiene dimensión visual Y),
pero el footprint lógico sigue siendo la "huella" en el piso.

El sprite puede necesitar:
  - renderOffsetX / renderOffsetY para alinearse correctamente con los tiles
  - depthOffset para que el depth sorting funcione bien con objetos altos
```

El render visual y el footprint lógico son **independientes**. El server solo conoce el footprint lógico. El cliente usa `spriteKey` + offsets para renderizar.

---

## Sprite path, anchor, scale y fallback

FASE 6.2 agrega pipeline para sprites reales sin cambiar las reglas de gameplay:

- `spritePath` apunta a un PNG/WebP servido desde `apps/web/public`, por ejemplo `/assets/furniture/table_silo_med_icon.png`.
- `spriteKey` identifica la textura en cache y en futuros atlas.
- `anchorX` / `anchorY` ajustan el punto de anclaje del `Sprite`; por defecto se usa `0.5, 1` para alinear el centro inferior al footprint.
- `scale` permite ajustar tamaño visual sin tocar el footprint lógico.
- `renderOffsetX` / `renderOffsetY` siguen siendo el ajuste fino en pixeles.
- Si la imagen no existe o falla la carga, el cliente mantiene el placeholder procedural.

El runtime del juego solo consume PNG/WebP/atlas futuro y metadata propia. Nitro/SWF no se ejecutan en runtime; pueden considerarse solo como fuentes externas para importación offline futura.

---

## DB mapping (FASE 9A/9B)

FASE 9A agrega el schema PostgreSQL y los seeds. FASE 9B conecta el bootstrap inicial del runtime a la DB con fallback a memoria, sin persistir todavía las mutaciones de gameplay.

| Modelo runtime | Tabla PostgreSQL | Mapping |
|----------------|------------------|---------|
| `FurnitureCatalogItem` | `furniture_catalog` | `code`, `name`, footprint (`width`, `height`), flags (`blocks_movement`, `can_sit`, `can_walk`, `can_stack`), visual metadata (`sprite_key`, `sprite_path`, offsets, depth, scale, anchors) |
| `RoomFurniture` | `room_furniture` | instancia colocada con `room_id`, `catalog_code`, `owner_user_id`, `x`, `y`, `rotation`, `state` JSONB |
| Inventory en memoria (`UserInventoryState`) | `user_inventory` | filas por `(user_id, catalog_code)` con `quantity`, seed idempotente para `trader` y `broker` |
| Room model (`EXCHANGE_LOBBY_01`) | `rooms` | `code`, `name`, `model_code`, `floor_map`, `spawn_x`, `spawn_y`, `spawn_direction` |

Notas de FASE 9A:

- `furniture_catalog.code` es la referencia estable usada por `room_furniture.catalog_code` y `user_inventory.catalog_code`.
- `room_furniture` existe para las fases de persistencia, pero no se seedéa todavía.
- `user_inventory` se seedéa con las mismas cantidades base que el inventario en memoria de `HotelRoomService`.
- Los IDs DB son UUID determinísticos en los seeds para mantener UPSERT idempotente.

Notas de FASE 9B:

- `RoomPersistenceLoader.loadRoomBootstrap` carga `rooms`, `furniture_catalog` y `room_furniture` cuando `DATABASE_URL` existe y la DB responde.
- Si falta `DATABASE_URL`, la DB falla, falta el room o `furniture_catalog` está vacío, el room vuelve al modelo/catálogo/furniture inicial en memoria.
- Si `room_furniture` está vacío, se conserva el room/catalog DB y se usa `createInitialFurniture(...)` para que el lobby siga poblado.
- `rooms.floor_map` es la fuente para `RoomModel.floorMap`; `width` y `height` se derivan del texto de `floor_map`; `wallMode` queda en `"normal"`.
- `room_furniture.owner_user_id = NULL` se publica como `ownerUserId: "system"`.
- `room_furniture.state` es JSONB en DB; el runtime usa `number`, por lo que el loader acepta `state`, `value` o `runtimeState` numérico y cae a `0`.
- En join, la DB usa `dbUserId` para cargar `user_inventory`, pero Colyseus sigue publicando inventory y ownership runtime bajo `sessionId`.
- `PLACE_FURNITURE`, `PICKUP_FURNITURE`, `ROTATE_FURNITURE` y `MOVE_FURNITURE` no escriben DB en FASE 9B.

---

## FASE 6 - Furniture inicial visual

FASE 6 agrega furniture inicial en memoria, sin DB, inventory ni placement. Desde FASE 9B esa lista sigue siendo el fallback cuando `DATABASE_URL` no existe/falla o cuando `room_furniture` está vacío:

| Catalog code | Posicion | Footprint base | Bloquea movimiento |
|--------------|----------|----------------|--------------------|
| `green_leather_sofa` | `(3,4)` | `3x1` | si |
| `dark_wood_coffee_table` | `(5,6)` | `2x2` | si |
| `red_executive_chair` | `(8,5)` | `1x1` | si |
| `table_silo_med` | `(7,7)` | `2x2` | si |

Decisiones:
- `apps/server/src/data/initialRoomFurniture.ts` crea las instancias y las valida con `validateFurniturePlacement`.
- `HotelRoom` publica esas instancias en `state.furniture` como `RoomFurnitureState`.
- `HotelRoomService` recibe la misma lista para que `validateMovement` rechace tiles ocupados por furniture bloqueante.
- El cliente no decide placement ni persistencia; solo sincroniza y renderiza `state.furniture`.
- `apps/web/src/game/renderers/furnitureRenderer.ts` usa `FURNITURE_CATALOG`, `getFurnitureFootprint` y `calculateDepth`.
- `RoomRenderer` usa `worldLayer` para ordenar furniture y avatares juntos por depth. Esto evita que un `avatarLayer` separado dibuje siempre encima de furniture que deberia quedar al frente.
- Placeholders actuales son graficos PixiJS propios; no usan assets externos ni sprites con copyright.
- Con `VITE_ROOM_DEBUG=true`, el cliente muestra footprint sutil y `catalogCode`; por defecto ese debug esta apagado.
- Desde FASE 6.2, `table_silo_med` prueba el pipeline de sprite con fallback: si `/assets/furniture/table_silo_med_icon.png` no existe, se renderiza como mesa procedural.

---

## Reglas de validación de placement

1. **Todos los tiles del footprint deben existir** (`tileExists` = true)
2. **Si `canStack=false`**: no puede haber otro furniture en ningún tile del footprint
3. El server valida con `validateFurniturePlacement` antes de aceptar

---

## Inventory placeholder

FASE 7 agrega inventario en memoria por usuario, sincronizado por Colyseus. Desde FASE 9B el join intenta cargar `user_inventory` desde DB y cae al seed en memoria si no hay DB, falla la consulta o el inventory está vacío:

- El inventario runtime puede leer PostgreSQL durante el bootstrap de join.
- El inventario runtime todavía no escribe PostgreSQL.
- `HotelRoomState.inventories` usa `sessionId` como clave.
- Cada `UserInventoryState` contiene items por `catalogCode` con `quantity`.
- El seed en memoria se genera al hacer join solo como fallback y se valida contra `FURNITURE_CATALOG`.

Seeds actuales:

| Username | Items |
|----------|-------|
| `trader` | `green_leather_sofa`, `dark_wood_coffee_table`, `red_executive_chair`, `table_silo_med` |
| `broker` | `dark_wood_coffee_table`, `red_executive_chair`, `table_silo_med` |
| otros | `table_silo_med`, `red_executive_chair` |

La UI de inventory muestra metadata enriquecida desde el catálogo (`name`, footprint, flags y `spritePath`). Desde FASE 8A el botón `Place` está activo para items con `quantity > 0`. Desde FASE 8B el placement es server-authoritative y el item queda con `quantity=0` tras colocarlo (botón deshabilitado).

---

## Placement preview (FASE 8A)

FASE 8A activa el placement mode frontend-only. Al presionar Place:

- El cliente entra en placement mode con el item seleccionado.
- `PlacementRenderer` dibuja un footprint coloreado sobre `placementLayer` en PixiJS.
- Footprint **verde** = posición válida según `validateFurniturePlacement` (room-engine).
- Footprint **rojo** = posición inválida (fuera de mapa, colisión con furniture existente, tile no existe).
- Al hacer click en una posición válida, se loguea la intención pero **no se envía ningún comando al server**.
- El server seguirá siendo la autoridad real en FASE 8B.

**Nota importante:** La validación frontend es solo visual/preview. El server valida de nuevo en FASE 8B antes de aceptar el placement real. Una posición marcada como válida en el cliente puede ser rechazada por el server si el estado del room cambió entre el preview y el comando.

### Ghost visual

FASE 8A.1 agrega un ghost visual semi-transparente del furniture durante placement preview. El ghost:

- Usa la misma metadata visual que el furniture real (`spritePath`, `renderOffsetX/Y`, `anchorX/Y`, `scale`).
- Usa sprite si la textura ya está cacheada; usa placeholder procedural en caso contrario.
- Aplica alpha 0.60 si la posición es válida, 0.38 si es inválida.
- Es renderizado por `PlacementRenderer` en `placementLayer`, independiente de `worldLayer` (furniture real).
- Se limpia completamente al cancelar o confirmar placement.
- Implementado usando `drawFurnitureIntoContainer` de `furnitureVisuals.ts`, la misma función que usa `FurnitureRenderer` para furniture real.

---

## Placement real (FASE 8B)

FASE 8B implementa `PLACE_FURNITURE` como comando server-authoritative:

- El cliente envía `{ catalogCode, x, y, rotation }` al server.
- El server valida en orden: usuario en sala → catalogCode en catálogo → item en inventario → quantity > 0 → `validateFurniturePlacement`.
- Si todo es válido: crea furniture con ID `placed-N` (N = secuencia ascendente), lo agrega a `this.furniture`, decrementa `quantity`.
- El nuevo furniture se publica en `state.furniture` y el inventario actualizado en `state.inventories`. Todos los clientes sincronizan via Colyseus.
- Si cualquier validación falla, el estado no se modifica y se envía `ERROR_MESSAGE` al cliente.

**Nota sobre IDs:** Los furniture del sistema tienen IDs del estilo `initial-green-leather-sofa`; los furniture colocados por usuarios tienen IDs `placed-1`, `placed-2`, etc.

---

## Pickup de furniture (FASE 8C)

Un usuario puede recoger furniture propio de la sala:

- Solo furniture colocado por el propio usuario (`ownerUserId === sessionId`).
- Sistema furniture (`ownerUserId === 'system'` o vacío) no se puede recoger.
- Furniture de otro usuario tampoco se puede recoger (NOT_OWNER).
- Al recoger: furniture se elimina de la sala, `inventory[catalogCode].quantity += 1`.
- Si el item no está en el inventario (caso raro), se crea con `quantity = 1`.
- El server es la autoridad: el cliente hace `room.send(CMD.PICKUP_FURNITURE, { furnitureId })` y espera el state sync para actualizar la UI.
- El botón Place se reactiva automáticamente cuando `quantity > 0`.

**Flujo UI de pickup:**
1. Click sobre furniture propio (tile no walkable con furniture owned by me).
2. `RoomRenderer.handleClick` detecta el furniture via `getFurnitureAtTile`.
3. Si `ownerUserId === mySessionId` → llama `onFurnitureClickCb(id, ownerUserId, clientX, clientY)`.
4. `RoomPage` muestra context menu HTML con "Pick up" y "Cancel".
5. Al presionar "Pick up" → `room.send(CMD.PICKUP_FURNITURE, { furnitureId })`.
6. Server valida, elimina furniture, incrementa inventory, sync Colyseus.
7. `state.furniture.onRemove` → furniture desaparece del render para todos.
8. `state.inventories` update → inventory UI refleja quantity incrementada.

---

## Rotate de furniture (FASE 8D)

Un usuario puede rotar furniture propio colocado en la sala:

- Solo furniture colocado por el propio usuario (`ownerUserId === sessionId`).
- Sistema furniture (`ownerUserId === 'system'` o vacío) no se puede rotar.
- Furniture de otro usuario tampoco se puede rotar (NOT_OWNER).
- Rotaciones válidas: 0, 2, 4, 6. Cualquier otro valor → INVALID_ROTATION.
- Si la rotación solicitada es igual a la actual → no-op, retorna éxito sin modificar state.
- El server valida el nuevo footprint con **self-exclusion**: el furniture a rotar se excluye de la lista de colisiones para no colisionar consigo mismo.
- Si el footprint rotado está fuera del mapa o choca con otro furniture → INVALID_PLACEMENT.
- Solo se actualiza el campo `rotation` del `RoomFurnitureState` existente (no se hace delete+set).
- Frontend: context menu con botón "Rotate". `nextRotation = (currentRotation + 2) % 8`.

**Flujo UI de rotate:**
1. Click sobre furniture propio (tile no walkable con furniture owned by me).
2. `RoomRenderer.handleClick` detecta el furniture via `getFurnitureAtTile`.
3. `RoomPage` muestra context menu con "Rotate", "Pick up" y "Cancel".
4. Al presionar "Rotate" → `room.send(CMD.ROTATE_FURNITURE, { furnitureId, rotation: nextRotation })`.
5. Server valida, actualiza `stateFurniture.rotation`, Colyseus sincroniza el campo.
6. `furniture.onChange` → `setFurniture(...)` → `updateFurniture` → `FurnitureRenderer` redibuja con nueva rotación.

---

## Move de furniture (FASE 8E)

Un usuario puede mover furniture propio a otra posición en la sala:

- Solo furniture colocado por el propio usuario (`ownerUserId === sessionId`).
- Sistema furniture (`ownerUserId === 'system'` o vacío) no se puede mover (SYSTEM_FURNITURE).
- Furniture de otro usuario tampoco se puede mover (NOT_OWNER).
- Payload: `{ furnitureId, x, y, rotation? }`. Si `rotation` se omite, se preserva la rotación actual.
- El server valida el nuevo footprint con **self-exclusion**: el furniture a mover se excluye de la lista de colisiones para no colisionar consigo mismo en la posición destino.
- Si el footprint destino está fuera del mapa o choca con otro furniture → INVALID_PLACEMENT.
- Move **no** toca el inventory.
- Solo se actualizan los campos `x`, `y`, `rotation` del `RoomFurnitureState` existente (no se hace delete+set).
- Frontend: context menu con botón "Move" (primero en la lista). Al presionar Move, se entra en move mode con un banner "Moving: {name}". El ghost preview usa la misma `PlacementRenderer` con self-exclusion. Click en tile válido confirma; ESC o right-click cancela.

**Flujo UI de move:**
1. Click sobre furniture propio.
2. `RoomPage` muestra context menu: "Move", "Rotate", "Pick up", "Cancel".
3. Al presionar "Move" → `setSelectedMoveFurniture(...)`, se cierra el context menu.
4. Banner aparece: "Moving: {name} — click a valid tile to confirm, ESC or right-click to cancel".
5. `PixiRoomCanvas` pasa `moveFurniture` a `RoomRenderer.enterMoveMode`.
6. Mouse move → `updateMoveGhost` con self-exclusion → ghost verde/rojo en `placementLayer`.
7. Click en tile válido → `onMoveConfirmCb(furnitureId, x, y, rotation)` → `handleMoveConfirm` → `room.send(CMD.MOVE_FURNITURE, ...)`.
8. Server valida, actualiza `stateFurniture.x/y/rotation`, Colyseus sincroniza.
9. `furniture.onChange` → `setFurniture(...)` → furniture se redibuja en posición nueva.

---

## Estados UI de furniture (FASE 8F)

Los siguientes son estados **UI-only** — no son propiedades persistentes del furniture ni del server:

| Estado UI | Descripción | Implementación |
|-----------|-------------|----------------|
| **Selected** | Furniture con context menu abierto | `furnitureMenu.furnitureId` en React state → `selectionLayer` cian en RoomRenderer |
| **Place mode** | Colocando un item del inventory | `selectedPlacementItem` en React state → `PlacementRenderer` activo |
| **Move mode** | Moviendo furniture propio | `selectedMoveFurniture` en React state → `PlacementRenderer` activo con self-exclusion |

Ninguno de estos estados se sincroniza a otros clientes. Son locales al cliente que interactúa.

El `selectionLayer` en PixiJS dibuja un footprint cyan tenue alrededor del furniture seleccionado. Se actualiza automáticamente cuando el furniture rota o se mueve (via `updateFurniture`). Desaparece cuando el context menu se cierra o el furniture es eliminado.

---

## Flags de comportamiento

| Flag | Uso |
|------|-----|
| `blocksMovement` | Los avatares no pueden moverse a estos tiles |
| `canSit` | Al hacer click, el avatar se mueve y se sienta |
| `canWalk` | El avatar puede moverse sobre este tile (alfombra, suelo especial) |
| `canStack` | Otro furniture puede colocarse encima |

Combinaciones comunes:
- Sofá: `blocksMovement=true, canSit=true`
- Alfombra: `blocksMovement=false, canWalk=true, canStack=true`
- Mesa: `blocksMovement=true, canSit=false`
- Silla ejecutiva: `blocksMovement=true, canSit=true`

---

## Rotaciones

```
0 → North (default, frontal)
2 → East  (girado 90° horario)
4 → South (180°, de espaldas)
6 → West  (girado 270° horario)
```

En isométrico, las rotaciones más usadas son 0, 2, 4, 6 (diagonales del rombo).

---

## Catálogo propio (assets-metadata)

Todos los items del catálogo son **propios** — no se usan assets con copyright.

Items de ejemplo en `packages/assets-metadata/src/catalog.ts`:
- `green_leather_sofa` — 3×1, blocksMovement, canSit
- `dark_wood_coffee_table` — 2×2, blocksMovement
- `red_executive_chair` — 1×1, blocksMovement, canSit
- `table_silo_med` — 2×2, blocksMovement, spritePath de prueba con fallback
