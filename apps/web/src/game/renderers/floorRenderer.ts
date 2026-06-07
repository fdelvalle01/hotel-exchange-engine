import { Container, Graphics } from 'pixi.js';
import { decodeFloorMap, TILE_WIDTH, TILE_HEIGHT } from '@hotel-exchange/room-engine';
import type { RoomData } from '@hotel-exchange/shared';

// Walkable tile palette — clean dark-blue isometric floor
const WALKABLE_FILL   = 0x263550;
const WALKABLE_EDGE   = 0x1a2640;  // slightly darker for diamond border
const WALKABLE_SHINE  = 0x364870;  // top-left face highlight
// Blocked tile palette (b/B) — visually distinct, darker
const BLOCKED_FILL    = 0x1a1a2a;
const BLOCKED_EDGE    = 0x0e0e1c;

export function renderFloor(
  layer: Container,
  roomData: RoomData,
  offsetX: number,
  offsetY: number,
): void {
  layer.removeChildren();

  const tiles = decodeFloorMap(roomData.floorMap, roomData.width, roomData.height);

  // Render back-to-front for correct painter's-algorithm overlap
  for (let y = 0; y < roomData.height; y++) {
    for (let x = 0; x < roomData.width; x++) {
      const tile = tiles[y][x];
      if (!tile.exists) continue; // x/X → nothing rendered

      const sx = (x - y) * (TILE_WIDTH / 2) + offsetX;
      const sy = (x + y) * (TILE_HEIGHT / 2) + offsetY;

      const g = new Graphics();
      drawTile(g, sx, sy, tile.walkable);
      layer.addChild(g);
    }
  }
}

function drawTile(g: Graphics, sx: number, sy: number, walkable: boolean): void {
  const hw = TILE_WIDTH / 2;   // 32
  const hh = TILE_HEIGHT / 2;  // 16
  const fill   = walkable ? WALKABLE_FILL : BLOCKED_FILL;
  const border = walkable ? WALKABLE_EDGE : BLOCKED_EDGE;

  // Main diamond face
  g.lineStyle(1, border, 0.9);
  g.beginFill(fill);
  g.drawPolygon([
    sx,        sy,
    sx + hw,   sy + hh,
    sx,        sy + TILE_HEIGHT,
    sx - hw,   sy + hh,
  ]);
  g.endFill();

  if (walkable) {
    // Subtle top-left quadrant highlight for perceived depth
    g.lineStyle(0);
    g.beginFill(WALKABLE_SHINE, 0.18);
    g.drawPolygon([
      sx,      sy,
      sx + hw, sy + hh,
      sx,      sy + hh,
      sx - hw, sy + hh / 2,
    ]);
    g.endFill();
  }
}
