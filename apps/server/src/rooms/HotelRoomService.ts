import {
  validateFurniturePlacement,
  validateMovement,
  type FurnitureCatalog,
  type RoomFurniture,
  type RoomModel,
} from '@hotel-exchange/room-engine';
import type { MoveFurniturePayload, PickupFurniturePayload, PlaceFurniturePayload, RotateFurniturePayload } from '@hotel-exchange/shared';

export interface UserRecord {
  userId: string;
  username: string;
  x: number;
  y: number;
  direction: number;
}

export interface ChatRecord {
  id: string;
  userId: string;
  username: string;
  message: string;
  timestamp: number;
}

export interface InventoryItemRecord {
  catalogCode: string;
  quantity: number;
}

export interface UserInventoryRecord {
  userId: string;
  items: InventoryItemRecord[];
}

export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string };

export class HotelRoomService {
  private readonly users = new Map<string, UserRecord>();
  private readonly inventories = new Map<string, UserInventoryRecord>();
  private readonly dbUserIdsBySessionId = new Map<string, string>();
  private readonly furniture: RoomFurniture[];
  private readonly chatMessages: ChatRecord[] = [];

  private static readonly MAX_CHAT = 50;
  private static readonly MAX_MSG_LENGTH = 140;
  private placementSequence = 0;

  constructor(
    private readonly roomModel: RoomModel,
    private readonly catalog: FurnitureCatalog,
    initialFurniture: RoomFurniture[] = []
  ) {
    this.furniture = [...initialFurniture];
  }

  addUser(
    userId: string,
    username: string,
    inventoryItems?: InventoryItemRecord[],
    dbUserId?: string,
  ): UserRecord {
    const sanitized = username.trim() || `Guest_${userId.slice(0, 6)}`;
    const user: UserRecord = {
      userId,
      username: sanitized,
      x: this.roomModel.spawnX,
      y: this.roomModel.spawnY,
      direction: this.roomModel.spawnDirection,
    };
    this.users.set(userId, user);
    this.inventories.set(userId, {
      userId,
      items: inventoryItems
        ? inventoryItems.map((item) => ({ ...item }))
        : this.createInitialInventoryForUser(sanitized),
    });
    if (dbUserId) {
      this.dbUserIdsBySessionId.set(userId, dbUserId);
    } else {
      this.dbUserIdsBySessionId.delete(userId);
    }
    return { ...user };
  }

  removeUser(userId: string): boolean {
    this.inventories.delete(userId);
    this.dbUserIdsBySessionId.delete(userId);
    return this.users.delete(userId);
  }

  getUser(userId: string): UserRecord | undefined {
    const u = this.users.get(userId);
    return u ? { ...u } : undefined;
  }

  getUserCount(): number {
    return this.users.size;
  }

  getDbUserIdForSession(userId: string): string | undefined {
    return this.dbUserIdsBySessionId.get(userId);
  }

  createInitialInventoryForUser(username: string): InventoryItemRecord[] {
    const normalized = username.trim().toLowerCase();
    const seed =
      normalized === 'trader'
        ? [
            ['green_leather_sofa', 1],
            ['dark_wood_coffee_table', 1],
            ['red_executive_chair', 1],
            ['table_silo_med', 1],
          ]
        : normalized === 'broker'
          ? [
              ['dark_wood_coffee_table', 1],
              ['red_executive_chair', 1],
              ['table_silo_med', 1],
            ]
          : [
              ['table_silo_med', 1],
              ['red_executive_chair', 1],
            ];

    return seed
      .filter(([catalogCode]) => Boolean(this.catalog[String(catalogCode)]))
      .map(([catalogCode, quantity]) => ({
        catalogCode: String(catalogCode),
        quantity: Number(quantity),
      }));
  }

  getInventoryForUser(userId: string): UserInventoryRecord | undefined {
    const inventory = this.inventories.get(userId);
    if (!inventory) return undefined;

    return {
      userId: inventory.userId,
      items: inventory.items.map((item) => ({ ...item })),
    };
  }

  handleMoveTo(
    userId: string,
    payload: { x: number; y: number }
  ): ServiceResult<UserRecord> {
    const user = this.users.get(userId);
    if (!user) {
      return { ok: false, code: 'NOT_JOINED', message: 'User not in room' };
    }

    const to = { x: Math.floor(payload.x), y: Math.floor(payload.y) };

    const validation = validateMovement(
      this.roomModel,
      this.furniture,
      this.catalog,
      { x: user.x, y: user.y },
      to
    );

    if (!validation.valid) {
      return {
        ok: false,
        code: 'INVALID_MOVE',
        message: validation.reason ?? 'Movement not allowed',
      };
    }

    user.direction = computeDirection(user.x, user.y, to.x, to.y);
    user.x = to.x;
    user.y = to.y;

    return { ok: true, data: { ...user } };
  }

