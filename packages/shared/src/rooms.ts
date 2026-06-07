// Static room definitions shared between server and web.
// Single source of truth for floor maps — do NOT duplicate in apps/server or apps/web.

export interface RoomData {
  id: string;
  code: string;
  name: string;
  width: number;
  height: number;
  /** Newline-separated rows of tile characters. See room-engine floorMap rules. */
  floorMap: string;
  spawnX: number;
  spawnY: number;
  spawnDirection: number;
  wallMode: string;
}

// exchange_lobby_01 — 12x12 octagon, all tiles height 0, spawn at (5,5)
// x=void, 0=walkable, b=blocked
//
//   xxxx0000xxxx   row 0
//   xxx000000xxx   row 1
//   xx00000000xx   row 2
//   x0000000000x   row 3
//   000000000000   row 4-7
//   x0000000000x   row 8
//   xx00000000xx   row 9
//   xxx000000xxx   row 10
//   xxxx0000xxxx   row 11
export const EXCHANGE_LOBBY_01: RoomData = {
  id: 'exchange_lobby_01',
  code: 'exchange_lobby_01',
  name: 'Main Lobby',
  width: 12,
  height: 12,
  floorMap: [
    'xxxx0000xxxx',
    'xxx000000xxx',
    'xx00000000xx',
    'x0000000000x',
    '000000000000',
    '000000000000',
    '000000000000',
    '000000000000',
    'x0000000000x',
    'xx00000000xx',
    'xxx000000xxx',
    'xxxx0000xxxx',
  ].join('\n'),
  spawnX: 5,
  spawnY: 5,
  spawnDirection: 2,
  wallMode: 'normal',
};

export const ROOM_REGISTRY: Record<string, RoomData> = {
  [EXCHANGE_LOBBY_01.code]: EXCHANGE_LOBBY_01,
};
