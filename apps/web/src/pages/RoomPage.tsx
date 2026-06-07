import { useEffect, useRef, useState } from 'react';
import { FURNITURE_CATALOG } from '@hotel-exchange/assets-metadata';
import { CMD } from '@hotel-exchange/shared';
import type {
  ClientChatMessage,
  ClientFurniture,
  ClientInventoryItem,
  ClientUser,
  ConnectionStatus,
} from '../types/room.types';
import { joinRoom } from '../services/colyseusClient';
import { PixiRoomCanvas } from '../game/PixiRoomCanvas';
import { InventoryPanel } from '../components/inventory/InventoryPanel';

const NET_DEBUG = import.meta.env.VITE_NET_DEBUG === 'true';
const ROOM_DEBUG = import.meta.env.VITE_ROOM_DEBUG === 'true';
const SYNC_DEBUG = NET_DEBUG || ROOM_DEBUG;

interface Props {
  username: string;
  onLeave: () => void;
}

export function RoomPage({ username, onLeave }: Props) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [users, setUsers] = useState<Map<string, ClientUser>>(new Map());
  const [furniture, setFurniture] = useState<ClientFurniture[]>([]);
  const [inventory, setInventory] = useState<ClientInventoryItem[]>([]);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [messages, setMessages] = useState<ClientChatMessage[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverErrorCode, setServerErrorCode] = useState<string | null>(null);
  const [mySessionId, setMySessionId] = useState('');
  const [selectedPlacementItem, setSelectedPlacementItem] = useState<ClientInventoryItem | null>(null);
  const [furnitureMenu, setFurnitureMenu] = useState<{
    furnitureId: string;
    x: number;
    y: number;
  } | null>(null);
  const [selectedMoveFurniture, setSelectedMoveFurniture] = useState<{
    id: string;
    catalogCode: string;
    rotation: number;
    name: string;
  } | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const roomRef = useRef<any>(null);

  useEffect(() => {
    let mounted = true;

    joinRoom('hotel_room', username)
      .then((room: any) => {
        if (!mounted) { room.leave(); return; }

        roomRef.current = room;
        setMySessionId(room.sessionId as string);
        setStatus('connected');

        if (SYNC_DEBUG) console.log('[Net] joined room', room.id, '| session:', room.sessionId);

        // ─── User snapshot helper ───────────────────────────────────
        function snap(user: any): ClientUser {
          return {
            userId: String(user.userId),
            username: String(user.username),
            x: Number(user.x),
            y: Number(user.y),
            direction: Number(user.direction),
          };
        }

        // ─── Rebuild all users from current Colyseus state ──────────
        function syncAllUsers(stateUsers: any) {
          if (!mounted) return;
          const next = new Map<string, ClientUser>();
          try {
            stateUsers.forEach((user: any, sid: string) => {
              next.set(sid, snap(user));
              if (SYNC_DEBUG) {
                console.log(`[Net]   user ${sid} → ${user.username} @ (${user.x},${user.y})`);
              }
            });
          } catch (e) {
            if (SYNC_DEBUG) console.warn('[Net] users.forEach threw:', e);
          }
          if (SYNC_DEBUG) console.log(`[Net] syncAllUsers -> ${next.size} users`);
          setUsers(next);
        }

        function snapFurniture(item: any, fallbackId: string): ClientFurniture {
          return {
            id: String(item.id || fallbackId),
            catalogCode: String(item.catalogCode),
            x: Number(item.x),
            y: Number(item.y),
            rotation: Number(item.rotation),
            ownerUserId: String(item.ownerUserId),
            state: Number(item.state),
          };
        }

        function syncAllFurniture(stateFurniture: any) {
          if (!mounted) return;
          const next = new Map<string, ClientFurniture>();
          try {
            stateFurniture.forEach((item: any, id: string) => {
              next.set(String(id), snapFurniture(item, id));
              if (SYNC_DEBUG) {
                console.log(`[Net]   furniture ${id} -> ${item.catalogCode} @ (${item.x},${item.y})`);
              }
            });
          } catch (e) {
            if (SYNC_DEBUG) console.warn('[Net] furniture.forEach threw:', e);
          }
          if (SYNC_DEBUG) console.log(`[Net] syncAllFurniture -> ${next.size} item(s)`);
          setFurniture([...next.values()]);
        }

        function readInventoryItems(stateInventory: any): ClientInventoryItem[] {
          const items: ClientInventoryItem[] = [];
          if (!stateInventory?.items) return items;

          try {
            stateInventory.items.forEach((item: any, fallbackCatalogCode: string) => {
              const catalogCode = String(item.catalogCode || fallbackCatalogCode);
              const catalogItem = FURNITURE_CATALOG[catalogCode];
              if (!catalogItem) return;

              items.push({
                catalogCode,
                name: catalogItem.name,
                quantity: Number(item.quantity),
                width: catalogItem.width,
                height: catalogItem.height,
                spritePath: catalogItem.spritePath,
                canSit: catalogItem.canSit,
                canWalk: catalogItem.canWalk,
                canStack: catalogItem.canStack,
                blocksMovement: catalogItem.blocksMovement,
              });
            });
          } catch (e) {
            if (SYNC_DEBUG) console.warn('[Net] inventory.items.forEach threw:', e);
          }

          return items;
        }

        function syncLocalInventory(stateInventories: any, sessionId: string) {
          if (!mounted || !sessionId) return;

          try {
            const stateInventory = stateInventories?.get?.(sessionId);
            const next = stateInventory ? readInventoryItems(stateInventory) : [];
            if (SYNC_DEBUG) {
              console.log(`[Net] syncLocalInventory -> ${next.length} item(s)`);
            }
            setInventory(next);
          } catch (e) {
            if (SYNC_DEBUG) console.warn('[Net] inventories.get threw:', e);
          }
        }

        function attachInventoryListeners(stateInventory: any, sid: string) {
          if (!stateInventory?.items || sid !== room.sessionId) return;

          const refresh = () => {
            if (!mounted) return;
            setInventory(readInventoryItems(stateInventory));
          };

          stateInventory.items.forEach((item: any) => {
            item.onChange = refresh;
          });

          stateInventory.items.onAdd = (item: any, catalogCode: string) => {
            if (SYNC_DEBUG) console.log('[Net] inventory.items.onAdd:', catalogCode);
            refresh();
            item.onChange = refresh;
          };

          stateInventory.items.onRemove = (_item: any, catalogCode: string) => {
            if (SYNC_DEBUG) console.log('[Net] inventory.items.onRemove:', catalogCode);
            refresh();
          };
        }

        // Primary: fires after every state patch
        room.onStateChange((state: any) => {
          if (SYNC_DEBUG) console.log('[Net] onStateChange fired');
          syncAllUsers(state.users);
          syncAllFurniture(state.furniture);
          syncLocalInventory(state.inventories, room.sessionId);
        });

        // Fallback: initial state may already be in room.state
        if (SYNC_DEBUG) console.log('[Net] immediate syncAllUsers from room.state');
        syncAllUsers(room.state.users);
        syncAllFurniture(room.state.furniture);
        syncLocalInventory(room.state.inventories, room.sessionId);

        room.state.users.onAdd = (user: any, sid: string) => {
          if (SYNC_DEBUG) console.log('[Net] users.onAdd:', sid, user.username);
          setUsers(prev => new Map(prev).set(sid, snap(user)));
          user.onChange = () => {
            if (!mounted) return;
            if (SYNC_DEBUG) console.log('[Net] user.onChange:', sid);
            setUsers(prev => new Map(prev).set(sid, snap(user)));
          };
        };

        room.state.users.onRemove = (_user: any, sid: string) => {
          if (SYNC_DEBUG) console.log('[Net] users.onRemove:', sid);
          setUsers(prev => { const m = new Map(prev); m.delete(sid); return m; });
        };

        room.state.furniture.onAdd = (item: any, id: string) => {
          if (SYNC_DEBUG) console.log('[Net] furniture.onAdd:', id, item.catalogCode);
          setFurniture(prev => upsertFurniture(prev, snapFurniture(item, id)));
          item.onChange = () => {
            if (!mounted) return;
            if (SYNC_DEBUG) console.log('[Net] furniture.onChange:', id);
            setFurniture(prev => upsertFurniture(prev, snapFurniture(item, id)));
          };
        };

        room.state.furniture.onRemove = (_item: any, id: string) => {
          if (SYNC_DEBUG) console.log('[Net] furniture.onRemove:', id);
          setFurniture(prev => prev.filter(item => item.id !== id));
        };

        if (room.state.inventories) {
          room.state.inventories.forEach((stateInventory: any, sid: string) => {
            attachInventoryListeners(stateInventory, sid);
          });

          room.state.inventories.onAdd = (stateInventory: any, sid: string) => {
            if (SYNC_DEBUG) console.log('[Net] inventories.onAdd:', sid);
            attachInventoryListeners(stateInventory, sid);
            if (sid === room.sessionId) {
              setInventory(readInventoryItems(stateInventory));
            }
          };

          room.state.inventories.onRemove = (_stateInventory: any, sid: string) => {
            if (SYNC_DEBUG) console.log('[Net] inventories.onRemove:', sid);
            if (sid === room.sessionId) {
              setInventory([]);
            }
          };
        }

        // ─── Chat messages ──────────────────────────────────────────
        function toClientMsg(msg: any): ClientChatMessage {
          return {
            id: String(msg.id),
            userId: String(msg.userId),
            username: String(msg.username),
            message: String(msg.message),
            timestamp: Number(msg.timestamp),
          };
        }

        for (let i = 0; i < room.state.chatMessages.length; i++) {
          setMessages(prev => [...prev, toClientMsg(room.state.chatMessages[i])]);
        }

        room.state.chatMessages.onAdd = (msg: any) => {
          if (!mounted) return;
          if (SYNC_DEBUG) console.log('[Net] chatMessages.onAdd:', msg.username);
          setMessages(prev => [...prev, toClientMsg(msg)]);
        };

        // ─── Server errors & disconnect ─────────────────────────────
        room.onMessage('ERROR_MESSAGE', (payload: any) => {
          if (!mounted) return;
          if (ROOM_DEBUG) console.log(`[Net] ERROR_MESSAGE code=${payload.code} message=${payload.message}`);
          setServerError(String(payload.message));
          setServerErrorCode(String(payload.code || ''));
          setTimeout(() => { setServerError(null); setServerErrorCode(null); }, 3500);
        });

        room.onLeave(() => {
          if (mounted) setStatus('disconnected');
        });
      })
      .catch((err: unknown) => {
        if (SYNC_DEBUG) console.error('[Net] joinRoom failed:', err);
        if (mounted) setStatus('error');
      });

    return () => {
      mounted = false;
      if (roomRef.current) {
        roomRef.current.leave();
        roomRef.current = null;
      }
    };
  }, [username]);

  // ESC key cancels placement mode
  useEffect(() => {
    if (!selectedPlacementItem) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (ROOM_DEBUG) console.log('[placement-preview] cancel (ESC)');
        setSelectedPlacementItem(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPlacementItem]);

  // ESC key closes furniture context menu
  useEffect(() => {
    if (!furnitureMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFurnitureMenu(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [furnitureMenu]);

  // Auto-close context menu if the target furniture no longer exists
  useEffect(() => {
    if (!furnitureMenu) return;
    const stillExists = furniture.some((f) => f.id === furnitureMenu.furnitureId);
    if (!stillExists) setFurnitureMenu(null);
  }, [furniture, furnitureMenu]);

  // ESC key cancels move mode
  useEffect(() => {
    if (!selectedMoveFurniture) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedMoveFurniture(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedMoveFurniture]);

  function handleTileClick(x: number, y: number) {
    roomRef.current?.send('MOVE_TO', { x, y });
    setFurnitureMenu(null);
  }

  function handleLeave() {
    roomRef.current?.leave();
    roomRef.current = null;
    onLeave();
  }

  function handlePlace(item: ClientInventoryItem) {
    setSelectedPlacementItem(item);
    setSelectedMoveFurniture(null);
    setInventoryOpen(false);
    setFurnitureMenu(null);
  }

  function handleFurnitureClick(furnitureId: string, _ownerUserId: string, clientX: number, clientY: number) {
    setFurnitureMenu({ furnitureId, x: clientX, y: clientY });
  }

  function handleRotate() {
    if (!furnitureMenu) return;
    const f = furniture.find((item) => item.id === furnitureMenu.furnitureId);
    if (!f) return;
    const nextRotation = (f.rotation + 2) % 8; // 0→2→4→6→0
    const payload = { furnitureId: furnitureMenu.furnitureId, rotation: nextRotation };
    if (ROOM_DEBUG) console.log('[RoomPage] ROTATE_FURNITURE', payload);
    roomRef.current?.send(CMD.ROTATE_FURNITURE, payload);
    setFurnitureMenu(null);
  }

  function handlePickup() {
    if (!furnitureMenu) return;
    const payload = { furnitureId: furnitureMenu.furnitureId };
    if (ROOM_DEBUG) console.log('[RoomPage] PICKUP_FURNITURE', payload);
    roomRef.current?.send(CMD.PICKUP_FURNITURE, payload);
    setFurnitureMenu(null);
  }

  function handleMove() {
    if (!furnitureMenu) return;
    const f = furniture.find((item) => item.id === furnitureMenu.furnitureId);
    if (!f) return;
    const catalogItem = FURNITURE_CATALOG[f.catalogCode];
    if (!catalogItem) return;
    setSelectedMoveFurniture({ id: f.id, catalogCode: f.catalogCode, rotation: f.rotation, name: catalogItem.name });
    setFurnitureMenu(null);
    setSelectedPlacementItem(null);
  }

  function handleMoveConfirm(furnitureId: string, x: number, y: number, rotation: number) {
    const payload = { furnitureId, x, y, rotation };
    if (ROOM_DEBUG) console.log('[RoomPage] MOVE_FURNITURE', payload);
    roomRef.current?.send(CMD.MOVE_FURNITURE, payload);
    setSelectedMoveFurniture(null);
  }

  function handleMoveCancel() {
    setSelectedMoveFurniture(null);
  }

  function handlePlacementConfirm(catalogCode: string, x: number, y: number, rotation: number) {
    const payload = { catalogCode, x, y, rotation };
    if (ROOM_DEBUG) console.log('[RoomPage] PLACE_FURNITURE', payload);
    roomRef.current?.send(CMD.PLACE_FURNITURE, payload);
    setSelectedPlacementItem(null);
  }

  function handlePlacementCancel() {
    if (ROOM_DEBUG) console.log('[placement-preview] cancel (UI)');
    setSelectedPlacementItem(null);
  }

  return (
    <div className="room-shell">
      <header className="hx-topbar">
        <div className="hx-topbar-left">
          <span className="hx-topbar-icon" aria-hidden="true">▣</span>
          <span className="hx-topbar-brand">Hotel Exchange</span>
          <span className="hx-topbar-divider" aria-hidden="true">|</span>
          <span className="hx-topbar-room">Main Lobby</span>
        </div>

        <div className="hx-topbar-right">
          <span className={`hx-status-badge hx-status-${status}`}>{status}</span>
          <button className="pixel-button-danger" type="button" onClick={handleLeave}>
            Leave Room
          </button>
        </div>
      </header>

      <div className="hx-body">
        <nav className="hx-sidebar" aria-label="Room tools">
          <button className="hx-sidebar-btn" type="button" onClick={handleLeave}>
            <span className="hx-sidebar-icon" aria-hidden="true">◇</span>
            <span className="hx-sidebar-label">Navigator</span>
          </button>
          <button
            className={`hx-sidebar-btn${inventoryOpen ? ' active' : ''}`}
            type="button"
            onClick={() => setInventoryOpen(open => !open)}
          >
            <span className="hx-sidebar-icon" aria-hidden="true">▤</span>
            <span className="hx-sidebar-label">Inventory</span>
          </button>
          <button className="hx-sidebar-btn hx-sidebar-btn-dim" type="button" disabled>
            <span className="hx-sidebar-icon" aria-hidden="true">▱</span>
            <span className="hx-sidebar-label">Shop</span>
          </button>
          <button className="hx-sidebar-btn hx-sidebar-btn-dim" type="button" disabled>
            <span className="hx-sidebar-icon" aria-hidden="true">◉</span>
            <span className="hx-sidebar-label">Me</span>
          </button>
          <button className="hx-sidebar-btn hx-sidebar-btn-dim" type="button" disabled>
            <span className="hx-sidebar-icon" aria-hidden="true">☷</span>
            <span className="hx-sidebar-label">Friends</span>
          </button>
        </nav>

        <main className="hx-game-area">
          <div className="hx-game-banners">
            {serverError && (
              <div className="room-error-banner">
                <span className="room-error-message">
                  {serverError}
                  {ROOM_DEBUG && serverErrorCode && <span className="room-error-code"> [{serverErrorCode}]</span>}
                </span>
                <button
                  className="room-error-close"
                  type="button"
                  onClick={() => { setServerError(null); setServerErrorCode(null); }}
                  aria-label="Dismiss error"
                >
                  x
                </button>
              </div>
            )}

            {selectedPlacementItem && (
              <div className="placement-banner">
                <span>
                  Placing: <strong>{selectedPlacementItem.name}</strong> - click a valid tile to confirm,
                  ESC or right-click to cancel
                </span>
                <button
                  className="placement-cancel"
                  type="button"
                  onClick={handlePlacementCancel}
                >
                  Cancel
                </button>
              </div>
            )}

            {selectedMoveFurniture && (
              <div className="placement-banner">
                <span>
                  Moving: <strong>{selectedMoveFurniture.name}</strong> - click a valid tile to confirm,
                  ESC or right-click to cancel
                </span>
                <button
                  className="placement-cancel"
                  type="button"
                  onClick={handleMoveCancel}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          <div className="canvas-wrapper">
            {status === 'connected' && (
              <PixiRoomCanvas
                users={users}
                furniture={furniture}
                mySessionId={mySessionId}
                onTileClick={handleTileClick}
                placementItem={selectedPlacementItem}
                onPlacementConfirm={handlePlacementConfirm}
                onPlacementCancel={handlePlacementCancel}
                onFurnitureClick={handleFurnitureClick}
                moveFurniture={selectedMoveFurniture}
                onMoveConfirm={handleMoveConfirm}
                onMoveCancel={handleMoveCancel}
                selectedFurnitureId={furnitureMenu?.furnitureId ?? null}
              />
            )}
            {status === 'connecting' && (
              <p className="room-status-message">Connecting...</p>
            )}
            {status === 'error' && (
              <p className="room-status-message">Connection failed. Is the server running?</p>
            )}
            {status === 'disconnected' && (
              <p className="room-status-message">Disconnected.</p>
            )}
          </div>

          <section className="hx-chat-window pixel-window" aria-label="Chat and online users">
            <div className="hx-chat-win-header">Online ({users.size}) / Chat</div>
            <UsersPanel users={users} mySessionId={mySessionId} />
            <ChatPanel
              messages={messages}
              onSend={msg => roomRef.current?.send('SEND_CHAT', { message: msg })}
            />
          </section>
        </main>
      </div>

      <InventoryPanel
        items={inventory}
        open={inventoryOpen}
        onClose={() => setInventoryOpen(false)}
        onPlace={handlePlace}
      />

      {furnitureMenu && (
        <>
          <div
            className="context-menu-backdrop"
            onPointerDown={() => setFurnitureMenu(null)}
            onContextMenu={(e) => { e.preventDefault(); setFurnitureMenu(null); }}
          />
          <div
            className="furniture-context-menu"
            style={{ left: furnitureMenu.x, top: furnitureMenu.y }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button className="context-menu-item" type="button" onClick={handleMove}>
              Move
            </button>
            <button className="context-menu-item" type="button" onClick={handleRotate}>
              Rotate
            </button>
            <button className="context-menu-item" type="button" onClick={handlePickup}>
              Pick up
            </button>
            <button
              className="context-menu-cancel"
              type="button"
              onClick={() => setFurnitureMenu(null)}
            >
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function upsertFurniture(items: ClientFurniture[], nextItem: ClientFurniture): ClientFurniture[] {
  const next = new Map(items.map((item) => [item.id, item]));
  next.set(nextItem.id, nextItem);
  return [...next.values()];
}

// ── Users panel ────────────────────────────────────────────

function UsersPanel({ users, mySessionId }: { users: Map<string, ClientUser>; mySessionId: string }) {
  return (
    <div className="users-panel">
      <h3>Online ({users.size})</h3>
      {[...users.entries()].map(([sessionId, u]) => (
        <div key={sessionId} className={`user-item${sessionId === mySessionId ? ' is-me' : ''}`}>
          {u.username}{sessionId === mySessionId ? ' (you)' : ''}
        </div>
      ))}
    </div>
  );
}

// ── Chat panel ─────────────────────────────────────────────

function ChatPanel({ messages, onSend }: { messages: ClientChatMessage[]; onSend: (msg: string) => void }) {
  const [input, setInput] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  function handleSend() {
    const trimmed = input.trim();
    if (!trimmed || trimmed.length > 140) return;
    onSend(trimmed);
    setInput('');
  }

  return (
    <div className="chat-panel">
      <div className="chat-messages" ref={listRef}>
        {messages.map(msg => (
          <div key={msg.id} className="chat-message">
            <span className="chat-username">{msg.username}:</span> {msg.message}
          </div>
        ))}
      </div>
      <div className="chat-input-row">
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') handleSend(); }}
          placeholder="Message…"
          maxLength={140}
        />
        <button onClick={handleSend}>Send</button>
      </div>
    </div>
  );
}
