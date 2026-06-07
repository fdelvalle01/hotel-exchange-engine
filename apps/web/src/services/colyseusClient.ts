import { Client } from 'colyseus.js';

const COLYSEUS_URL = import.meta.env.VITE_COLYSEUS_URL ?? 'ws://localhost:2567';
const NET_DEBUG = import.meta.env.VITE_NET_DEBUG === 'true';

export async function joinRoom(roomName: string, username: string) {
  const client = new Client(COLYSEUS_URL);
  if (NET_DEBUG) console.log(`[Net] Joining "${roomName}" as "${username}" → ${COLYSEUS_URL}`);
  const room = await client.joinOrCreate(roomName, { username });
  if (NET_DEBUG) console.log(`[Net] Joined room ${room.id}, session: ${room.sessionId}`);
  return room;
}
