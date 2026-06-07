import {
  validateFurniturePlacement,
  type FurnitureCatalog,
  type RoomFurniture,
  type RoomModel,
} from '@hotel-exchange/room-engine';

const INITIAL_ROOM_FURNITURE: RoomFurniture[] = [
  {
    id: 'initial-green-leather-sofa',
    catalogCode: 'green_leather_sofa',
    x: 3,
    y: 4,
    rotation: 0,
    ownerUserId: 'system',
    state: 0,
  },
  {
    id: 'initial-dark-wood-coffee-table',
    catalogCode: 'dark_wood_coffee_table',
    x: 5,
    y: 6,
    rotation: 0,
    ownerUserId: 'system',
    state: 0,
  },
  {
    id: 'initial-red-executive-chair',
    catalogCode: 'red_executive_chair',
    x: 8,
    y: 5,
    rotation: 0,
    ownerUserId: 'system',
    state: 0,
  },
  {
    id: 'initial-table-silo-med',
    catalogCode: 'table_silo_med',
    x: 7,
    y: 7,
    rotation: 0,
    ownerUserId: 'system',
    state: 0,
  },
];

export function createInitialFurniture(
  roomModel: RoomModel,
  catalog: FurnitureCatalog,
): RoomFurniture[] {
  const placed: RoomFurniture[] = [];

  for (const furniture of INITIAL_ROOM_FURNITURE) {
    if (!catalog[furniture.catalogCode]) {
      continue;
    }

    const result = validateFurniturePlacement(roomModel, placed, catalog, furniture);
    if (!result.valid) {
      throw new Error(
        `Initial furniture ${furniture.id} is invalid: ${result.reason ?? 'unknown reason'}`,
      );
    }
    placed.push({ ...furniture });
  }

  return placed;
}
