// Server → Client events (sent via client.send / broadcast)

export const EVT = {
  ERROR_MESSAGE: 'ERROR_MESSAGE',
  USER_JOINED: 'USER_JOINED',
  USER_LEFT: 'USER_LEFT',
  USER_MOVED: 'USER_MOVED',
  CHAT_MESSAGE: 'CHAT_MESSAGE',
  ROOM_STATE_SNAPSHOT: 'ROOM_STATE_SNAPSHOT',
} as const;

export type EvtType = (typeof EVT)[keyof typeof EVT];
