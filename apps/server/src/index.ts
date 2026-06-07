import { WebSocketTransport } from '@colyseus/ws-transport';
import cors from 'cors';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'colyseus';
import { HotelRoom } from './rooms/HotelRoom';

const port = parseInt(process.env.PORT ?? '2567', 10);

const app = express();
app.use(cors({ origin: ['http://localhost:5173', 'http://localhost:3000'] }));
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', server: 'hotel-exchange-engine', timestamp: Date.now() });
});

const httpServer = createServer(app);

const gameServer = new Server({
  transport: new WebSocketTransport({ server: httpServer }),
});

gameServer.define('hotel_room', HotelRoom);

httpServer.listen(port, () => {
  console.log(`[HotelExchange] Server running at http://localhost:${port}`);
  console.log(`[HotelExchange] Health check: http://localhost:${port}/health`);
  console.log(`[HotelExchange] WebSocket: ws://localhost:${port}`);
});
