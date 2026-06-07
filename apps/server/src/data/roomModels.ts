import type { RoomModel } from '@hotel-exchange/room-engine';
import { EXCHANGE_LOBBY_01 as LOBBY, ROOM_REGISTRY as REGISTRY } from '@hotel-exchange/shared';

// RoomData (shared) is structurally identical to RoomModel (room-engine) — direct assignment is safe.
export const EXCHANGE_LOBBY_01: RoomModel = LOBBY;
export const ROOM_REGISTRY: Record<string, RoomModel> = REGISTRY as Record<string, RoomModel>;
