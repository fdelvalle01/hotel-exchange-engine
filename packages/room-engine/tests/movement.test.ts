import { describe, it, expect } from 'vitest';
import { validateMovement } from '../src/movement';
import type { FurnitureCatalog, FurnitureCatalogItem, RoomFurniture, RoomModel } from '../src/types';

function makeRoom(floorMap: string, width: number, height: number): RoomModel {
  return { id: 'r1', code: 'test', name: 'Test', width, height, floorMap, spawnX: 0, spawnY: 0, spawnDirection: 2, wallMode: 'normal' };
}

const blockingItem: FurnitureCatalogItem = {
  code: 'wall', name: 'Wall', width: 1, height: 1,
  blocksMovement: true, canSit: false, canWalk: false, canStack: false,
  defaultDirection: 0, spriteKey: 'wall', spritePath: '',
  renderOffsetX: 0, renderOffsetY: 0, depthOffset: 0,
};

const walkableItem: FurnitureCatalogItem = {
  ...blockingItem, code: 'rug', name: 'Rug',
  blocksMovement: false, canWalk: true,
};

describe('validateMovement', () => {
  const MAP = '00000\n00000\n00b00\n00000\n00000';
  const room = makeRoom(MAP, 5, 5);

  it('accepts valid movement to walkable tile', () => {
    const result = validateMovement(room, [], {}, { x: 0, y: 0 }, { x: 1, y: 0 });
    expect(result.valid).toBe(true);
  });

  it('rejects movement to non-existent tile', () => {
    const mapX = 'x0000\n00000\n00000\n00000\n00000';
    const result = validateMovement(makeRoom(mapX, 5, 5), [], {}, { x: 1, y: 0 }, { x: 0, y: 0 });
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/does not exist/i);
  });

  it('rejects movement to b tile (structurally blocked)', () => {
    const result = validateMovement(room, [], {}, { x: 0, y: 0 }, { x: 2, y: 2 });
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/not walkable/i);
  });

  it('rejects movement blocked by furniture', () => {
    const catalog: FurnitureCatalog = { wall: blockingItem };
    const furn: RoomFurniture = { id: 'f1', catalogCode: 'wall', x: 1, y: 0, rotation: 0, ownerUserId: 'u1', state: 0 };
    const result = validateMovement(room, [furn], catalog, { x: 0, y: 0 }, { x: 1, y: 0 });
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/blocked by furniture/i);
  });

  it('accepts movement to tile with non-blocking furniture', () => {
    const catalog: FurnitureCatalog = { rug: walkableItem };
    const furn: RoomFurniture = { id: 'f1', catalogCode: 'rug', x: 1, y: 0, rotation: 0, ownerUserId: 'u1', state: 0 };
    const result = validateMovement(room, [furn], catalog, { x: 0, y: 0 }, { x: 1, y: 0 });
    expect(result.valid).toBe(true);
  });

  it('rejects movement out of bounds', () => {
    const result = validateMovement(room, [], {}, { x: 0, y: 0 }, { x: -1, y: 0 });
    expect(result.valid).toBe(false);
  });

  it('accepts movement to different heights (elevator-style)', () => {
    const heightMap = '01234\n00000\n00000\n00000\n00000';
    const heightRoom = makeRoom(heightMap, 5, 5);
    const result = validateMovement(heightRoom, [], {}, { x: 0, y: 0 }, { x: 4, y: 0 });
    expect(result.valid).toBe(true);
  });
});
