/**
 * Shared furniture drawing helpers.
 * Used by FurnitureRenderer (real furniture) and PlacementRenderer (ghost preview).
 * Does not handle zIndex, texture loading queues, or debug labels — those stay in
 * the renderer that owns the permanent display object.
 */

import { Container, Graphics, Sprite } from 'pixi.js';
import type { Texture } from 'pixi.js';
import {
  TILE_WIDTH,
  TILE_HEIGHT,
  calculateIsoPosition,
  getFurnitureFootprint,
} from '@hotel-exchange/room-engine';
import type { FurnitureCatalogItem, Point, RoomFurniture } from '@hotel-exchange/room-engine';

// ── Types ──────────────────────────────────────────────────────────────────────

export interface ScreenBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface IsoPoint {
  x: number;
  y: number;
}

export interface FootprintShape {
  nw: IsoPoint;
  ne: IsoPoint;
  se: IsoPoint;
  sw: IsoPoint;
  center: IsoPoint;
}

/** Minimum furniture position fields needed for visual rendering. */
export interface FurniturePosition {
  catalogCode: string;
  x: number;
  y: number;
  rotation: number;
}

// ── Geometry helpers ───────────────────────────────────────────────────────────

export function getScreenBounds(footprint: Point[]): ScreenBounds {
  const bounds: ScreenBounds = {
    minX: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    maxY: Number.NEGATIVE_INFINITY,
  };
  for (const tile of footprint) {
    const pos = calculateIsoPosition(tile.x, tile.y);
    bounds.minX = Math.min(bounds.minX, pos.screenX - TILE_WIDTH / 2);
    bounds.maxX = Math.max(bounds.maxX, pos.screenX + TILE_WIDTH / 2);
    bounds.minY = Math.min(bounds.minY, pos.screenY);
    bounds.maxY = Math.max(bounds.maxY, pos.screenY + TILE_HEIGHT);
  }
  return bounds;
}

export function getFootprintShape(footprint: Point[]): FootprintShape {
  const minTileX = Math.min(...footprint.map((p) => p.x));
  const minTileY = Math.min(...footprint.map((p) => p.y));
  const maxTileX = Math.max(...footprint.map((p) => p.x));
  const maxTileY = Math.max(...footprint.map((p) => p.y));

  const nw = _toIsoPoint(minTileX, minTileY);
  const ne = _toIsoPoint(maxTileX + 1, minTileY);
  const se = _toIsoPoint(maxTileX + 1, maxTileY + 1);
  const sw = _toIsoPoint(minTileX, maxTileY + 1);

  return {
    nw, ne, se, sw,
    center: {
      x: (nw.x + ne.x + se.x + sw.x) / 4,
      y: (nw.y + ne.y + se.y + sw.y) / 4,
    },
  };
}

function _toIsoPoint(x: number, y: number): IsoPoint {
  const pos = calculateIsoPosition(x, y);
  return { x: pos.screenX, y: pos.screenY };
}

export function shiftShape(shape: FootprintShape, offsetX: number, offsetY: number): FootprintShape {
  return {
    nw: shiftPoint(shape.nw, offsetX, offsetY),
    ne: shiftPoint(shape.ne, offsetX, offsetY),
    se: shiftPoint(shape.se, offsetX, offsetY),
    sw: shiftPoint(shape.sw, offsetX, offsetY),
    center: shiftPoint(shape.center, offsetX, offsetY),
  };
}

export function scaleShape(shape: FootprintShape, scale: number): FootprintShape {
  return {
    nw: scalePoint(shape.nw, shape.center, scale),
    ne: scalePoint(shape.ne, shape.center, scale),
    se: scalePoint(shape.se, shape.center, scale),
    sw: scalePoint(shape.sw, shape.center, scale),
    center: { ...shape.center },
  };
}

export function shiftPoint(point: IsoPoint, offsetX: number, offsetY: number): IsoPoint {
  return { x: point.x + offsetX, y: point.y + offsetY };
}

export function scalePoint(point: IsoPoint, center: IsoPoint, scale: number): IsoPoint {
  return {
    x: center.x + (point.x - center.x) * scale,
    y: center.y + (point.y - center.y) * scale,
  };
}

export function lerpPoint(from: IsoPoint, to: IsoPoint, t: number): IsoPoint {
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
  };
}

// ── Drawing primitives ─────────────────────────────────────────────────────────

export function drawIsoPolygon(
  g: Graphics,
  points: IsoPoint[],
  fill: number,
  fillAlpha: number,
  stroke: number,
  strokeAlpha: number,
): void {
  g.lineStyle(1, stroke, strokeAlpha);
  g.beginFill(fill, fillAlpha);
  g.drawPolygon(points.flatMap((p) => [p.x, p.y]));
  g.endFill();
}

