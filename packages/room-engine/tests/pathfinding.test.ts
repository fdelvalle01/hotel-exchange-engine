import { describe, it, expect } from 'vitest';
import { findPath } from '../src/pathfinding';
import type { FurnitureCatalog, FurnitureCatalogItem, RoomFurniture, RoomModel } from '../src/types';

function makeRoom(floorMap: string, width: number, height: number): RoomModel {
  return { id: 'r1', code: 'test', name: 'Test', width, height, floorMap, spawnX: 0, spawnY: 0, spawnDirection: 2, wallMode: 'normal' };
}

const blockItem: FurnitureCatalogItem = {
  code: 'block', name: 'Block', width: 1, height: 1,
  blocksMovement: true, canSit: false, canWalk: false, canStack: false,
  defaultDirection: 0, spriteKey: 'block', spritePath: '',
  renderOffsetX: 0, renderOffsetY: 0, depthOffset: 0,
};

function blocker(id: string, x: number, y: number): RoomFurniture {
  return { id, catalogCode: 'block', x, y, rotation: 0, ownerUserId: 'u1', state: 0 };
}

const OPEN_MAP = '00000\n00000\n00000\n00000\n00000';
const openRoom = makeRoom(OPEN_MAP, 5, 5);

describe('findPath', () => {
  it('finds a direct horizontal path', () => {
    const path = findPath(openRoom, [], {}, { x: 0, y: 0 }, { x: 4, y: 0 });
    expect(path).not.toBeNull();
    expect(path![0]).toEqual({ x: 0, y: 0 });
    expect(path![path!.length - 1]).toEqual({ x: 4, y: 0 });
  });

  it('returns [from] when from equals to', () => {
    const path = findPath(openRoom, [], {}, { x: 2, y: 2 }, { x: 2, y: 2 });
    expect(path).toEqual([{ x: 2, y: 2 }]);
  });

  it('returns null when destination is blocked by furniture', () => {
    const catalog: FurnitureCatalog = { block: blockItem };
    const path = findPath(openRoom, [blocker('f1', 2, 0)], catalog, { x: 0, y: 0 }, { x: 2, y: 0 });
    expect(path).toBeNull();
  });

  it('path avoids furniture blockers', () => {
    const catalog: FurnitureCatalog = { block: blockItem };
    // block entire column x=2 rows 0-3, destination at (4,0)
    const blockers = [
      blocker('f1', 2, 0),
      blocker('f2', 2, 1),
      blocker('f3', 2, 2),
      blocker('f4', 2, 3),
    ];
    const path = findPath(openRoom, blockers, catalog, { x: 0, y: 0 }, { x: 4, y: 0 });
    expect(path).not.toBeNull();
    // path should not include any blocked tile
    const blockedKeys = new Set(['2,0', '2,1', '2,2', '2,3']);
    for (const p of path!) {
      expect(blockedKeys.has(`${p.x},${p.y}`)).toBe(false);
    }
    expect(path![path!.length - 1]).toEqual({ x: 4, y: 0 });
  });

  it('returns null when no path exists (fully blocked row)', () => {
    const blockedMap = '00000\nbbbbb\n00000';
    const blockedRoom = makeRoom(blockedMap, 5, 3);
    const path = findPath(blockedRoom, [], {}, { x: 0, y: 0 }, { x: 0, y: 2 });
    expect(path).toBeNull();
  });

  it('returns null when destination is on non-existent tile', () => {
    const mapX = 'x0000\n00000\n00000';
    const room = makeRoom(mapX, 5, 3);
    const path = findPath(room, [], {}, { x: 1, y: 0 }, { x: 0, y: 0 });
    expect(path).toBeNull();
  });

  it('returns null when destination is on b tile', () => {
    const mapB = '0b000\n00000\n00000';
    const room = makeRoom(mapB, 5, 3);
    const path = findPath(room, [], {}, { x: 0, y: 0 }, { x: 1, y: 0 });
    expect(path).toBeNull();
  });

  it('path includes all intermediate steps (no jumps)', () => {
    const path = findPath(openRoom, [], {}, { x: 0, y: 0 }, { x: 0, y: 3 });
    expect(path).not.toBeNull();
    for (let i = 1; i < path!.length; i++) {
      const dx = Math.abs(path![i].x - path![i - 1].x);
      const dy = Math.abs(path![i].y - path![i - 1].y);
      expect(dx + dy).toBe(1);
    }
  });
});
