# Room Engine — Hotel Exchange Engine

## Propósito

`packages/room-engine` es el núcleo de lógica pura del juego. No depende de React, PixiJS, Colyseus ni base de datos. Es testeable con unit tests puros.

---

## RoomModel

```typescript
interface RoomModel {
  id: string;
  code: string;        // identificador único, ej: "exchange_lobby_01"
  name: string;
  width: number;       // número de tiles en X
  height: number;      // número de tiles en Y (profundidad)
  floorMap: string;    // string codificado con newlines
  spawnX: number;      // tile de spawn
  spawnY: number;
  spawnDirection: number;  // 0-7 (isométrico 8 direcciones)
  wallMode: string;    // "normal" | "none" | ...
}
```

---

## FloorMap

El floorMap es un string de texto donde cada carácter representa un tile, con filas separadas por `\n`.

### Reglas de decodificación

| Carácter | Significado |
|----------|-------------|
| `x` / `X` | Tile no existe (vacío, no renderizable) |
| `0` | Tile existe, walkable, height 0 |
| `1`–`9` | Tile existe, walkable, height = número |
| `b` / `B` | Tile existe, bloqueado estructuralmente (not walkable) |

### Ejemplo

```
xxxx000xxxxx
xxx0000xxxxx
xx00000xxxxx
```

Width = 12, Height = 3

### Tile decodificado

```typescript
interface Tile {
  x: number;
  y: number;
  exists: boolean;    // false si carácter 'x'
  walkable: boolean;  // false si 'b' o 'x'
  height: number;     // 0-9
  raw: string;        // carácter original
}
```

---

## Funciones del engine

### decodeFloorMap
```typescript
decodeFloorMap(floorMap: string, width: number, height: number): Tile[][]
```
Decodifica el string a una matriz 2D de tiles. Lanza error si las dimensiones no coinciden.

### getTileAt
```typescript
getTileAt(tiles: Tile[][], x: number, y: number): Tile | null
```
Devuelve el tile en (x,y) o null si está fuera de bounds.

### tileExists
```typescript
tileExists(tiles: Tile[][], x: number, y: number): boolean
```
True si el tile existe en el mapa (no es 'x').

### isStructurallyWalkable
```typescript
isStructurallyWalkable(tiles: Tile[][], x: number, y: number): boolean
```
True si el tile existe y es walkable (no es 'b').

### getTileKey
```typescript
getTileKey(x: number, y: number): string  // "x,y"
```
Clave canónica para usar como key en Map/Set.

---

## Avatares

```typescript
interface AvatarState {
  userId: string;
  username: string;
  x: number;       // tile X actual
  y: number;       // tile Y actual
  direction: number;  // 0-7
}
```

### Movimiento

El movimiento se valida en el server con `validateMovement`. El cliente puede predecir visualmente pero el server decide.

Un tile es walkable para un avatar si:
1. `tileExists` → true
2. `isStructurallyWalkable` → true
3. No hay furniture con `blocksMovement=true` en ese tile

### validateMovement
```typescript
validateMovement(
  roomModel: RoomModel,
  furnitureList: RoomFurniture[],
  catalog: FurnitureCatalog,
  from: Point,
  to: Point
): ValidationResult
```

### findPath (BFS)
```typescript
findPath(
  roomModel: RoomModel,
  furnitureList: RoomFurniture[],
  catalog: FurnitureCatalog,
  from: Point,
  to: Point
): Point[] | null
```
Devuelve la lista de tiles del camino, o null si no hay camino.

---

## Sistema isométrico

La proyección isométrica convierte coordenadas de tile (x, y) a coordenadas de pantalla (screenX, screenY).

```
screenX = (x - y) * (TILE_WIDTH / 2)
screenY = (x + y) * (TILE_HEIGHT / 2)
```

Constantes: `TILE_WIDTH = 64`, `TILE_HEIGHT = 32`

### calculateIsoPosition
```typescript
calculateIsoPosition(x: number, y: number): { screenX: number; screenY: number }
```

### calculateDepth
```typescript
calculateDepth(x: number, y: number, footprintPoints?: Point[]): number
```
Para depth sorting del render. Usa `x + y` (o max del footprint).

---

## Pathfinding

Implementación BFS (Breadth-First Search) de 4 direcciones (N, S, E, W).

- No usa diagonales (movimiento tile-based cardinal)
- Evita tiles no walkables (floorMap)
- Evita tiles bloqueados por furniture con `blocksMovement=true`
- Devuelve el camino como array de Points desde `from` hasta `to`
- Devuelve `null` si no hay camino posible

---

## Walls

Las paredes se infieren del floorMap — los tiles que no existen (`x`) adyacentes a tiles que sí existen generan paredes en el render. No hay datos de pared explícitos en el RoomModel por ahora.

`wallMode`:
- `"normal"` — paredes estándar L-shape
- `"none"` — sin paredes (futuro)
