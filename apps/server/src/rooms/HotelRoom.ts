import { Client, Room } from 'colyseus';
import { CMD, EVT } from '@hotel-exchange/shared';
import type { MoveFurniturePayload, PickupFurniturePayload, PlaceFurniturePayload, RotateFurniturePayload } from '@hotel-exchange/shared';
import type { RoomFurniture } from '@hotel-exchange/room-engine';
import { EXCHANGE_LOBBY_01 } from '../data/roomModels';
import { HotelRoomService } from './HotelRoomService';
import {
  ChatMessageState,
  HotelRoomState,
  InventoryItemState,
  RoomFurnitureState,
  RoomUser,
  UserInventoryState,
} from './HotelRoomState';
import {
  createMemoryRoomBootstrap,
  createMemoryUserBootstrap,
  getPersistenceDisabledReason,
  loadRoomBootstrap,
  loadUserBootstrap,
  shouldAttemptPersistenceDatabase,
  type RoomBootstrap,
  type UserBootstrap,
} from './RoomPersistenceLoader';

interface JoinOptions {
  username?: string;
}

interface MoveToMsg {
  x: number;
  y: number;
}

interface SendChatMsg {
  message: string;
}

export class HotelRoom extends Room<HotelRoomState> {
  private service!: HotelRoomService;

  onCreate() {
    this.setState(new HotelRoomState());

    if (!shouldAttemptPersistenceDatabase()) {
      const bootstrap = createMemoryRoomBootstrap(getPersistenceDisabledReason());
      this.applyRoomBootstrap(bootstrap);
      this.registerMessageHandlers();
      this.logRoomBootstrap(bootstrap);
      return;
    }

    return this.createFromPersistence();
  }

  onJoin(client: Client, options: JoinOptions = {}) {
    const username = options.username?.trim() || `Guest_${client.sessionId.slice(0, 6)}`;

    if (!shouldAttemptPersistenceDatabase()) {
      const bootstrap = createMemoryUserBootstrap(
        {
          sessionId: client.sessionId,
          username,
          fallbackInventory: (name) => this.service.createInitialInventoryForUser(name),
        },
        getPersistenceDisabledReason(),
      );
      this.applyUserBootstrap(client, bootstrap);
      return;
    }

    return this.joinFromPersistence(client, username);
  }

  onLeave(client: Client) {
    const record = this.service.getUser(client.sessionId);
    const username = record?.username ?? client.sessionId;
    this.service.removeUser(client.sessionId);
    this.state.users.delete(client.sessionId);
    this.state.inventories.delete(client.sessionId);
    console.log(`[HotelRoom] ${username} left`);
  }

  private handleMoveTo(client: Client, msg: MoveToMsg) {
    if (!msg || typeof msg.x !== 'number' || typeof msg.y !== 'number') {
      this.sendError(client, 'INVALID_MOVE', 'Payload must have numeric x and y');
      return;
    }

    const result = this.service.handleMoveTo(client.sessionId, msg);

    if (!result.ok) {
      this.sendError(client, result.code, result.message);
      return;
    }

    const stateUser = this.state.users.get(client.sessionId);
    if (stateUser) {
      stateUser.x = result.data.x;
      stateUser.y = result.data.y;
      stateUser.direction = result.data.direction;
    }
  }

  private handleSendChat(client: Client, msg: SendChatMsg) {
    if (!msg || typeof msg.message !== 'string') {
      this.sendError(client, 'INVALID_CHAT', 'Payload must have a string message');
      return;
    }

    const result = this.service.handleSendChat(client.sessionId, msg);

    if (!result.ok) {
      this.sendError(client, result.code, result.message);
      return;
    }

    const chatState = new ChatMessageState();
    chatState.id = result.data.id;
    chatState.userId = result.data.userId;
    chatState.username = result.data.username;
    chatState.message = result.data.message;
    chatState.timestamp = result.data.timestamp;
    this.state.chatMessages.push(chatState);

    if (this.state.chatMessages.length > 50) {
      this.state.chatMessages.splice(0, 1);
    }
  }

