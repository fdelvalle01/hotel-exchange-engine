import { Application, Container, Graphics } from 'pixi.js';
import { FURNITURE_CATALOG } from '@hotel-exchange/assets-metadata';
import type { RoomData } from '@hotel-exchange/shared';
import {
  TILE_WIDTH,
  TILE_HEIGHT,
  decodeFloorMap,
  findPath,
  getBlockedTiles,
  getFurnitureFootprint,
  getTileKey,
  validateFurniturePlacement,
} from '@hotel-exchange/room-engine';
import type { FurnitureCatalogItem, Point, RoomFurniture, Tile } from '@hotel-exchange/room-engine';
import { renderFloor } from './renderers/floorRenderer';
import { AvatarRenderer } from './renderers/avatarRenderer';
import { FurnitureRenderer } from './renderers/furnitureRenderer';
import { PlacementRenderer } from './renderers/placementRenderer';
import { renderOverlay } from './renderers/overlayRenderer';
import type { HoveredTile } from './renderers/overlayRenderer';
import type { ClientInventoryItem, ClientUser } from '../types/room.types';

const ROOM_DEBUG = import.meta.env.VITE_ROOM_DEBUG === 'true';
const CAMERA_TOP_PADDING = 24;

export class RoomRenderer {
  private app: Application;
  private canvas: HTMLCanvasElement;
  private camera: Container;

  private floorLayer: Container;
  private pathLayer: Container;
  private worldLayer: Container;
  private overlayLayer: Container;
  private selectionLayer: Container;
  private placementLayer: Container;
  private furnitureRenderer: FurnitureRenderer;
  private avatarRenderer: AvatarRenderer;
  private placementRenderer: PlacementRenderer;

  private roomData: RoomData | null = null;
  private tiles: Tile[][] | null = null;
  private users = new Map<string, ClientUser>();
  private mySessionId = '';
  private furnitureList: RoomFurniture[] = [];
  private furnitureBlockedTiles = new Set<string>();

  private myPosition: Point | null = null;
  private hoveredTile: HoveredTile | null = null;
  private destinationTile: Point | null = null;
  private currentPath: Point[] | null = null;

  // Placement mode state
  private activePlacementItem: ClientInventoryItem | null = null;
  private activePlacementCatalogItem: FurnitureCatalogItem | null = null;
  private placementRotation = 0;
  private onPlacementConfirmCb: ((catalogCode: string, x: number, y: number, rotation: number) => void) | null = null;
  private onPlacementCancelCb: (() => void) | null = null;

  // Move mode state
  private activeMoveFurniture: { id: string; catalogCode: string; rotation: number } | null = null;
  private activeMoveCatalogItem: FurnitureCatalogItem | null = null;
  private onMoveConfirmCb: ((furnitureId: string, x: number, y: number, rotation: number) => void) | null = null;
  private onMoveCancelCb: (() => void) | null = null;

  // Selection highlight + placement validity
  private selectedFurnitureId: string | null = null;
  private lastPlacementValid = false;

  private onFurnitureClickCb: ((id: string, ownerUserId: string, clientX: number, clientY: number) => void) | null = null;
  private onTileClickCb: (x: number, y: number) => void;
  private pointerMoveHandler: (e: PointerEvent) => void;
  private clickHandler: (e: PointerEvent) => void;
  private contextMenuHandler: (e: MouseEvent) => void;