  handleSendChat(
    userId: string,
    payload: { message: string }
  ): ServiceResult<ChatRecord> {
    const user = this.users.get(userId);
    if (!user) {
      return { ok: false, code: 'NOT_JOINED', message: 'User not in room' };
    }

    const message = (payload?.message ?? '').trim();

    if (!message) {
      return { ok: false, code: 'INVALID_CHAT', message: 'Message cannot be empty' };
    }

    if (message.length > HotelRoomService.MAX_MSG_LENGTH) {
      return {
        ok: false,
        code: 'INVALID_CHAT',
        message: `Message too long (max ${HotelRoomService.MAX_MSG_LENGTH} chars)`,
      };
    }

    const chat: ChatRecord = {
      id: `${userId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      userId,
      username: user.username,
      message,
      timestamp: Date.now(),
    };

    this.chatMessages.push(chat);
    if (this.chatMessages.length > HotelRoomService.MAX_CHAT) {
      this.chatMessages.shift();
    }

    return { ok: true, data: { ...chat } };
  }

  handlePlaceFurniture(
    userId: string,
    payload: PlaceFurniturePayload,
  ): ServiceResult<RoomFurniture> {
    const user = this.users.get(userId);
    if (!user) {
      return { ok: false, code: 'NOT_JOINED', message: 'User not in room' };
    }

    const { catalogCode, x, y, rotation } = payload;

    if (!this.catalog[catalogCode]) {
      return { ok: false, code: 'INVALID_CATALOG', message: `Unknown catalog item: ${catalogCode}` };
    }

    const inventory = this.inventories.get(userId);
    const inventoryItem = inventory?.items.find((i) => i.catalogCode === catalogCode);

    if (!inventoryItem) {
      return { ok: false, code: 'NOT_IN_INVENTORY', message: `Item ${catalogCode} not in inventory` };
    }

    if (inventoryItem.quantity <= 0) {
      return { ok: false, code: 'INSUFFICIENT_QUANTITY', message: `No ${catalogCode} left in inventory` };
    }

    const candidate: RoomFurniture = {
      id: '__placement_check__',
      catalogCode,
      x: Math.floor(x),
      y: Math.floor(y),
      rotation,
      ownerUserId: user.userId,
      state: 0,
    };

    const validation = validateFurniturePlacement(
      this.roomModel,
      this.furniture,
      this.catalog,
      candidate,
    );

    if (!validation.valid) {
      return {
        ok: false,
        code: 'INVALID_PLACEMENT',
        message: validation.reason ?? 'Placement not allowed',
      };
    }

    const newFurniture: RoomFurniture = {
      ...candidate,
      id: `placed-${++this.placementSequence}`,
    };

    this.furniture.push(newFurniture);
    inventoryItem.quantity -= 1;

    return { ok: true, data: { ...newFurniture } };
  }

  handlePickupFurniture(
    userId: string,
    payload: PickupFurniturePayload,
  ): ServiceResult<RoomFurniture> {
    const user = this.users.get(userId);
    if (!user) {
      return { ok: false, code: 'NOT_JOINED', message: 'User not in room' };
    }

    const { furnitureId } = payload;
    if (!furnitureId || typeof furnitureId !== 'string') {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'furnitureId must be a non-empty string' };
    }

    const furnitureIndex = this.furniture.findIndex((f) => f.id === furnitureId);
    if (furnitureIndex === -1) {
      return { ok: false, code: 'FURNITURE_NOT_FOUND', message: `Furniture ${furnitureId} not found` };
    }

    const furniture = this.furniture[furnitureIndex];

    if (!furniture.ownerUserId || furniture.ownerUserId === 'system') {
      return { ok: false, code: 'SYSTEM_FURNITURE', message: 'System furniture cannot be picked up' };
    }

    if (furniture.ownerUserId !== userId) {
      return { ok: false, code: 'NOT_OWNER', message: 'You do not own this furniture' };
    }

    if (!this.catalog[furniture.catalogCode]) {
      return { ok: false, code: 'INVALID_CATALOG', message: `Unknown catalog item: ${furniture.catalogCode}` };
    }

    const removed = { ...furniture };
    this.furniture.splice(furnitureIndex, 1);

    const inventory = this.inventories.get(userId);
    if (inventory) {
      const item = inventory.items.find((i) => i.catalogCode === removed.catalogCode);
      if (item) {
        item.quantity += 1;
      } else {
        inventory.items.push({ catalogCode: removed.catalogCode, quantity: 1 });
      }
    }

    return { ok: true, data: removed };
  }

  handleRotateFurniture(
    userId: string,
    payload: RotateFurniturePayload,
  ): ServiceResult<RoomFurniture> {
    const user = this.users.get(userId);
    if (!user) {
      return { ok: false, code: 'NOT_JOINED', message: 'User not in room' };
    }

    const { furnitureId, rotation } = payload;

    if (!furnitureId || typeof furnitureId !== 'string' || typeof rotation !== 'number') {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'furnitureId and rotation are required' };
    }

    const VALID_ROTATIONS = new Set([0, 2, 4, 6]);
    if (!VALID_ROTATIONS.has(rotation)) {
      return { ok: false, code: 'INVALID_ROTATION', message: 'Rotation must be 0, 2, 4, or 6' };
    }

    const furnitureIndex = this.furniture.findIndex((f) => f.id === furnitureId);
    if (furnitureIndex === -1) {
      return { ok: false, code: 'FURNITURE_NOT_FOUND', message: `Furniture ${furnitureId} not found` };
    }

    const furniture = this.furniture[furnitureIndex];

    if (!furniture.ownerUserId || furniture.ownerUserId === 'system') {
      return { ok: false, code: 'SYSTEM_FURNITURE', message: 'System furniture cannot be rotated' };
    }

    if (furniture.ownerUserId !== userId) {
      return { ok: false, code: 'NOT_OWNER', message: 'You do not own this furniture' };
    }

    if (!this.catalog[furniture.catalogCode]) {
      return { ok: false, code: 'INVALID_CATALOG', message: `Unknown catalog item: ${furniture.catalogCode}` };
    }

    // No-op: requested rotation matches current rotation; state unchanged
    if (furniture.rotation === rotation) {
      return { ok: true, data: { ...furniture } };
    }

    const candidate: RoomFurniture = { ...furniture, rotation };

    // Exclude the furniture itself so the validator does not detect self-collision
    const otherFurniture = this.furniture.filter((f) => f.id !== furnitureId);

    const validation = validateFurniturePlacement(
      this.roomModel,
      otherFurniture,
      this.catalog,
      candidate,
    );

    if (!validation.valid) {
      return {
        ok: false,
        code: 'INVALID_PLACEMENT',
        message: validation.reason ?? 'Rotation not allowed',
      };
    }

    this.furniture[furnitureIndex] = { ...furniture, rotation };

    return { ok: true, data: { ...this.furniture[furnitureIndex] } };
  }

  handleMoveFurniture(
    userId: string,
    payload: MoveFurniturePayload,
  ): ServiceResult<RoomFurniture> {
    const user = this.users.get(userId);
    if (!user) {
      return { ok: false, code: 'NOT_JOINED', message: 'User not in room' };
    }

    const { furnitureId, x, y } = payload;
    const rotation = payload.rotation;

    if (
      !furnitureId ||
      typeof furnitureId !== 'string' ||
      typeof x !== 'number' ||
      typeof y !== 'number' ||
      (rotation !== undefined && typeof rotation !== 'number')
    ) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'furnitureId, x and y are required' };
    }

    const furnitureIndex = this.furniture.findIndex((f) => f.id === furnitureId);
    if (furnitureIndex === -1) {
      return { ok: false, code: 'FURNITURE_NOT_FOUND', message: `Furniture ${furnitureId} not found` };
    }

    const furniture = this.furniture[furnitureIndex];

    if (!furniture.ownerUserId || furniture.ownerUserId === 'system') {
      return { ok: false, code: 'SYSTEM_FURNITURE', message: 'System furniture cannot be moved' };
    }

    if (furniture.ownerUserId !== userId) {
      return { ok: false, code: 'NOT_OWNER', message: 'You do not own this furniture' };
    }

    if (!this.catalog[furniture.catalogCode]) {
      return { ok: false, code: 'INVALID_CATALOG', message: `Unknown catalog item: ${furniture.catalogCode}` };
    }

    const VALID_ROTATIONS = new Set([0, 2, 4, 6]);
    if (rotation !== undefined && !VALID_ROTATIONS.has(rotation)) {
      return { ok: false, code: 'INVALID_ROTATION', message: 'Rotation must be 0, 2, 4, or 6' };
    }

    const finalRotation = rotation !== undefined ? rotation : furniture.rotation;

    const candidate: RoomFurniture = {
      ...furniture,
      x: Math.floor(x),
      y: Math.floor(y),
      rotation: finalRotation,
    };

    // Exclude the furniture itself to avoid self-collision at the current position
    const otherFurniture = this.furniture.filter((f) => f.id !== furnitureId);

    const validation = validateFurniturePlacement(
      this.roomModel,
      otherFurniture,
      this.catalog,
      candidate,
    );

    if (!validation.valid) {
      return {
        ok: false,
        code: 'INVALID_PLACEMENT',
        message: validation.reason ?? 'Move not allowed',
      };
    }

    this.furniture[furnitureIndex] = { ...candidate };

    return { ok: true, data: { ...this.furniture[furnitureIndex] } };
  }

  getChatMessages(): ChatRecord[] {
    return [...this.chatMessages];
  }

  getFurnitureList(): RoomFurniture[] {
    return [...this.furniture];
  }
}

function computeDirection(fromX: number, fromY: number, toX: number, toY: number): number {
  const dx = toX - fromX;
  const dy = toY - fromY;
  if (dx === 0 && dy === 0) return 2;
  if (dx > 0 && dy === 0) return 2; // East
  if (dx < 0 && dy === 0) return 6; // West
  if (dx === 0 && dy > 0) return 4; // South
  if (dx === 0 && dy < 0) return 0; // North
  if (dx > 0 && dy < 0) return 1; // NE
  if (dx > 0 && dy > 0) return 3; // SE
  if (dx < 0 && dy > 0) return 5; // SW
  return 7; // NW
}
