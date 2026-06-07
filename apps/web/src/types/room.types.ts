export interface ClientUser {
  userId: string;
  username: string;
  x: number;
  y: number;
  direction: number;
}

export interface ClientChatMessage {
  id: string;
  userId: string;
  username: string;
  message: string;
  timestamp: number;
}

export interface ClientFurniture {
  id: string;
  catalogCode: string;
  x: number;
  y: number;
  rotation: number;
  ownerUserId: string;
  state: number;
}

export interface ClientInventoryItem {
  catalogCode: string;
  name: string;
  quantity: number;
  width: number;
  height: number;
  spritePath: string;
  canSit: boolean;
  canWalk: boolean;
  canStack: boolean;
  blocksMovement: boolean;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';
