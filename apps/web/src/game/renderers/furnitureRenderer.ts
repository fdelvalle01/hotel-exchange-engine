import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import {
  calculateDepth,
  calculateIsoPosition,
  getFurnitureFootprint,
} from '@hotel-exchange/room-engine';
import type {
  FurnitureCatalog,
  FurnitureCatalogItem,
  RoomFurniture,
} from '@hotel-exchange/room-engine';
import {
  drawDiamond,
  drawFurnitureIntoContainer,
  getScreenBounds,
} from './furnitureVisuals';
import {
  getCachedFurnitureTexture,
  getFurnitureTextureCacheKey,
  hasFurnitureTextureLoadFailed,
  loadFurnitureTexture,
} from '../assets/furnitureTextureLoader';

const ROOM_DEBUG = import.meta.env.VITE_ROOM_DEBUG === 'true';

type EntityContainer = Container & {
  __entityType?: 'furniture';
};

const debugLabelStyle = new TextStyle({
  fontFamily: 'Courier New',
  fontSize: 9,
  fill: 0xd8f6ff,
  stroke: 0x000000,
  strokeThickness: 2,
});

export class FurnitureRenderer {
  private readonly containers = new Map<string, EntityContainer>();
  private readonly furnitureById = new Map<string, RoomFurniture>();
  private readonly pendingTextureKeysByFurniture = new Map<string, string>();

  constructor(
    private readonly layer: Container,
    private readonly catalog: FurnitureCatalog,
  ) {}

  update(furnitureList: RoomFurniture[]): void {
    const seen = new Set<string>();

    for (const furniture of furnitureList) {
      seen.add(furniture.id);

      let container = this.containers.get(furniture.id);
      if (!container) {
        container = new Container() as EntityContainer;
        container.__entityType = 'furniture';
        this.containers.set(furniture.id, container);
        this.layer.addChild(container);
      }

      const snapshot = { ...furniture };
      this.furnitureById.set(furniture.id, snapshot);
      this.renderFurniture(container, snapshot);
    }

    for (const [id, container] of this.containers) {
      if (!seen.has(id)) {
        this.layer.removeChild(container);
        container.destroy({ children: true });
        this.containers.delete(id);
        this.furnitureById.delete(id);
        this.pendingTextureKeysByFurniture.delete(id);
      }
    }

    this.layer.sortChildren();
  }

  private renderFurniture(container: EntityContainer, furniture: RoomFurniture): void {
    container.removeChildren();
    container.x = 0;
    container.y = 0;

    const item = this.catalog[furniture.catalogCode];
    if (!item) {
      drawUnknownFurniture(container, furniture);
      container.zIndex = calculateDepth(furniture.x, furniture.y);
      return;
    }

    const footprint = getFurnitureFootprint(furniture, item);
    const texture = getCachedFurnitureTexture(item);
    const renderMode = texture ? 'sprite' : 'fallback';
    container.zIndex = calculateDepth(furniture.x, furniture.y, footprint) + item.depthOffset;

    if (ROOM_DEBUG) {
      const bounds = getScreenBounds(footprint);
      const cx = (bounds.minX + bounds.maxX) / 2;
      const cy = (bounds.minY + bounds.maxY) / 2;
      console.log(
        `[RoomDebug] drawing furniture id=${furniture.id} catalogCode=${furniture.catalogCode}` +
        ` spriteKey=${item.spriteKey} spritePath=${item.spritePath || '(none)'}` +
        ` renderMode=${renderMode}` +
        ` tile(${furniture.x},${furniture.y}) screen(${cx.toFixed(0)},${cy.toFixed(0)})` +
        ` footprint=${footprint.length}`,
      );
    }

    drawFurnitureIntoContainer(container, furniture, item, texture);

    if (ROOM_DEBUG) {
      const debugG = new Graphics();
      for (const tile of footprint) {
        drawDiamond(debugG, tile, 0x44ddff, 0.12, 0x88eeff, 0.5);
      }
      container.addChild(debugG);

      const bounds = getScreenBounds(footprint);
      const label = new Text(furniture.catalogCode, debugLabelStyle);
      label.anchor.set(0.5, 1);
      label.x = (bounds.minX + bounds.maxX) / 2;
      label.y = bounds.minY - 2;
      container.addChild(label);
    }

    if (!texture) {
      this.queueTextureLoad(furniture, item);
    }
  }

  private queueTextureLoad(furniture: RoomFurniture, item: FurnitureCatalogItem): void {
    if (!item.spritePath || hasFurnitureTextureLoadFailed(item)) {
      return;
    }

    const cacheKey = getFurnitureTextureCacheKey(item);
    if (this.pendingTextureKeysByFurniture.get(furniture.id) === cacheKey) {
      return;
    }

    this.pendingTextureKeysByFurniture.set(furniture.id, cacheKey);

    loadFurnitureTexture(item).then((texture) => {
      if (this.pendingTextureKeysByFurniture.get(furniture.id) !== cacheKey) {
        return;
      }

      this.pendingTextureKeysByFurniture.delete(furniture.id);
      if (!texture) return;

      const container = this.containers.get(furniture.id);
      const latest = this.furnitureById.get(furniture.id);
      if (!container || !latest || latest.catalogCode !== furniture.catalogCode) {
        return;
      }

      this.renderFurniture(container, latest);
      this.layer.sortChildren();
    });
  }
}

// ── Unknown furniture fallback ─────────────────────────────────────────────────

function drawUnknownFurniture(container: Container, furniture: RoomFurniture): void {
  const pos = calculateIsoPosition(furniture.x, furniture.y);
  const g = new Graphics();
  g.lineStyle(2, 0x000000, 0.8);
  g.beginFill(0xff4fd8, 0.8);
  g.drawRect(pos.screenX - 18, pos.screenY + 4, 36, 28);
  g.endFill();
  container.addChild(g);
}