  constructor(container: HTMLElement, onTileClick: (x: number, y: number) => void) {
    this.onTileClickCb = onTileClick;

    const w = container.clientWidth || 900;
    const h = container.clientHeight || 520;

    this.app = new Application({
      width: w,
      height: h,
      backgroundColor: 0x0a0a14,
      antialias: false,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });

    this.canvas = this.app.view as HTMLCanvasElement;
    container.appendChild(this.canvas);

    this.camera = new Container();
    this.app.stage.addChild(this.camera);

    this.floorLayer = new Container();
    this.pathLayer = new Container();
    this.worldLayer = new Container();
    this.overlayLayer = new Container();
    this.selectionLayer = new Container();
    this.placementLayer = new Container();
    this.worldLayer.sortableChildren = true;
    this.furnitureRenderer = new FurnitureRenderer(this.worldLayer, FURNITURE_CATALOG);
    this.avatarRenderer = new AvatarRenderer(this.worldLayer);
    this.placementRenderer = new PlacementRenderer(this.placementLayer);

    this.camera.addChild(this.floorLayer);
    this.camera.addChild(this.pathLayer);
    this.camera.addChild(this.worldLayer);
    this.camera.addChild(this.overlayLayer);
    this.camera.addChild(this.selectionLayer);
    this.camera.addChild(this.placementLayer);

    if (ROOM_DEBUG) {
      console.log(
        `[RoomDebug] camera layers ready: floor, path, world, overlay, selection, placement` +
        ` | count=${this.camera.children.length}`,
      );
    }

    this.pointerMoveHandler = (e) => this.handlePointerMove(e);
    this.clickHandler = (e) => this.handleClick(e);
    this.contextMenuHandler = (e) => this.handleContextMenu(e);
    this.canvas.addEventListener('pointermove', this.pointerMoveHandler);
    this.canvas.addEventListener('pointerdown', this.clickHandler);
    this.canvas.addEventListener('contextmenu', this.contextMenuHandler);
  }

  renderFloor(roomData: RoomData): void {
    this.roomData = roomData;
    this.tiles = decodeFloorMap(roomData.floorMap, roomData.width, roomData.height);
    this.updateCameraPosition();
    renderFloor(this.floorLayer, roomData, 0, 0);
  }

  updateUsers(users: Map<string, ClientUser>, mySessionId: string): void {
    if (ROOM_DEBUG) console.log(`[RoomDebug] updateUsers: ${users.size} user(s)`);

    this.users = users;
    this.mySessionId = mySessionId;

    const me = users.get(mySessionId);
    if (me) {
      const newPos: Point = { x: me.x, y: me.y };
      const arrived =
        this.destinationTile &&
        newPos.x === this.destinationTile.x &&
        newPos.y === this.destinationTile.y;

      this.myPosition = newPos;

      if (arrived) {
        this.destinationTile = null;
        this.currentPath = null;
      } else if (this.destinationTile) {
        this.recalcPath();
      }

      this.renderOverlayInternal();
    }

    this.renderWorldEntities();
  }

  updateFurniture(furnitureList: RoomFurniture[]): void {
    if (ROOM_DEBUG) {
      console.log(`[RoomDebug] updateFurniture: ${furnitureList.length} item(s)`);
    }

    this.furnitureList = furnitureList.map((furniture) => ({ ...furniture }));
    this.furnitureBlockedTiles = getBlockedTiles(this.furnitureList, FURNITURE_CATALOG);

    if (this.destinationTile) {
      this.recalcPath();
      this.renderOverlayInternal();
    }

    this.renderWorldEntities();
    this.renderSelectionLayer();
  }

  enterPlacementMode(
    item: ClientInventoryItem,
    onConfirm: (catalogCode: string, x: number, y: number, rotation: number) => void,
    onCancel: () => void,
  ): void {
    const catalogItem = FURNITURE_CATALOG[item.catalogCode];
    if (!catalogItem) {
      if (ROOM_DEBUG) console.warn(`[placement-preview] unknown catalogCode: ${item.catalogCode}`);
      return;
    }

    this.activePlacementItem = item;
    this.activePlacementCatalogItem = catalogItem;
    this.placementRotation = catalogItem.defaultDirection ?? 0;
    this.onPlacementConfirmCb = onConfirm;
    this.onPlacementCancelCb = onCancel;

    // Clear movement overlays while in placement mode
    this.destinationTile = null;
    this.currentPath = null;
    this.renderOverlayInternal();

    if (ROOM_DEBUG) {
      console.log(
        `[placement-preview] enter placement` +
        ` code=${item.catalogCode} name=${item.name}` +
        ` rotation=${this.placementRotation}`,
      );
    }
  }

