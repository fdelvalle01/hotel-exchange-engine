import { describe, expect, it } from 'vitest';
import { FURNITURE_CATALOG } from '../src/catalog';

describe('FURNITURE_CATALOG', () => {
  it('exports table_silo_med as a 2x2 sprite pipeline test item', () => {
    expect(FURNITURE_CATALOG.table_silo_med).toMatchObject({
      code: 'table_silo_med',
      name: 'Silo Medium Table',
      width: 2,
      height: 2,
      blocksMovement: true,
      canSit: false,
      canWalk: false,
      canStack: true,
      defaultDirection: 0,
      spriteKey: 'table_silo_med',
      spritePath: '/assets/furniture/table_silo_med_icon.png',
      renderOffsetX: 0,
      renderOffsetY: -8,
      depthOffset: 0,
      scale: 1,
      anchorX: 0.5,
      anchorY: 1,
    });
  });

  it('keeps existing furniture metadata valid for rendering and movement', () => {
    for (const code of [
      'green_leather_sofa',
      'dark_wood_coffee_table',
      'red_executive_chair',
    ]) {
      const item = FURNITURE_CATALOG[code];

      expect(item).toBeDefined();
      expect(item.code).toBe(code);
      expect(item.width).toBeGreaterThan(0);
      expect(item.height).toBeGreaterThan(0);
      expect(item.spriteKey).toBeTruthy();
      expect(typeof item.spritePath).toBe('string');
      expect(typeof item.renderOffsetX).toBe('number');
      expect(typeof item.renderOffsetY).toBe('number');
      expect(typeof item.depthOffset).toBe('number');
    }
  });
});
