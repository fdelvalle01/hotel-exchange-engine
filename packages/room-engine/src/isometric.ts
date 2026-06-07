import type { IsoPosition, Point } from './types';

export const TILE_WIDTH = 64;
export const TILE_HEIGHT = 32;

export function calculateIsoPosition(x: number, y: number): IsoPosition {
  return {
    screenX: (x - y) * (TILE_WIDTH / 2),
    screenY: (x + y) * (TILE_HEIGHT / 2),
  };
}

export function calculateDepth(x: number, y: number, footprintPoints?: Point[]): number {
  if (footprintPoints && footprintPoints.length > 0) {
    const maxX = Math.max(...footprintPoints.map((p) => p.x));
    const maxY = Math.max(...footprintPoints.map((p) => p.y));
    return maxX + maxY;
  }
  return x + y;
}