  setFurnitureClickCallback(
    cb: (id: string, ownerUserId: string, clientX: number, clientY: number) => void,
  ): void {
    this.onFurnitureClickCb = cb;
  }

  setSelectedFurniture(id: string | null): void {
    this.selectedFurnitureId = id;
    this.renderSelectionLayer();
    if (ROOM_DEBUG) console.log(`[RoomDebug] setSelectedFurniture: ${id ?? 'null'}`);
  }

  enterMoveMode(
    furnitureId: string,
    catalogCode: string,
    rotation: number,
    onConfirm: (furnitureId: string, x: number, y: number, rotation: number) => void,
    onCancel: () => void,
  ): void {
    const catalogItem = FURNITURE_CATALOG[catalogCode];
    if (!catalogItem) {
      if (ROOM_DEBUG) console.warn(`[move-preview] unknown catalogCode: ${catalogCode}`);
      return;
    }
    this.activeMoveFurniture = { id: furnitureId, catalogCode, rotation };
    this.activeMoveCatalogItem = catalogItem;
    this.onMoveConfirmCb = onConfirm;
    this.onMoveCancelCb = onCancel;
    this.destinationTile = null;
    this.currentPath = null;
    this.renderOverlayInternal();
    if (ROOM_DEBUG) {
      console.log(`[move-preview] enter move mode id=${furnitureId} code=${catalogCode}`);
    }
  }

  exitMoveMode(): void {
    this.activeMoveFurniture = null;
    this.activeMoveCatalogItem = null;
    this.onMoveConfirmCb = null;
    this.onMoveCancelCb = null;
    this.placementRenderer.clear();
    if (ROOM_DEBUG) console.log('[move-preview] exit move mode');
  }

  exitPlacementMode(): void {
    this.activePlacementItem = null;
    this.activePlacementCatalogItem = null;
    this.placementRotation = 0;
    this.onPlacementConfirmCb = null;
    this.onPlacementCancelCb = null;
    this.placementRenderer.clear();

    if (ROOM_DEBUG) {
      console.log('[placement-preview] exit placement mode');
    }
  }

  resize(w: number, h: number): void {
    this.app.renderer.resize(w, h);
    this.updateCameraPosition();
    if (ROOM_DEBUG) console.log(`[RoomDebug] resize -> ${w}x${h}`);
  }

  destroy(): void {
    this.canvas.removeEventListener('pointermove', this.pointerMoveHandler);
    this.canvas.removeEventListener('pointerdown', this.clickHandler);
    this.canvas.removeEventListener('contextmenu', this.contextMenuHandler);
    this.placementRenderer.destroy();
    this.app.destroy(true, { children: true });
  }

