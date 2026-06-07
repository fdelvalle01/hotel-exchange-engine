import { useEffect, useRef } from 'react';
import { EXCHANGE_LOBBY_01 } from '@hotel-exchange/shared';
import { RoomRenderer } from './RoomRenderer';
import type { ClientFurniture, ClientInventoryItem, ClientUser } from '../types/room.types';

const ROOM_DEBUG = import.meta.env.VITE_ROOM_DEBUG === 'true';

interface Props {
  users: Map<string, ClientUser>;
  furniture: ClientFurniture[];
  mySessionId: string;
  onTileClick: (x: number, y: number) => void;
  placementItem: ClientInventoryItem | null;
  onPlacementConfirm: (catalogCode: string, x: number, y: number, rotation: number) => void;
  onPlacementCancel: () => void;
  onFurnitureClick?: (furnitureId: string, ownerUserId: string, clientX: number, clientY: number) => void;
  moveFurniture?: { id: string; catalogCode: string; rotation: number } | null;
  onMoveConfirm?: (furnitureId: string, x: number, y: number, rotation: number) => void;
  onMoveCancel?: () => void;
  selectedFurnitureId?: string | null;
}

export function PixiRoomCanvas({
  users,
  furniture,
  mySessionId,
  onTileClick,
  placementItem,
  onPlacementConfirm,
  onPlacementCancel,
  onFurnitureClick,
  moveFurniture,
  onMoveConfirm,
  onMoveCancel,
  selectedFurnitureId,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<RoomRenderer | null>(null);

  // Stable refs so callbacks never recreate the app
  const onTileClickRef = useRef(onTileClick);
  useEffect(() => { onTileClickRef.current = onTileClick; });

  const onFurnitureClickRef = useRef(onFurnitureClick);
  useEffect(() => { onFurnitureClickRef.current = onFurnitureClick; });

  const onPlacementConfirmRef = useRef(onPlacementConfirm);
  useEffect(() => { onPlacementConfirmRef.current = onPlacementConfirm; });

  const onPlacementCancelRef = useRef(onPlacementCancel);
  useEffect(() => { onPlacementCancelRef.current = onPlacementCancel; });

  const onMoveConfirmRef = useRef(onMoveConfirm);
  useEffect(() => { onMoveConfirmRef.current = onMoveConfirm; });

  const onMoveCancelRef = useRef(onMoveCancel);
  useEffect(() => { onMoveCancelRef.current = onMoveCancel; });

  // Mount PixiJS app + ResizeObserver — runs once (mount/unmount only)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (ROOM_DEBUG) console.log('[RoomDebug] PixiRoomCanvas mounting');

    const renderer = new RoomRenderer(
      container,
      (x, y) => onTileClickRef.current(x, y),
    );
    renderer.setFurnitureClickCallback((id, ownerUserId, cx, cy) => {
      onFurnitureClickRef.current?.(id, ownerUserId, cx, cy);
    });
    renderer.renderFloor(EXCHANGE_LOBBY_01);
    rendererRef.current = renderer;

    const obs = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        rendererRef.current?.resize(Math.floor(width), Math.floor(height));
      }
    });
    obs.observe(container);

    return () => {
      if (ROOM_DEBUG) console.log('[RoomDebug] PixiRoomCanvas unmounting');
      obs.disconnect();
      renderer.destroy();
      rendererRef.current = null;
    };
  }, []); // intentionally empty — mount/unmount only

  // Sync avatar state whenever users map or sessionId changes
  useEffect(() => {
    if (ROOM_DEBUG) {
      console.log(
        `[RoomDebug] users update: ${users.size} user(s),` +
        ` renderer=${rendererRef.current ? 'ok' : 'null'}`,
      );
    }
    rendererRef.current?.updateUsers(users, mySessionId);
  }, [users, mySessionId]);

  useEffect(() => {
    if (ROOM_DEBUG) {
      console.log(
        `[RoomDebug] furniture update: ${furniture.length} item(s),` +
        ` renderer=${rendererRef.current ? 'ok' : 'null'}`,
      );
    }
    rendererRef.current?.updateFurniture(furniture);
  }, [furniture]);

  // Placement mode — enter/exit without recreating Pixi or losing state
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;

    if (placementItem) {
      if (ROOM_DEBUG) {
        console.log(`[RoomDebug] entering placement mode: ${placementItem.catalogCode}`);
      }
      renderer.enterPlacementMode(
        placementItem,
        (code, x, y, rot) => onPlacementConfirmRef.current(code, x, y, rot),
        () => onPlacementCancelRef.current(),
      );
    } else {
      renderer.exitPlacementMode();
    }
  }, [placementItem]);

  // Selection highlight — syncs context menu selection to renderer
  useEffect(() => {
    rendererRef.current?.setSelectedFurniture(selectedFurnitureId ?? null);
  }, [selectedFurnitureId]);

  // Move mode — enter/exit without recreating Pixi or losing state
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;

    if (moveFurniture) {
      if (ROOM_DEBUG) {
        console.log(`[RoomDebug] entering move mode: ${moveFurniture.catalogCode}`);
      }
      renderer.enterMoveMode(
        moveFurniture.id,
        moveFurniture.catalogCode,
        moveFurniture.rotation,
        (fId, x, y, rot) => onMoveConfirmRef.current?.(fId, x, y, rot),
        () => onMoveCancelRef.current?.(),
      );
    } else {
      renderer.exitMoveMode();
    }
  }, [moveFurniture]);

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%' }}
    />
  );
}
