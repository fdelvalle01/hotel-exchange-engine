import { ArraySchema, MapSchema, Schema, type } from '@colyseus/schema';

export class RoomUser extends Schema {
  @type('string') userId: string = '';
  @type('string') username: string = '';
  @type('number') x: number = 0;
  @type('number') y: number = 0;
  @type('number') direction: number = 2;
}

export class RoomFurnitureState extends Schema {
  @type('string') id: string = '';
  @type('string') catalogCode: string = '';
  @type('number') x: number = 0;
  @type('number') y: number = 0;
  @type('number') rotation: number = 0;
  @type('string') ownerUserId: string = '';
  @type('number') state: number = 0;
}

export class InventoryItemState extends Schema {
  @type('string') catalogCode: string = '';
  @type('number') quantity: number = 0;
}

export class UserInventoryState extends Schema {
  @type('string') userId: string = '';
  @type({ map: InventoryItemState }) items = new MapSchema<InventoryItemState>();
}

export class ChatMessageState extends Schema {
  @type('string') id: string = '';
  @type('string') userId: string = '';
  @type('string') username: string = '';
  @type('string') message: string = '';
  @type('number') timestamp: number = 0;
}

export class HotelRoomState extends Schema {
  @type('string') roomId: string = '';
  @type('string') roomCode: string = '';
  @type({ map: RoomUser }) users = new MapSchema<RoomUser>();
  @type({ map: RoomFurnitureState }) furniture = new MapSchema<RoomFurnitureState>();
  @type({ map: UserInventoryState }) inventories = new MapSchema<UserInventoryState>();
  @type([ChatMessageState]) chatMessages = new ArraySchema<ChatMessageState>();
}