export function drawIsoDiamond(
  g: Graphics,
  shape: FootprintShape,
  fill: number,
  fillAlpha: number,
  stroke: number,
  strokeAlpha: number,
): void {
  drawIsoPolygon(g, [shape.nw, shape.ne, shape.se, shape.sw], fill, fillAlpha, stroke, strokeAlpha);
}

export function drawDiamond(
  g: Graphics,
  tile: Point,
  fill: number,
  fillAlpha: number,
  stroke: number,
  strokeAlpha: number,
): void {
  const pos = calculateIsoPosition(tile.x, tile.y);
  const hw = TILE_WIDTH / 2;
  const hh = TILE_HEIGHT / 2;
  g.lineStyle(1, stroke, strokeAlpha);
  g.beginFill(fill, fillAlpha);
  g.drawPolygon([
    pos.screenX, pos.screenY,
    pos.screenX + hw, pos.screenY + hh,
    pos.screenX, pos.screenY + TILE_HEIGHT,
    pos.screenX - hw, pos.screenY + hh,
  ]);
  g.endFill();
}

// ── Sprite ─────────────────────────────────────────────────────────────────────

export function drawSprite(
  container: Container,
  texture: Texture,
  item: FurnitureCatalogItem,
  bounds: ScreenBounds,
): void {
  const sprite = new Sprite(texture);
  sprite.anchor.set(item.anchorX ?? 0.5, item.anchorY ?? 1);
  sprite.scale.set(item.scale ?? 1);
  sprite.x = (bounds.minX + bounds.maxX) / 2 + item.renderOffsetX;
  sprite.y = bounds.maxY + item.renderOffsetY;
  container.addChild(sprite);
}

// ── Procedural furniture shapes ────────────────────────────────────────────────

export function drawSofa(g: Graphics, footprint: FootprintShape, offsetX: number, offsetY: number): void {
  const seatTop = shiftShape(footprint, offsetX, offsetY + 8);
  const seatBottom = shiftShape(seatTop, 0, 18);
  const backTop = {
    nw: shiftPoint(seatTop.nw, 0, -28),
    ne: shiftPoint(seatTop.ne, 0, -28),
  };

  drawIsoPolygon(g, [seatTop.sw, seatTop.se, seatBottom.se, seatBottom.sw], 0x13542c, 1, 0x07150b, 0.85);
  drawIsoPolygon(g, [seatTop.ne, seatTop.se, seatBottom.se, seatBottom.ne], 0x174f2c, 1, 0x07150b, 0.75);
  drawIsoDiamond(g, seatTop, 0x2d9550, 1, 0x0a1f11, 0.9);
  drawIsoPolygon(g, [backTop.nw, backTop.ne, seatTop.ne, seatTop.nw], 0x237c45, 1, 0x08180d, 0.9);

  const leftArmTop = scaleShape({
    nw: seatTop.nw,
    ne: lerpPoint(seatTop.nw, seatTop.ne, 0.16),
    se: lerpPoint(seatTop.sw, seatTop.se, 0.16),
    sw: seatTop.sw,
    center: seatTop.center,
  }, 1);
  const rightArmTop = scaleShape({
    nw: lerpPoint(seatTop.nw, seatTop.ne, 0.84),
    ne: seatTop.ne,
    se: seatTop.se,
    sw: lerpPoint(seatTop.sw, seatTop.se, 0.84),
    center: seatTop.center,
  }, 1);

  drawIsoDiamond(g, leftArmTop, 0x1c6b3b, 1, 0x07150b, 0.75);
  drawIsoDiamond(g, rightArmTop, 0x1c6b3b, 1, 0x07150b, 0.75);

  g.lineStyle(1, 0x9ff0b0, 0.45);
  g.moveTo(backTop.nw.x + 8, backTop.nw.y + 4);
  g.lineTo(backTop.ne.x - 8, backTop.ne.y + 4);
  g.moveTo(seatTop.sw.x + 10, seatTop.sw.y - 2);
  g.lineTo(seatTop.se.x - 10, seatTop.se.y - 2);
}

