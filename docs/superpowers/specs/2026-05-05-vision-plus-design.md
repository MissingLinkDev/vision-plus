# Vision+ Design

**Date:** 2026-05-05
**Project:** Vis+ (Owlbear Rodeo extension)
**Status:** Draft

## Summary

Vision+ is a small Owlbear Rodeo extension that gives individual tokens a personal vision light visible only to that token's owner. It is intended as a companion to the built-in Dynamic Fog system: rather than configuring full per-token light settings, the user can simply add or remove "vision" with a single configurable range.

## Goals

- Right-click a CHARACTER or MOUNT token → "Add Vision" → that token's owner sees a circular vision light around it.
- Right-click a token that already has vision → "Vision Settings" opens a small popover with a range input (in feet) and a Remove Vision button.
- Vision configuration persists across reloads via item metadata.
- Lights are recreated locally for the correct player on scene load and on owner changes (token reassignment via OBR's built-in Assign Owner, which mutates `createdUserId`).

## Non-Goals

- Cone vision, light angle, edge softness, color, elevation, or any other Light parameter — out of scope. Vision is always a 360° primary light with sensible defaults.
- GM duplicate light. The GM does not get a copy of any player's vision light; the GM relies on Dynamic Fog's GM bypass to see the map.
- Per-extension vision toggles, multi-light support, or stacking ranges.

## User Flows

### Add Vision
1. User right-clicks a CHARACTER or MOUNT token without vision metadata.
2. Context menu shows "Add Vision".
3. Click writes `{ range: 30 }` (default 30 ft) to the token's item metadata.
4. Reconciler (running in background extension) detects the metadata and, if `createdUserId` of the token matches the local player, creates a LIGHT item in `scene.local` attached to the token.

### Adjust Range
1. User right-clicks a token that already has vision metadata.
2. Context menu shows "Vision Settings".
3. Clicking opens an embedded popover anchored to the token.
4. Popover shows a number input (range in feet) and a Remove Vision button.
5. Editing the number updates the item metadata. Reconciler updates the local light's `attenuationRadius` accordingly.

### Remove Vision
1. From the popover, click "Remove Vision".
2. Vision metadata is deleted from the token. Reconciler removes the local light.

### Owner Reassignment
1. GM uses OBR's built-in Assign Owner, which changes the token's `createdUserId`.
2. `scene.items.onChange` fires for all clients.
3. Reconciler on the previous owner's client removes the now-orphaned local light.
4. Reconciler on the new owner's client creates a local light for the token.

### Scene Reload
1. Scene becomes ready (`OBR.scene.onReadyChange(true)`).
2. Reconciler enumerates all CHARACTER/MOUNT items with vision metadata where `createdUserId === self.id`.
3. For each, creates a local light. (No persisted local lights survive reload — that is the trigger for this work.)

## Architecture

```
┌─────────────────────┐    item.metadata     ┌──────────────────┐
│ Popover (main.tsx)  │─────writes──────────▶│ scene.items      │
│ React + Tailwind    │                      │ (shared)         │
└─────────────────────┘                      └────────┬─────────┘
                                                      │ onChange
┌─────────────────────┐                               ▼
│ Context menu items  │                      ┌──────────────────┐
│ (background.ts)     │                      │ Reconcile (bg)   │
└─────────────────────┘                      │ self-owner only  │
                                              └────────┬─────────┘
                                                       │ add/update/remove
                                                       ▼
                                              ┌──────────────────┐
                                              │ scene.local      │
                                              │ LIGHT items      │
                                              └──────────────────┘
```

### Components

#### `public/manifest.json`
Declares the extension, its background page, the action (optional, can be omitted if no action button needed), and permissions.

```json
{
  "name": "Vis+",
  "version": "1.0.0",
  "manifest_version": 1,
  "author": "Missing Link Dev",
  "description": "Adds per-token vision lights synced to token owners.",
  "icon": "/icon.svg",
  "background_url": "/background.html"
}
```

#### `public/background.html`
Hidden iframe that loads `background.ts`. Registers context menu items and runs the reconciler. Owns no UI.

#### `index.html` (existing)
Popover entry point. Loads `main.tsx`.

#### `src/background.ts`
- On `OBR.onReady`: register two `OBR.contextMenu.create` items keyed by the presence of vision metadata (filter expression on `metadata["com.missinglinkdev.vision-plus/vision"]`).
- "Add Vision" menu writes default vision metadata directly via `updateItems`.
- "Vision Settings" menu uses `embed: { url: "/", height: 140 }` to open the popover.
- Subscribes to `OBR.scene.onReadyChange`, `OBR.scene.items.onChange`, `OBR.scene.grid.onChange` and runs `reconcileLocalLights()` on each.

#### `src/main.tsx`
Popover React app. Reads current selection (the right-clicked token), reads its vision metadata, renders `<VisionPopover>`. Writes back through `OBR.scene.items.updateItems`.

#### `src/components/VisionPopover.tsx`
- Number input for range (ft). Default 30, min 0, max 999. Debounce writes (~200ms).
- Remove Vision button. On click: deletes the vision metadata key from the item.
- On theme load, sets CSS variables on `:root` from `OBR.theme.getTheme()` so Tailwind utility classes can reference them.

#### `src/lib/getPluginId.ts`
```ts
export const PLUGIN_ID = "com.missinglinkdev.vision-plus";
export const getPluginId = (suffix: string) => `${PLUGIN_ID}/${suffix}`;
```

#### `src/lib/visionMetadata.ts`
- `VISION_KEY = getPluginId("vision")`
- `LIGHT_KEY = getPluginId("light")`
- `type VisionConfig = { range: number }` — range in feet.
- `getVision(item: Item): VisionConfig | undefined`
- `setVision(item: Item, cfg: VisionConfig): void` (mutates Immer draft)
- `clearVision(item: Item): void`
- `isLightForToken(item: Item, tokenId: string): boolean` — checks `metadata[LIGHT_KEY]?.tokenId === tokenId`.

#### `src/lib/lightBuilder.ts`
- `buildVisionLight(token: Item, rangeFt: number, dpi: number, gridMultiplier: number): Light`
- Uses `buildLight()` with:
  - `attenuationRadius = rangeFt / gridMultiplier * dpi`
  - `sourceRadius: 25`, `falloff: 1`, `innerAngle: 360`, `outerAngle: 360`
  - `lightType: "PRIMARY"`
  - `attachedTo: token.id`
  - `disableAttachmentBehavior: ["ROTATION", "SCALE"]`
  - `layer: "CHARACTER"`
  - `position: token.position`
  - metadata: `{ [LIGHT_KEY]: { tokenId: token.id, range: rangeFt } }`

#### `src/lib/reconcile.ts`
```ts
export async function reconcileLocalLights(): Promise<void>
```
Algorithm:
1. Get self id: `await OBR.player.getId()`.
2. Fetch all shared items: `await OBR.scene.items.getItems()`.
3. Filter to CHARACTER/MOUNT images with vision metadata where `createdUserId === selfId`. Build `desired: Map<tokenId, { range, position }>`.
4. Fetch all local items: `await OBR.scene.local.getItems()`.
5. Filter to ones tagged with our `LIGHT_KEY`. Build `existing: Map<tokenId, localLightId>`.
6. Diff:
   - For tokenIds in `desired` but not `existing` → build light, `addItems`.
   - For tokenIds in both where range differs → `updateItems` to change `attenuationRadius` and stored `range`.
   - For tokenIds in `existing` but not `desired` → `deleteItems`.
7. All operations on `OBR.scene.local` (lights are local).

Reconciler is idempotent and safe to call repeatedly. No internal state — uses metadata as source of truth.

### Data Model

**Token item metadata** (shared, persisted by OBR):
```ts
item.metadata["com.missinglinkdev.vision-plus/vision"] = { range: number }; // feet
```

**Local light metadata** (transient, this session only):
```ts
light.metadata["com.missinglinkdev.vision-plus/light"] = { tokenId: string; range: number };
```

The light's `range` mirror is purely for the reconciler's diff check — token metadata remains the source of truth.

## Error Handling

- All OBR calls are async and may reject if the scene unloads mid-call. Reconciler wraps its body in `try/catch` and logs a warning. The next change event will trigger another run.
- If the grid is missing or unreadable, fall back to a default `dpi=150, gridMultiplier=5` so vision still renders something. Log warning.
- If `range < 0` or non-finite is encountered in metadata (corrupted), clamp to 0 and skip light creation for that token.

## Tailwind / Theming

- Tailwind v4 with `@tailwindcss/postcss` and a `@import "tailwindcss"` entrypoint in a single CSS file.
- On popover load, fetch `OBR.theme.getTheme()` and write CSS variables to `:root`:
  - `--vp-bg`, `--vp-paper`, `--vp-text`, `--vp-text-secondary`, `--vp-primary`.
- Subscribe to `OBR.theme.onChange` to update them live.
- Tailwind utility classes reference the variables: `bg-[var(--vp-paper)] text-[var(--vp-text)]`.

## Testing Strategy

This is a small extension with no test framework currently set up. Manual verification only:
1. Add Vision to a token as Player A. Verify Player A sees light, Player B does not, GM does not (relies on Dynamic Fog).
2. Open Vision Settings, change range from 30 → 60. Verify light radius grows.
3. Click Remove Vision. Verify light disappears for Player A.
4. Reload scene. Verify lights are recreated for the correct owners.
5. GM uses Assign Owner to move a vision token from Player A to Player B. Verify Player A's light disappears and Player B's appears, without round-tripping through scene reload.
6. Change grid scale (e.g., "5 ft" → "10 ft"). Verify light radii rescale.

## Open Questions

None remaining.

## Files To Add / Change

- `public/manifest.json` — add `background_url`.
- `public/background.html` — new.
- `src/background.ts` — new.
- `src/main.tsx` — replace scaffold with popover entry.
- `src/components/VisionPopover.tsx` — new.
- `src/lib/getPluginId.ts` — new.
- `src/lib/visionMetadata.ts` — new.
- `src/lib/lightBuilder.ts` — new.
- `src/lib/reconcile.ts` — new.
- `src/index.css` — Tailwind entry + theme vars.
- `package.json` — add `@owlbear-rodeo/sdk`, `tailwindcss`, `@tailwindcss/postcss`, `postcss`.
- `postcss.config.js` — new.
- `vite.config.ts` — add a second entry for `background.html`.
