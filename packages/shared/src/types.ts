export type Direction = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type UserId = string;
export type RoomId = string;

export interface ChatMessage {
  id: string;
  userId: UserId;
  username: string;
  message: string;
  timestamp: number;
}

export interface UserSnapshot {
  userId: UserId;
  username: string;
  x: number;
  y: number;
  direction: Direction;
}

export interface FurnitureSnapshot {
  id: string;
  catalogCode: string;
  x: number;
  y: number;
  rotation: number;
  ownerUserId: UserId;
  state: number;
}

export interface InventoryItemSnapshot {
  catalogCode: string;
  quantity: number;
}

export interface UserInventorySnapshot {
  userId: UserId;
  items: InventoryItemSnapshot[];
}

export interface ErrorPayload {
  code: string;
  message: string;
}