export function drawCoffeeTable(g: Graphics, footprint: FootprintShape, offsetX: number, offsetY: number): void {
  const top = shiftShape(scaleShape(footprint, 0.88), offsetX, offsetY - 2);
  const bottom = shiftShape(top, 0, 8);

  drawIsoPolygon(g, [top.sw, top.se, bottom.se, bottom.sw], 0x3f2310, 1, 0x160b04, 0.85);
  drawIsoPolygon(g, [top.ne, top.se, bottom.se, bottom.ne], 0x4f2d16, 1, 0x160b04, 0.75);
  drawIsoDiamond(g, top, 0x7a4a25, 1, 0x1d1007, 0.9);

  const legAnchors = [
    lerpPoint(bottom.nw, bottom.center, 0.45),
    lerpPoint(bottom.ne, bottom.center, 0.45),
    lerpPoint(bottom.se, bottom.center, 0.45),
    lerpPoint(bottom.sw, bottom.center, 0.45),
  ];

  g.lineStyle(3, 0x2b170b, 0.95);
  for (const leg of legAnchors) {
    g.moveTo(leg.x, leg.y);
    g.lineTo(leg.x, leg.y + 16);
  }

  g.lineStyle(1, 0xb77a3d, 0.6);
  g.moveTo(top.nw.x + 8, top.nw.y + 4);
  g.lineTo(top.ne.x - 8, top.ne.y + 4);
  g.moveTo(top.sw.x + 8, top.sw.y - 4);
  g.lineTo(top.se.x - 8, top.se.y - 4);
}

export function drawChair(g: Graphics, footprint: FootprintShape, offsetX: number, offsetY: number): void {
  const seat = shiftShape(scaleShape(footprint, 0.72), offsetX, offsetY + 4);
  const seatBottom = shiftShape(seat, 0, 10);
  const backTop = {
    nw: shiftPoint(seat.nw, 0, -26),
    ne: shiftPoint(seat.ne, 0, -26),
  };

  drawIsoPolygon(g, [seat.sw, seat.se, seatBottom.se, seatBottom.sw], 0x7a1922, 1, 0x210606, 0.9);
  drawIsoPolygon(g, [seat.ne, seat.se, seatBottom.se, seatBottom.ne], 0x8c202b, 1, 0x210606, 0.8);
  drawIsoDiamond(g, seat, 0xd23b49, 1, 0x210606, 0.9);
  drawIsoPolygon(g, [backTop.nw, backTop.ne, seat.ne, seat.nw], 0xb92e3a, 1, 0x210606, 0.9);

  g.lineStyle(3, 0x3a1014, 0.95);
  g.moveTo(seatBottom.center.x, seatBottom.center.y - 2);
  g.lineTo(footprint.center.x + offsetX, footprint.center.y + 12);

  const base = shiftShape(scaleShape(footprint, 0.36), offsetX, 12);
  drawIsoDiamond(g, base, 0x4a1319, 1, 0x210606, 0.75);

  g.lineStyle(1, 0xff8a96, 0.45);
  g.moveTo(backTop.nw.x + 4, backTop.nw.y + 4);
  g.lineTo(backTop.ne.x - 4, backTop.ne.y + 4);
}

export function drawGenericBlock(g: Graphics, bounds: ScreenBounds, offsetX: number, offsetY: number): void {
  const width = Math.min(70, bounds.maxX - bounds.minX - 18);
  const cx = (bounds.minX + bounds.maxX) / 2 + offsetX;
  const y = bounds.maxY - 34 + offsetY;
  g.lineStyle(2, 0x111111, 0.8);
  g.beginFill(0x8a8f9a);
  g.drawRect(cx - width / 2, y, width, 24);
  g.endFill();
}

// ── Main shared entry point ────────────────────────────────────────────────────

/**
 * Draws furniture visuals (shadow + body) into the given container.
 *
 * - Does NOT clear the container — caller must do that first.
 * - Does NOT set zIndex — caller sets it when needed.
 * - Does NOT trigger async texture loading — caller handles that.
 *
 * Uses the cached texture if provided; falls back to procedural placeholder if null.
 */
export function drawFurnitureIntoContainer(
  container: Container,
  furniture: FurniturePosition,
  item: FurnitureCatalogItem,
  texture: Texture | null,
): void {
  // getFurnitureFootprint only uses x, y, rotation — safe to cast FurniturePosition
  const footprint = getFurnitureFootprint(furniture as unknown as RoomFurniture, item);
  const bounds = getScreenBounds(footprint);
  const shape = getFootprintShape(footprint);

  const shadow = new Graphics();
  drawIsoDiamond(shadow, shiftShape(shape, 0, 5), 0x000000, 0.22, 0x000000, 0.12);
  container.addChild(shadow);

  if (texture) {
    drawSprite(container, texture, item, bounds);
  } else {
    const visual = new Graphics();
    switch (furniture.catalogCode) {
      case 'green_leather_sofa':
        drawSofa(visual, shape, item.renderOffsetX, item.renderOffsetY);
        break;
      case 'dark_wood_coffee_table':
      case 'table_silo_med':
        drawCoffeeTable(visual, shape, item.renderOffsetX, item.renderOffsetY);
        break;
      case 'red_executive_chair':
        drawChair(visual, shape, item.renderOffsetX, item.renderOffsetY);
        break;
      default:
        drawGenericBlock(visual, bounds, item.renderOffsetX, item.renderOffsetY);
        break;
    }
    container.addChild(visual);
  }
}
