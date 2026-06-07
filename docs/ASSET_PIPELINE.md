# Asset Pipeline — Hotel Exchange Engine

## Runtime contract

Hotel Exchange Engine runtime consumes only project-owned runtime assets:

- PNG/WebP files served from `apps/web/public/assets/`
- future spritesheet/atlas outputs
- metadata from `packages/assets-metadata`

The runtime does not execute Nitro, SWF, emulators, or third-party game formats. External formats such as Nitro/SWF can be considered only as optional offline import sources in a future experimental tool, and any final runtime output must become normal image assets plus Hotel Exchange metadata.

---

## Furniture asset locations

Final furniture image files should live here:

```text
apps/web/public/assets/furniture/*.png
apps/web/public/assets/furniture/*.webp
```

Catalog metadata lives here:

```text
packages/assets-metadata/src/catalog.ts
```

Current pipeline test item:

```text
code: table_silo_med
spritePath: /assets/furniture/table_silo_med_icon.png
```

If `table_silo_med_icon.png` is missing or fails to load, the room still renders with the procedural fallback.

---

## Icon vs room sprite vs atlas

| Asset kind | Purpose | Runtime status |
|------------|---------|----------------|
| Catalog icon | Small inventory/catalog preview | Can be used temporarily for pipeline tests, but is not final room art |
| Room sprite | Image aligned to the isometric room footprint | Primary target for furniture rendering |
| Spritesheet/atlas | Packed sprites plus frame metadata | Future optimization path |

The sprite can be visually taller or wider than the logical footprint. Alignment is controlled by metadata: `renderOffsetX`, `renderOffsetY`, `anchorX`, `anchorY`, and `scale`.

---

## Adding a furniture sprite

1. Copy the PNG/WebP to `apps/web/public/assets/furniture/`.
2. Add or update the item in `packages/assets-metadata/src/catalog.ts`.
3. Set logical footprint fields: `width`, `height`, `blocksMovement`, `canSit`, `canWalk`, `canStack`.
4. Set visual fields: `spriteKey`, `spritePath`, `renderOffsetX`, `renderOffsetY`, `depthOffset`.
5. Tune optional fields: `scale`, `anchorX`, `anchorY`.
6. Run with `VITE_ROOM_DEBUG=true` to inspect footprint, catalog code, sprite path, and render mode.

---

## Fallback behavior

`FurnitureRenderer` first renders the procedural placeholder. If `spritePath` exists, it requests the texture asynchronously through `furnitureTextureLoader`.

When the texture loads:

- the same furniture container is re-rendered with a `Sprite`;
- depth remains based on `calculateDepth(..., footprint) + depthOffset`;
- avatars are not removed or recreated;
- `worldLayer` is not cleared.

When the texture fails:

- the loader caches the failure;
- no exception breaks the scene;
- the procedural fallback remains visible.
