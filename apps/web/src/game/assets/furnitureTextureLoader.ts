import { Assets, Texture } from 'pixi.js';
import type { FurnitureCatalogItem } from '@hotel-exchange/room-engine';

const ROOM_DEBUG = import.meta.env.VITE_ROOM_DEBUG === 'true';

const textureCache = new Map<string, Texture>();
const pendingLoads = new Map<string, Promise<Texture | null>>();
const failedLoads = new Set<string>();

export function getFurnitureTextureCacheKey(item: FurnitureCatalogItem): string {
  return `${item.spriteKey}:${item.spritePath}`;
}

export function getCachedFurnitureTexture(item: FurnitureCatalogItem): Texture | null {
  if (!item.spritePath) return null;
  return textureCache.get(getFurnitureTextureCacheKey(item)) ?? null;
}

export function hasFurnitureTextureLoadFailed(item: FurnitureCatalogItem): boolean {
  if (!item.spritePath) return false;
  return failedLoads.has(getFurnitureTextureCacheKey(item));
}

export function loadFurnitureTexture(item: FurnitureCatalogItem): Promise<Texture | null> {
  if (!item.spritePath) {
    return Promise.resolve(null);
  }

  const cacheKey = getFurnitureTextureCacheKey(item);
  const cached = textureCache.get(cacheKey);
  if (cached) {
    return Promise.resolve(cached);
  }

  if (failedLoads.has(cacheKey)) {
    return Promise.resolve(null);
  }

  const pending = pendingLoads.get(cacheKey);
  if (pending) {
    return pending;
  }

  const load = Assets.load<Texture>(item.spritePath)
    .then((texture) => {
      textureCache.set(cacheKey, texture);
      if (ROOM_DEBUG) {
        console.log(
          `[RoomDebug] furniture texture loaded spriteKey=${item.spriteKey}` +
            ` spritePath=${item.spritePath}`,
        );
      }
      return texture;
    })
    .catch((error: unknown) => {
      failedLoads.add(cacheKey);
      if (ROOM_DEBUG) {
        console.warn(
          `[RoomDebug] furniture texture fallback spriteKey=${item.spriteKey}` +
            ` spritePath=${item.spritePath}`,
          error,
        );
      }
      return null;
    })
    .finally(() => {
      pendingLoads.delete(cacheKey);
    });

  pendingLoads.set(cacheKey, load);

  if (ROOM_DEBUG) {
    console.log(
      `[RoomDebug] furniture texture loading spriteKey=${item.spriteKey}` +
        ` spritePath=${item.spritePath}`,
    );
  }

  return load;
}