  private handlePlaceFurniture(client: Client, msg: PlaceFurniturePayload) {
    if (
      !msg ||
      typeof msg.catalogCode !== 'string' ||
      typeof msg.x !== 'number' ||
      typeof msg.y !== 'number' ||
      typeof msg.rotation !== 'number'
    ) {
      this.sendError(client, 'INVALID_PLACEMENT', 'Payload must have catalogCode, x, y, rotation');
      return;
    }

    const result = this.service.handlePlaceFurniture(client.sessionId, msg);

    if (!result.ok) {
      this.sendError(client, result.code, result.message);
      return;
    }

    const f = result.data;
    const stateFurniture = new RoomFurnitureState();
    stateFurniture.id = f.id;
    stateFurniture.catalogCode = f.catalogCode;
    stateFurniture.x = f.x;
    stateFurniture.y = f.y;
    stateFurniture.rotation = f.rotation;
    stateFurniture.ownerUserId = f.ownerUserId;
    stateFurniture.state = f.state;
    this.state.furniture.set(f.id, stateFurniture);

    this.syncInventoryToState(client.sessionId);

    console.log(`[HotelRoom] PLACE_FURNITURE ${f.catalogCode} id=${f.id} at (${f.x},${f.y}) by ${client.sessionId}`);
  }

  private handlePickupFurniture(client: Client, msg: PickupFurniturePayload) {
    if (!msg || typeof msg.furnitureId !== 'string' || !msg.furnitureId) {
      this.sendError(client, 'INVALID_PAYLOAD', 'Payload must have a non-empty string furnitureId');
      return;
    }

    const result = this.service.handlePickupFurniture(client.sessionId, msg);

    if (!result.ok) {
      this.sendError(client, result.code, result.message);
      return;
    }

    this.state.furniture.delete(result.data.id);
    this.syncInventoryToState(client.sessionId);

    console.log(`[HotelRoom] PICKUP_FURNITURE id=${result.data.id} catalogCode=${result.data.catalogCode} by ${client.sessionId}`);
  }

  private handleMoveFurniture(client: Client, msg: MoveFurniturePayload) {
    if (
      !msg ||
      typeof msg.furnitureId !== 'string' ||
      !msg.furnitureId ||
      typeof msg.x !== 'number' ||
      typeof msg.y !== 'number'
    ) {
      this.sendError(client, 'INVALID_PAYLOAD', 'Payload must have furnitureId, x and y');
      return;
    }

    const result = this.service.handleMoveFurniture(client.sessionId, msg);

    if (!result.ok) {
      this.sendError(client, result.code, result.message);
      return;
    }

    const stateFurniture = this.state.furniture.get(result.data.id);
    if (stateFurniture) {
      stateFurniture.x = result.data.x;
      stateFurniture.y = result.data.y;
      stateFurniture.rotation = result.data.rotation;
    }

    console.log(`[HotelRoom] MOVE_FURNITURE id=${result.data.id} → (${result.data.x},${result.data.y}) by ${client.sessionId}`);
  }

  private handleRotateFurniture(client: Client, msg: RotateFurniturePayload) {
    if (
      !msg ||
      typeof msg.furnitureId !== 'string' ||
      !msg.furnitureId ||
      typeof msg.rotation !== 'number'
    ) {
      this.sendError(client, 'INVALID_PAYLOAD', 'Payload must have furnitureId and numeric rotation');
      return;
    }

    const result = this.service.handleRotateFurniture(client.sessionId, msg);

    if (!result.ok) {
      this.sendError(client, result.code, result.message);
      return;
    }

    const stateFurniture = this.state.furniture.get(result.data.id);
    if (stateFurniture) {
      stateFurniture.rotation = result.data.rotation;
    }

    console.log(`[HotelRoom] ROTATE_FURNITURE id=${result.data.id} rotation=${result.data.rotation} by ${client.sessionId}`);
  }

  private sendError(client: Client, code: string, message: string) {
    client.send(EVT.ERROR_MESSAGE, { code, message });
  }

  private async createFromPersistence(): Promise<void> {
    const bootstrap = await loadRoomBootstrap({ roomCode: EXCHANGE_LOBBY_01.code });
    this.applyRoomBootstrap(bootstrap);
    this.registerMessageHandlers();
    this.logRoomBootstrap(bootstrap);
  }

  private async joinFromPersistence(client: Client, username: string): Promise<void> {
    const bootstrap = await loadUserBootstrap({
      sessionId: client.sessionId,
      username,
      fallbackInventory: (name) => this.service.createInitialInventoryForUser(name),
    });
    this.applyUserBootstrap(client, bootstrap);
  }

