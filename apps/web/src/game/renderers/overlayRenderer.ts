import { Container, Graphics } from 'pixi.js';
import { TILE_WIDTH, TILE_HEIGHT } from '@hotel-exchange/room-engine';
import type { Point } from '@hotel-exchange/room-engine';

// Tile top vertex in camera-relative iso coordinates (offsetX=0, offsetY=0)
function tileScreenX(tx: number, ty: number): number {
  return (tx - ty) * (TILE_WIDTH / 2);
}
function tileScreenY(tx: number, ty: number): number {
  return (tx + ty) * (TILE_HEIGHT / 2);
}

// Draw an isometric diamond on a Graphics object at the given tile coords
function drawDiamond(
  g: Graphics,
  tx: number,
  ty: number,
  fill: number,
  fillAlpha: number,
  stroke: number,
  strokeAlpha: number,
): void {
  const sx = tileScreenX(tx, ty);
  const sy = tileScreenY(tx, ty);
  const hw = TILE_WIDTH / 2;  // 32
  const hh = TILE_HEIGHT / 2; // 16
  g.lineStyle(1, stroke, strokeAlpha);
  g.beginFill(fill, fillAlpha);
  g.drawPolygon([
    sx,      sy,
    sx + hw, sy + hh,
    sx,      sy + TILE_HEIGHT,
    sx - hw, sy + hh,
  ]);
  g.endFill();
}

export interface HoveredTile extends Point {
  walkable: boolean;
}

export function renderOverlay(
  overlayLayer: Container,
  pathLayer: Container,
  hovered: HoveredTile | null,
  destination: Point | null,
  path: Point[] | null,
): void {
  overlayLayer.removeChildren();
  pathLayer.removeChildren();

  // Path dots — draw at intermediate tiles only (skip start and end)
  if (path && path.length > 2) {
    const g = new Graphics();
    for (let i = 1; i < path.length - 1; i++) {
      const pt = path[i];
      const cx = tileScreenX(pt.x, pt.y);
      const cy = tileScreenY(pt.x, pt.y) + (TILE_HEIGHT / 2);
      g.lineStyle(0);
      g.beginFill(0x88ddff, 0.5);
      g.drawCircle(cx, cy, 4);
      g.endFill();
    }
    pathLayer.addChild(g);
  }

  // Hover highlight — different tint for walkable vs blocked
  if (hovered) {
    const g = new Graphics();
    if (hovered.walkable) {
      drawDiamond(g, hovered.x, hovered.y, 0xffffff, 0.12, 0xaaddff, 0.65);
    } else {
      drawDiamond(g, hovered.x, hovered.y, 0xff4444, 0.10, 0xff7777, 0.55);
    }
    overlayLayer.addChild(g);
  }

  // Destination highlight — green diamond on target tile
  if (destination) {
    const g = new Graphics();
    drawDiamond(g, destination.x, destination.y, 0x40ff80, 0.28, 0x40ff80, 0.9);
    overlayLayer.addChild(g);
  }
}
