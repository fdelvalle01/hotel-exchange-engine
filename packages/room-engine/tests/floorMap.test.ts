import { describe, it, expect } from 'vitest';
import {
  decodeFloorMap,
  getTileAt,
  getTileKey,
  isStructurallyWalkable,
  tileExists,
} from '../src/floorMap';

describe('decodeFloorMap', () => {
  it('decodes a valid floor map', () => {
    const tiles = decodeFloorMap('0000\n0bb0\n0000', 4, 3);
    expect(tiles).toHaveLength(3);
    expect(tiles[0]).toHaveLength(4);
  });

  it('rejects mismatched height', () => {
    expect(() => decodeFloorMap('0000\n0000', 4, 3)).toThrow(/height mismatch/i);
  });

  it('rejects mismatched width', () => {
    expect(() => decodeFloorMap('000\n000\n000', 4, 3)).toThrow(/width mismatch/i);
  });

  it('x tile does not exist', () => {
    const tiles = decodeFloorMap('x000\n0000\n0000', 4, 3);
    const tile = getTileAt(tiles, 0, 0)!;
    expect(tile.exists).toBe(false);
    expect(tile.walkable).toBe(false);
  });

  it('X tile does not exist (case insensitive)', () => {
    const tiles = decodeFloorMap('X000\n0000\n0000', 4, 3);
    expect(getTileAt(tiles, 0, 0)!.exists).toBe(false);
  });

  it('b tile exists but is not walkable', () => {
    const tiles = decodeFloorMap('0000\n0bb0\n0000', 4, 3);
    const tile = getTileAt(tiles, 1, 1)!;
    expect(tile.exists).toBe(true);
    expect(tile.walkable).toBe(false);
  });

  it('B tile is blocked (case insensitive)', () => {
    const tiles = decodeFloorMap('0000\n0BB0\n0000', 4, 3);
    expect(getTileAt(tiles, 1, 1)!.walkable).toBe(false);
  });

  it('numeric tile has correct height', () => {
    const tiles = decodeFloorMap('0123\n4500\n0000', 4, 3);
    expect(getTileAt(tiles, 0, 0)!.height).toBe(0);
    expect(getTileAt(tiles, 1, 0)!.height).toBe(1);
    expect(getTileAt(tiles, 2, 0)!.height).toBe(2);
    expect(getTileAt(tiles, 3, 0)!.height).toBe(3);
  });

  it('raw field preserves the original character', () => {
    const tiles = decodeFloorMap('x0b3', 4, 1);
    expect(getTileAt(tiles, 0, 0)!.raw).toBe('x');
    expect(getTileAt(tiles, 1, 0)!.raw).toBe('0');
    expect(getTileAt(tiles, 2, 0)!.raw).toBe('b');
    expect(getTileAt(tiles, 3, 0)!.raw).toBe('3');
  });
});

describe('tileExists', () => {
  const tiles = decodeFloorMap('x0\n00', 2, 2);

  it('returns false for x tile', () => {
    expect(tileExists(tiles, 0, 0)).toBe(false);
  });

  it('returns true for walkable tile', () => {
    expect(tileExists(tiles, 1, 0)).toBe(true);
  });

  it('returns false out of bounds (negative)', () => {
    expect(tileExists(tiles, -1, 0)).toBe(false);
    expect(tileExists(tiles, 0, -1)).toBe(false);
  });

  it('returns false out of bounds (exceeds size)', () => {
    expect(tileExists(tiles, 2, 0)).toBe(false);
    expect(tileExists(tiles, 0, 2)).toBe(false);
  });
});

describe('isStructurallyWalkable', () => {
  const tiles = decodeFloorMap('0b\n00', 2, 2);

  it('returns true for walkable tile', () => {
    expect(isStructurallyWalkable(tiles, 0, 0)).toBe(true);
  });

  it('returns false for b tile', () => {
    expect(isStructurallyWalkable(tiles, 1, 0)).toBe(false);
  });

  it('returns false out of bounds', () => {
    expect(isStructurallyWalkable(tiles, 5, 5)).toBe(false);
  });
});

describe('getTileKey', () => {
  it('returns canonical string key', () => {
    expect(getTileKey(0, 0)).toBe('0,0');
    expect(getTileKey(3, 7)).toBe('3,7');
    expect(getTileKey(10, 0)).toBe('10,0');
  });
});