  private updateCameraPosition(): void {
    if (!this.roomData) return;

    const dpr = window.devicePixelRatio || 1;
    const logicalW = this.app.renderer.width / dpr;
    const logicalH = this.app.renderer.height / dpr;
    const roomIsoH =
      (this.roomData.width - 1 + this.roomData.height - 1) * (TILE_HEIGHT / 2) +
      TILE_HEIGHT;

    this.camera.x = Math.floor(logicalW / 2);
    this.camera.y = Math.floor(Math.max(CAMERA_TOP_PADDING, (logicalH - roomIsoH) / 2));

    if (ROOM_DEBUG) {
      console.log(
        `[RoomDebug] camera -> (${this.camera.x}, ${this.camera.y})` +
        ` canvas ${logicalW}x${logicalH} roomIsoH=${roomIsoH}`,
      );
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    const tile = this.pointerToTile(e);
    const prev = this.hoveredTile;
    this.hoveredTile = tile;

    if (this.activePlacementItem) {
      this.updatePlacementGhost(tile);
      this.canvas.style.cursor = !tile ? 'default' : this.lastPlacementValid ? 'pointer' : 'not-allowed';
      return;
    }

    if (this.activeMoveFurniture) {
      this.updateMoveGhost(tile);
      this.canvas.style.cursor = !tile ? 'default' : this.lastPlacementValid ? 'pointer' : 'not-allowed';
      return;
    }

    if (!tile) {
      this.canvas.style.cursor = 'default';
    } else if (tile.walkable) {
      this.canvas.style.cursor = 'pointer';
    } else {
      const fAtTile = this.getFurnitureAtTile(tile.x, tile.y);
      if (fAtTile && fAtTile.ownerUserId === this.mySessionId) {
        this.canvas.style.cursor = 'pointer';
      } else if (fAtTile) {
        this.canvas.style.cursor = 'default';
      } else {
        this.canvas.style.cursor = 'not-allowed';
      }
    }

    const changed =
      (prev === null) !== (tile === null) ||
      (prev !== null && tile !== null && (prev.x !== tile.x || prev.y !== tile.y));

    if (changed) {
      if (ROOM_DEBUG && tile) {
        console.log(`[RoomDebug] hover (${tile.x},${tile.y}) walkable=${tile.walkable}`);
      }
      this.renderOverlayInternal();
    }
  }

  private handleClick(e: PointerEvent): void {
    // Right click is handled via contextmenu — skip here to avoid double-firing
    if (e.button !== 0) return;

    if (this.activePlacementItem && this.activePlacementCatalogItem && this.roomData) {
      const tile = this.pointerToTile(e);
      if (!tile) return;

      const fakeFurniture: RoomFurniture = {
        id: '__preview__',
        catalogCode: this.activePlacementItem.catalogCode,
        x: tile.x,
        y: tile.y,
        rotation: this.placementRotation,
        ownerUserId: '',
        state: 0,
      };

      const result = validateFurniturePlacement(
        this.roomData,
        this.furnitureList,
        FURNITURE_CATALOG,
        fakeFurniture,
      );

      const isValid = result.valid && this.activePlacementItem.quantity > 0;

      if (isValid) {
        const payload = {
          catalogCode: this.activePlacementItem.catalogCode,
          x: tile.x,
          y: tile.y,
          rotation: this.placementRotation,
        };
        if (ROOM_DEBUG) {
          console.log('[placement-preview] confirm', payload);
        }
        this.onPlacementConfirmCb?.(payload.catalogCode, payload.x, payload.y, payload.rotation);
      } else if (ROOM_DEBUG) {
        console.log(`[placement-preview] click on invalid tile (${tile.x},${tile.y}) reason=${result.reason ?? 'quantity=0'}`);
      }
      return;
    }

    if (this.activeMoveFurniture && this.activeMoveCatalogItem && this.roomData) {
      const tile = this.pointerToTile(e);
      if (!tile) return;

      const fakeFurniture: RoomFurniture = {
        id: '__preview__',
        catalogCode: this.activeMoveFurniture.catalogCode,
        x: tile.x,
        y: tile.y,
        rotation: this.activeMoveFurniture.rotation,
        ownerUserId: '',
        state: 0,
      };

      const otherFurniture = this.furnitureList.filter((f) => f.id !== this.activeMoveFurniture!.id);

      const result = validateFurniturePlacement(
        this.roomData,
        otherFurniture,
        FURNITURE_CATALOG,
        fakeFurniture,
      );

      if (result.valid) {
        if (ROOM_DEBUG) {
          console.log(`[move-preview] confirm id=${this.activeMoveFurniture.id} → (${tile.x},${tile.y})`);
        }
        this.onMoveConfirmCb?.(
          this.activeMoveFurniture.id,
          tile.x,
          tile.y,
          this.activeMoveFurniture.rotation,
        );
      } else if (ROOM_DEBUG) {
        console.log(`[move-preview] click on invalid tile (${tile.x},${tile.y}) reason=${result.reason}`);
      }
      return;
    }

    const tile = this.pointerToTile(e);
    if (!tile) return;

    if (!tile.walkable) {
      const furniture = this.getFurnitureAtTile(tile.x, tile.y);
      if (furniture) {
        if (furniture.ownerUserId === this.mySessionId) {
          if (ROOM_DEBUG) console.log(`[RoomDebug] click on own furniture id=${furniture.id}`);
          this.onFurnitureClickCb?.(furniture.id, furniture.ownerUserId, e.clientX, e.clientY);
        } else if (ROOM_DEBUG) {
          console.log(`[RoomDebug] click on furniture owner=${furniture.ownerUserId} (not mine)`);
        }
      }
      return;
    }

    this.destinationTile = { x: tile.x, y: tile.y };
    this.recalcPath();
    this.renderOverlayInternal();

    if (ROOM_DEBUG) {
      console.log(`[RoomDebug] click -> tile (${tile.x},${tile.y})`);
    }
    this.onTileClickCb(tile.x, tile.y);
  }

  private handleContextMenu(e: MouseEvent): void {
    e.preventDefault();
    if (this.activePlacementItem) {
      if (ROOM_DEBUG) console.log('[placement-preview] cancel (right click)');
      this.onPlacementCancelCb?.();
    } else if (this.activeMoveFurniture) {
      if (ROOM_DEBUG) console.log('[move-preview] cancel (right click)');
      this.onMoveCancelCb?.();
    }
  }

  private updatePlacementGhost(tile: HoveredTile | null): void {
    if (!this.activePlacementItem || !this.activePlacementCatalogItem || !this.roomData) {
      this.placementRenderer.clear();
      this.lastPlacementValid = false;
      return;
    }

    if (!tile) {
      this.placementRenderer.clear();
      this.lastPlacementValid = false;
      return;
    }

    const fakeFurniture: RoomFurniture = {
      id: '__preview__',
      catalogCode: this.activePlacementItem.catalogCode,
      x: tile.x,
      y: tile.y,
      rotation: this.placementRotation,
      ownerUserId: '',
      state: 0,
    };

    const footprint = getFurnitureFootprint(fakeFurniture, this.activePlacementCatalogItem);

    const result = validateFurniturePlacement(
      this.roomData,
      this.furnitureList,
      FURNITURE_CATALOG,
      fakeFurniture,
    );

    const isValid = result.valid && this.activePlacementItem.quantity > 0;
    this.lastPlacementValid = isValid;

    if (ROOM_DEBUG && !result.valid) {
      console.log(`[placement-preview] invalid reason: ${result.reason}`);
    }

    this.placementRenderer.update(
      this.activePlacementCatalogItem,
      tile,
      this.placementRotation,
      isValid,
      footprint,
    );
  }

  private updateMoveGhost(tile: HoveredTile | null): void {
    if (!this.activeMoveFurniture || !this.activeMoveCatalogItem || !this.roomData) {
      this.placementRenderer.clear();
      this.lastPlacementValid = false;
      return;
    }
    if (!tile) {
      this.placementRenderer.clear();
      this.lastPlacementValid = false;
      return;
    }

    const fakeFurniture: RoomFurniture = {
      id: '__preview__',
      catalogCode: this.activeMoveFurniture.catalogCode,
      x: tile.x,
      y: tile.y,
      rotation: this.activeMoveFurniture.rotation,
      ownerUserId: '',
      state: 0,
    };

    const footprint = getFurnitureFootprint(fakeFurniture, this.activeMoveCatalogItem);

    // Self-exclusion: exclude the furniture being moved from collision check
    const otherFurniture = this.furnitureList.filter((f) => f.id !== this.activeMoveFurniture!.id);

    const result = validateFurniturePlacement(
      this.roomData,
      otherFurniture,
      FURNITURE_CATALOG,
      fakeFurniture,
    );

    this.lastPlacementValid = result.valid;

    if (ROOM_DEBUG && !result.valid) {
      console.log(`[move-preview] invalid reason: ${result.reason}`);
    }

    this.placementRenderer.update(
      this.activeMoveCatalogItem,
      tile,
      this.activeMoveFurniture.rotation,
      result.valid,
      footprint,
    );
  }

  private getFurnitureAtTile(x: number, y: number): RoomFurniture | null {
    for (const furniture of this.furnitureList) {
      const item = FURNITURE_CATALOG[furniture.catalogCode];
      if (!item) continue;
      const footprint = getFurnitureFootprint(furniture, item);
      if (footprint.some((p) => p.x === x && p.y === y)) {
        return furniture;
      }
    }
    return null;
  }

  private pointerToTile(e: PointerEvent): HoveredTile | null {
    if (!this.roomData || !this.tiles) return null;

    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const logicalW = this.app.renderer.width / dpr;
    const logicalH = this.app.renderer.height / dpr;

    const px = (e.clientX - rect.left) * (logicalW / rect.width);
    const py = (e.clientY - rect.top) * (logicalH / rect.height);

    const relX = px - this.camera.x;
    const relY = py - this.camera.y;
    const a = relX / (TILE_WIDTH / 2);
    const b = relY / (TILE_HEIGHT / 2);
    const tileX = Math.round((a + b) / 2);
    const tileY = Math.round((b - a) / 2);

    if (tileX < 0 || tileY < 0 || tileX >= this.roomData.width || tileY >= this.roomData.height) {
      return null;
    }

    const tile = this.tiles[tileY]?.[tileX];
    if (!tile?.exists) return null;

    const blockedByFurniture = this.furnitureBlockedTiles.has(getTileKey(tileX, tileY));
    return { x: tileX, y: tileY, walkable: tile.walkable && !blockedByFurniture };
  }

  private recalcPath(): void {
    if (!this.roomData || !this.myPosition || !this.destinationTile) {
      this.currentPath = null;
      return;
    }

    this.currentPath = findPath(
      this.roomData,
      this.furnitureList,
      FURNITURE_CATALOG,
      this.myPosition,
      this.destinationTile,
    );
  }

  private renderWorldEntities(): void {
    this.furnitureRenderer.update(this.furnitureList);
    this.avatarRenderer.update(this.users, this.mySessionId, 0, 0);
    this.worldLayer.sortChildren();

    if (ROOM_DEBUG) {
      console.log(`[RoomDebug] worldLayer children after update: ${this.worldLayer.children.length}`);
    }
  }

  private renderOverlayInternal(): void {
    renderOverlay(
      this.overlayLayer,
      this.pathLayer,
      this.hoveredTile,
      this.destinationTile,
      this.currentPath,
    );
  }

  private renderSelectionLayer(): void {
    this.selectionLayer.removeChildren();
    if (!this.selectedFurnitureId) return;
    const f = this.furnitureList.find((fi) => fi.id === this.selectedFurnitureId);
    if (!f) return;
    const catalogItem = FURNITURE_CATALOG[f.catalogCode];
    if (!catalogItem) return;
    const footprint = getFurnitureFootprint(f, catalogItem);
    const g = new Graphics();
    const hw = TILE_WIDTH / 2;
    const hh = TILE_HEIGHT / 2;
    for (const pt of footprint) {
      const sx = (pt.x - pt.y) * hw;
      const sy = (pt.x + pt.y) * hh;
      g.lineStyle(2, 0x44bbff, 0.85);
      g.beginFill(0x44bbff, 0.10);
      g.drawPolygon([sx, sy, sx + hw, sy + hh, sx, sy + TILE_HEIGHT, sx - hw, sy + hh]);
      g.endFill();
    }
    this.selectionLayer.addChild(g);
  }
}
