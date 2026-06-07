import { Container, Graphics } from 'pixi.js';
import { TILE_WIDTH, TILE_HEIGHT } from '@hotel-exchange/room-engine';
import type { FurnitureCatalogItem, Point } from '@hotel-exchange/room-engine';
import { drawFurnitureIntoContainer } from './furnitureVisuals';
import {
  getCachedFurnitureTexture,
  hasFurnitureTextureLoadFailed,
  loadFurnitureTexture,
} from '../assets/furnitureTextureLoader';

const ROOM_DEBUG = import.meta.env.VITE_ROOM_DEBUG === 'true';

function tileTipX(tx: number, ty: number): number {
  return (tx - ty) * (TILE_WIDTH / 2);
}
function tileTipY(tx: number, ty: number): number {
  return (tx + ty) * (TILE_HEIGHT / 2);
}

function drawTileDiamond(
  g: Graphics,
  tx: number,
  ty: number,
  fill: number,
  fillAlpha: number,
  stroke: number,
  strokeAlpha: number,
): void {
  const sx = tileTipX(tx, ty);
  const sy = tileTipY(tx, ty);
  const hw = TILE_WIDTH / 2;
  const hh = TILE_HEIGHT / 2;
  g.lineStyle(1.5, stroke, strokeAlpha);
  g.beginFill(fill, fillAlpha);
  g.drawPolygon([sx, sy, sx + hw, sy + hh, sx, sy + TILE_HEIGHT, sx - hw, sy + hh]);
  g.endFill();
}

export class PlacementRenderer {
  private readonly footprintG: Graphics;
  private readonly ghostContainer: Container;

  // Track last rendered state to avoid redrawing on every pixel of pointer move
  private lastTile: { x: number; y: number } | null = null;
  private lastIsValid: boolean | null = null;

  constructor(layer: Container) {
    this.footprintG = new Graphics();
    this.ghostContainer = new Container();
    layer.addChild(this.footprintG);
    layer.addChild(this.ghostContainer);
  }

  /**
   * Update the placement preview. Called on every pointer-move in placement mode.
   *
   * @param catalogItem  - The item being placed (null → clear)
   * @param tile         - Current hover tile (null → off canvas)
   * @param rotation     - Current rotation of the item being placed
   * @param isValid      - Whether this tile is a valid placement position
   * @param footprint    - Pre-computed footprint tiles
   */
  update(
    catalogItem: FurnitureCatalogItem | null,
    tile: Point | null,
    rotation: number,
    isValid: boolean,
    footprint: Point[],
  ): void {
    if (!catalogItem || !tile || footprint.length === 0) {
      this.clear();
      return;
    }

    // Skip re-draw if tile and validity haven't changed
    if (
      this.lastTile &&
      this.lastTile.x === tile.x &&
      this.lastTile.y === tile.y &&
      this.lastIsValid === isValid
    ) {
      return;
    }
    this.lastTile = { x: tile.x, y: tile.y };
    this.lastIsValid = isValid;

    this.renderFootprint(footprint, isValid);
    this.renderGhost(catalogItem, tile, rotation, isValid);

    if (ROOM_DEBUG) {
      console.log(
        `[placement-preview] hover (${tile.x},${tile.y})` +
        ` footprint=[${footprint.map((p) => `(${p.x},${p.y})`).join(',')}]` +
        ` valid=${isValid}`,
      );
    }
  }

  clear(): void {
    this.footprintG.clear();
    this.clearGhostChildren();
    this.lastTile = null;
    this.lastIsValid = null;
  }

  destroy(): void {
    this.footprintG.destroy();
    this.clearGhostChildren();
    this.ghostContainer.destroy();
  }

  // ── Private ────────────────────────────────────────────────────────────────

  private renderFootprint(footprint: Point[], isValid: boolean): void {
    this.footprintG.clear();

    const fillColor = isValid ? 0x00dd77 : 0xff4444;
    const fillAlpha = isValid ? 0.38 : 0.32;
    const strokeColor = isValid ? 0x44ffaa : 0xff7777;
    const strokeAlpha = isValid ? 0.92 : 0.85;

    for (const fp of footprint) {
      drawTileDiamond(this.footprintG, fp.x, fp.y, fillColor, fillAlpha, strokeColor, strokeAlpha);
    }
  }

  private renderGhost(
    catalogItem: FurnitureCatalogItem,
    tile: Point,
    rotation: number,
    isValid: boolean,
  ): void {
    this.clearGhostChildren();

    const texture = getCachedFurnitureTexture(catalogItem);
    const renderMode = texture ? 'sprite' : 'procedural';

    if (ROOM_DEBUG) {
      console.log(
        `[placement-preview] ghost renderMode=${renderMode}` +
        ` code=${catalogItem.code} tile=(${tile.x},${tile.y})`,
      );
    }

    const furniture = {
      catalogCode: catalogItem.code,
      x: tile.x,
      y: tile.y,
      rotation,
    };

    drawFurnitureIntoContainer(this.ghostContainer, furniture, catalogItem, texture);

    this.ghostContainer.alpha = isValid ? 0.60 : 0.38;

    // Trigger texture load so next hover picks it up (no re-render callback here)
    if (!texture && catalogItem.spritePath && !hasFurnitureTextureLoadFailed(catalogItem)) {
      loadFurnitureTexture(catalogItem);
    }
  }

  private clearGhostChildren(): void {
    const removed = this.ghostContainer.removeChildren();
    for (const child of removed) {
      child.destroy();
    }
  }
}