  private applyRoomBootstrap(bootstrap: RoomBootstrap) {
    this.state.roomId = bootstrap.room.id;
    this.state.roomCode = bootstrap.room.code;
    this.service = new HotelRoomService(bootstrap.room, bootstrap.catalog, bootstrap.roomFurniture);
    this.syncFurnitureState(bootstrap.roomFurniture);
  }

  private applyUserBootstrap(client: Client, bootstrap: UserBootstrap) {
    const record = this.service.addUser(
      client.sessionId,
      bootstrap.username,
      bootstrap.inventory,
      bootstrap.dbUserId,
    );

    const stateUser = new RoomUser();
    stateUser.userId = record.userId;
    stateUser.username = record.username;
    stateUser.x = record.x;
    stateUser.y = record.y;
    stateUser.direction = record.direction;
    this.state.users.set(client.sessionId, stateUser);
    this.syncInventoryToState(client.sessionId);
    this.logUserBootstrap(bootstrap);

    console.log(`[HotelRoom] ${record.username} joined (${client.sessionId}) at (${record.x},${record.y})`);
  }

  private registerMessageHandlers() {
    this.onMessage('MOVE_TO', (client: Client, msg: MoveToMsg) => {
      this.handleMoveTo(client, msg);
    });

    this.onMessage('SEND_CHAT', (client: Client, msg: SendChatMsg) => {
      this.handleSendChat(client, msg);
    });

    this.onMessage(CMD.PLACE_FURNITURE, (client: Client, msg: PlaceFurniturePayload) => {
      this.handlePlaceFurniture(client, msg);
    });

    this.onMessage(CMD.PICKUP_FURNITURE, (client: Client, msg: PickupFurniturePayload) => {
      this.handlePickupFurniture(client, msg);
    });

    this.onMessage(CMD.ROTATE_FURNITURE, (client: Client, msg: RotateFurniturePayload) => {
      this.handleRotateFurniture(client, msg);
    });

    this.onMessage(CMD.MOVE_FURNITURE, (client: Client, msg: MoveFurniturePayload) => {
      this.handleMoveFurniture(client, msg);
    });
  }

  private logRoomBootstrap(bootstrap: RoomBootstrap) {
    if (bootstrap.source === 'db') {
      console.log(`[Persistence] Loaded room ${bootstrap.room.code} from DB`);
      return;
    }

    console.warn(
      `[Persistence] Using in-memory fallback for room ${bootstrap.room.code}: ${bootstrap.reason ?? 'unknown reason'}`,
    );
  }

  private logUserBootstrap(bootstrap: UserBootstrap) {
    if (bootstrap.source === 'db') {
      console.log(`[Persistence] Loaded inventory for ${bootstrap.username} from DB`);
      return;
    }

    console.warn(
      `[Persistence] Using in-memory inventory fallback for ${bootstrap.username}: ${bootstrap.reason ?? 'unknown reason'}`,
    );
  }

  private syncFurnitureState(furnitureList: RoomFurniture[]) {
    this.state.furniture.clear();

    for (const furniture of furnitureList) {
      const stateFurniture = new RoomFurnitureState();
      stateFurniture.id = furniture.id;
      stateFurniture.catalogCode = furniture.catalogCode;
      stateFurniture.x = furniture.x;
      stateFurniture.y = furniture.y;
      stateFurniture.rotation = furniture.rotation;
      stateFurniture.ownerUserId = furniture.ownerUserId;
      stateFurniture.state = furniture.state;
      this.state.furniture.set(furniture.id, stateFurniture);
    }
  }

  private syncInventoryToState(userId: string) {
    const inventory = this.service.getInventoryForUser(userId);
    if (!inventory) {
      this.state.inventories.delete(userId);
      return;
    }

    const inventoryState = new UserInventoryState();
    inventoryState.userId = inventory.userId;

    for (const item of inventory.items) {
      const itemState = new InventoryItemState();
      itemState.catalogCode = item.catalogCode;
      itemState.quantity = item.quantity;
      inventoryState.items.set(item.catalogCode, itemState);
    }

    this.state.inventories.set(userId, inventoryState);
  }
}
