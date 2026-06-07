import { describe, it, expect } from 'vitest';
import {
  getFurnitureFootprint,
  getRotatedFootprintDimensions,
  validateFurniturePlacement,
} from '../src/furniture';
import type {
  FurnitureCatalog,
  FurnitureCatalogItem,
  RoomFurniture,
  RoomModel,
} from '../src/types';

function makeRoom(floorMap: string, width: number, height: number): RoomModel {
  return { id: 'r1', code: 'test', name: 'Test', width, height, floorMap, spawnX: 0, spawnY: 0, spawnDirection: 2, wallMode: 'normal' };
}

function makeItem(overrides?: Partial<FurnitureCatalogItem>): FurnitureCatalogItem {
  return {
    code: 'sofa', name: 'Sofa', width: 2, height: 2,
    blocksMovement: true, canSit: false, canWalk: false, canStack: false,
    defaultDirection: 0, spriteKey: 'sofa', spritePath: '',
    renderOffsetX: 0, renderOffsetY: 0, depthOffset: 0,
    ...overrides,
  };
}

function makeFurn(catalogCode: string, x: number, y: number, rotation = 0, id = 'f1'): RoomFurniture {
  return { id, catalogCode, x, y, rotation, ownerUserId: 'u1', state: 0 };
}

describe('getRotatedFootprintDimensions', () => {
  it('returns original dimensions for rotation 0', () => {
    expect(getRotatedFootprintDimensions(makeItem({ width: 3, height: 1 }), 0)).toEqual({ width: 3, height: 1 });
  });

  it('swaps dimensions for rotation 2', () => {
    expect(getRotatedFootprintDimensions(makeItem({ width: 3, height: 1 }), 2)).toEqual({ width: 1, height: 3 });
  });

  it('returns original for rotation 4', () => {
    expect(getRotatedFootprintDimensions(makeItem({ width: 3, height: 1 }), 4)).toEqual({ width: 3, height: 1 });
  });

  it('swaps dimensions for rotation 6', () => {
    expect(getRotatedFootprintDimensions(makeItem({ width: 3, height: 1 }), 6)).toEqual({ width: 1, height: 3 });
  });

  it('handles rotation values > 8 by normalizing', () => {
    expect(getRotatedFootprintDimensions(makeItem({ width: 3, height: 1 }), 10)).toEqual({ width: 1, height: 3 });
  });
});

describe('getFurnitureFootprint', () => {
  it('2x2 furniture blocks 4 tiles', () => {
    const fp = getFurnitureFootprint(makeFurn('sofa', 1, 1), makeItem({ width: 2, height: 2 }));
    expect(fp).toHaveLength(4);
    expect(fp).toContainEqual({ x: 1, y: 1 });
    expect(fp).toContainEqual({ x: 2, y: 1 });
    expect(fp).toContainEqual({ x: 1, y: 2 });
    expect(fp).toContainEqual({ x: 2, y: 2 });
  });

  it('1x1 furniture occupies only its tile', () => {
    const fp = getFurnitureFootprint(makeFurn('chair', 3, 4), makeItem({ width: 1, height: 1 }));
    expect(fp).toEqual([{ x: 3, y: 4 }]);
  });

  it('rotated 3x1 becomes 1x3 footprint', () => {
    const fp = getFurnitureFootprint(makeFurn('sofa', 0, 0, 2), makeItem({ width: 3, height: 1 }));
    expect(fp).toHaveLength(3);
    expect(fp).toContainEqual({ x: 0, y: 0 });
    expect(fp).toContainEqual({ x: 0, y: 1 });
    expect(fp).toContainEqual({ x: 0, y: 2 });
  });

  it('rotated 2x3 becomes 3x2 footprint', () => {
    const fp = getFurnitureFootprint(makeFurn('sofa', 0, 0, 2), makeItem({ width: 2, height: 3 }));
    expect(fp).toHaveLength(6);
    // width=3, height=2 after rotation
    expect(fp).toContainEqual({ x: 2, y: 0 });
    expect(fp).toContainEqual({ x: 2, y: 1 });
  });
});

describe('validateFurniturePlacement', () => {
  const MAP = '00000\n00000\n00000\n00000\n00000';
  const room = makeRoom(MAP, 5, 5);

  it('accepts valid placement on open map', () => {
    const catalog: FurnitureCatalog = { sofa: makeItem() };
    expect(validateFurniturePlacement(room, [], catalog, makeFurn('sofa', 0, 0)).valid).toBe(true);
  });

  it('rejects unknown furniture code', () => {
    const result = validateFurniturePlacement(room, [], {}, makeFurn('sofa', 0, 0));
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/unknown/i);
  });

  it('rejects placement on non-existent tile', () => {
    const mapX = 'x0000\n00000\n00000\n00000\n00000';
    const catalog: FurnitureCatalog = { chair: makeItem({ width: 1, height: 1 }) };
    const result = validateFurniturePlacement(makeRoom(mapX, 5, 5), [], catalog, makeFurn('chair', 0, 0));
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/does not exist/i);
  });

  it('rejects overlapping placement when canStack is false', () => {
    const catalog: FurnitureCatalog = { sofa: makeItem({ width: 2, height: 2, canStack: false }) };
    const existing = makeFurn('sofa', 0, 0, 0, 'f1');
    const incoming = makeFurn('sofa', 1, 1, 0, 'f2');
    const result = validateFurniturePlacement(room, [existing], catalog, incoming);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/already occupied/i);
  });

  it('accepts non-overlapping placement', () => {
    const catalog: FurnitureCatalog = { sofa: makeItem({ width: 2, height: 2 }) };
    const existing = makeFurn('sofa', 0, 0, 0, 'f1');
    const incoming = makeFurn('sofa', 2, 2, 0, 'f2');
    expect(validateFurniturePlacement(room, [existing], catalog, incoming).valid).toBe(true);
  });

  it('allows placement when canStack is true even on occupied tile', () => {
    const catalog: FurnitureCatalog = { rug: makeItem({ width: 2, height: 2, canStack: true }) };
    const existing = makeFurn('rug', 0, 0, 0, 'f1');
    const incoming = makeFurn('rug', 1, 1, 0, 'f2');
    expect(validateFurniturePlacement(room, [existing], catalog, incoming).valid).toBe(true);
  });
});
