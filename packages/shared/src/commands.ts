export const CMD = {
  MOVE_TO: 'MOVE_TO',
  SEND_CHAT: 'SEND_CHAT',
  PLACE_FURNITURE: 'PLACE_FURNITURE',
  PICKUP_FURNITURE: 'PICKUP_FURNITURE',
  ROTATE_FURNITURE: 'ROTATE_FURNITURE',
  MOVE_FURNITURE: 'MOVE_FURNITURE',
} as const;

export type CmdType = (typeof CMD)[keyof typeof CMD];

// Implemented in FASE 3
export interface MoveToPayload {
  x: number;
  y: number;
}

export interface SendChatPayload {
  message: string;
}

// Defined for future phases
export interface PlaceFurniturePayload {
  catalogCode: string;
  x: number;
  y: number;
  rotation: number;
}

export interface PickupFurniturePayload {
  furnitureId: string;
}

export interface RotateFurniturePayload {
  furnitureId: string;
  rotation: number;
}

export interface MoveFurniturePayload {
  furnitureId: string;
  x: number;
  y: number;
  rotation?: number;
}
