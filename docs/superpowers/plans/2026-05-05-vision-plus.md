# Vision+ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add per-token vision lights to the Vis+ Owlbear Rodeo extension. Right-click a CHARACTER or MOUNT token to add/configure/remove a circular vision light visible only to that token's owner, persisted via item metadata, reconciled to local lights on scene load and on owner changes.

**Architecture:** A background iframe registers two context menu items and a reconciler that subscribes to scene changes. Vision config lives in token `item.metadata`. The reconciler diffs desired vs actual local lights for the current player and adds/updates/removes accordingly. A small React popover (Tailwind-styled to match OBR theme) provides the range input and remove button.

**Tech Stack:** Vite + React 19 + TypeScript, Tailwind v4 (`@tailwindcss/postcss`), `@owlbear-rodeo/sdk` 3.1.0.

**Spec:** [docs/superpowers/specs/2026-05-05-vision-plus-design.md](../specs/2026-05-05-vision-plus-design.md)

## Testing approach

This extension has no automated test framework, and most behavior depends on the OBR runtime (iframe + remote scene state). The plan uses two verification mechanisms instead of unit tests:

- **Type check + build** after each change (`npm run build`).
- **Manual smoke tests** against owlbear.rodeo at the end (Task 11), with the full checklist from the spec's Testing Strategy section.

Pure helper modules with no OBR dependency (range-to-pixel conversion) get tiny isolated `.test.ts` files run via a one-shot `node --test` invocation. No test framework is added.

---

## File Structure

**New files:**
- `public/background.html` — hidden iframe shell loading the background script.
- `src/background.ts` — context menu registration + reconcile triggers.
- `src/popover.tsx` — popover entry point (replaces the placeholder `main.tsx` flow).
- `src/components/VisionPopover.tsx` — the React popover UI.
- `src/lib/getPluginId.ts` — plugin namespace helper.
- `src/lib/visionMetadata.ts` — read/write helpers for token metadata.
- `src/lib/lightBuilder.ts` — builds a Light item from a token + range.
- `src/lib/reconcile.ts` — reconciler that syncs `scene.local` lights to metadata.
- `src/lib/theme.ts` — applies OBR theme to CSS variables.
- `src/lib/range.ts` — `feetToPixels(...)` pure helper.
- `src/lib/range.test.ts` — node:test for `range.ts`.
- `postcss.config.js` — PostCSS config for Tailwind v4.

**Modified files:**
- `package.json` — add deps.
- `public/manifest.json` — declare `background_url`.
- `vite.config.ts` — multi-entry rollup config (popover + background).
- `index.html` — point to `popover.tsx`.
- `src/index.css` — replace with Tailwind entry + theme vars.
- `src/main.tsx` — delete (replaced by `popover.tsx`).
- `src/App.tsx` / `src/App.css` — delete (scaffold).
- `src/assets/` — delete if present (scaffold).

---

### Task 1: Install dependencies

**Files:**
- Modify: `package.json` (via npm).

- [ ] **Step 1: Install runtime + dev deps**

Run:
```bash
npm install --yes @owlbear-rodeo/sdk@^3.1.0
npm install --yes --save-dev tailwindcss@^4 @tailwindcss/postcss@^4 postcss
```

Expected: `package.json` gains `@owlbear-rodeo/sdk` under `dependencies` and the three Tailwind/PostCSS packages under `devDependencies`. No errors.

- [ ] **Step 2: Verify install**

Run: `npm run build`
Expected: Build succeeds with the existing scaffold (output to `dist/`). If it fails because of unused-import warnings on the scaffold, ignore — Task 8 deletes that code.

- [ ] **Step 3: Commit**

Note: project is not a git repo. Skip commits throughout the plan unless the user initializes one. If they do, commit with: `git add -A && git commit -m "chore: install OBR SDK and Tailwind v4"`.

---

### Task 2: Set up Tailwind v4

**Files:**
- Create: `postcss.config.js`
- Modify: `src/index.css`

- [ ] **Step 1: Create PostCSS config**

Write `postcss.config.js`:
```js
export default {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};
```

- [ ] **Step 2: Replace `src/index.css` with Tailwind entry + theme vars**

Overwrite `src/index.css`:
```css
@import "tailwindcss";

:root {
  --vp-bg: #1f1f23;
  --vp-paper: #2a2a30;
  --vp-text: #ffffff;
  --vp-text-secondary: rgba(255, 255, 255, 0.7);
  --vp-primary: #bb99ff;
  --vp-border: rgba(255, 255, 255, 0.12);
}

html, body, #root {
  height: 100%;
  margin: 0;
  background: var(--vp-bg);
  color: var(--vp-text);
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}
```

- [ ] **Step 3: Verify build still passes**

Run: `npm run build`
Expected: builds successfully. Tailwind picks up `@import "tailwindcss"`.

---

### Task 3: Add `getPluginId` helper

**Files:**
- Create: `src/lib/getPluginId.ts`

- [ ] **Step 1: Write the helper**

```ts
export const PLUGIN_ID = "com.missinglinkdev.vision-plus";

export function getPluginId(suffix: string): string {
  return `${PLUGIN_ID}/${suffix}`;
}
```

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: no errors.

---

### Task 4: Add `range.ts` (feet → pixels) with a node:test

**Files:**
- Create: `src/lib/range.ts`
- Create: `src/lib/range.test.ts`

- [ ] **Step 1: Write the failing test**

`src/lib/range.test.ts`:
```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { feetToPixels } from "./range.ts";

test("converts feet to pixels using grid scale and dpi", () => {
  // 30 ft on a 5 ft grid at 150 dpi = 30 / 5 * 150 = 900 px
  assert.equal(feetToPixels(30, 150, 5), 900);
});

test("rounds to integer pixels", () => {
  // 7 ft on 5 ft grid at 150 dpi = 7/5 * 150 = 210 (already int) — pick non-round case
  assert.equal(feetToPixels(7, 100, 3), 233); // 7/3*100 = 233.33 -> 233
});

test("clamps negative or non-finite ranges to 0", () => {
  assert.equal(feetToPixels(-5, 150, 5), 0);
  assert.equal(feetToPixels(NaN, 150, 5), 0);
  assert.equal(feetToPixels(Infinity, 150, 5), 0);
});

test("falls back to multiplier=5 when given 0 or non-finite", () => {
  // 30 ft / 5 (fallback) * 150 = 900
  assert.equal(feetToPixels(30, 150, 0), 900);
  assert.equal(feetToPixels(30, 150, NaN), 900);
});
```

- [ ] **Step 2: Run test, verify it fails**

Run: `node --test --import tsx/esm src/lib/range.test.ts`

(If `tsx` is not installed, install it: `npm install --yes --save-dev tsx`.)

Expected: FAIL with "module not found" for `./range.ts`.

- [ ] **Step 3: Implement `range.ts`**

```ts
export function feetToPixels(rangeFt: number, dpi: number, gridMultiplier: number): number {
  if (!Number.isFinite(rangeFt) || rangeFt < 0) return 0;
  const m = Number.isFinite(gridMultiplier) && gridMultiplier > 0 ? gridMultiplier : 5;
  return Math.round((rangeFt / m) * dpi);
}
```

- [ ] **Step 4: Run test, verify pass**

Run: `node --test --import tsx/esm src/lib/range.test.ts`
Expected: 4 passing tests.

---

### Task 5: `visionMetadata.ts` helpers

**Files:**
- Create: `src/lib/visionMetadata.ts`

- [ ] **Step 1: Write the module**

```ts
import type { Item } from "@owlbear-rodeo/sdk";
import { getPluginId } from "./getPluginId";

export const VISION_KEY = getPluginId("vision");
export const LIGHT_KEY = getPluginId("light");

export type VisionConfig = { range: number };
export type LightTag = { tokenId: string; range: number };

function isVisionConfig(value: unknown): value is VisionConfig {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { range: unknown }).range === "number"
  );
}

function isLightTag(value: unknown): value is LightTag {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { tokenId: unknown }).tokenId === "string" &&
    typeof (value as { range: unknown }).range === "number"
  );
}

export function getVision(item: Item): VisionConfig | undefined {
  const v = item.metadata[VISION_KEY];
  return isVisionConfig(v) ? v : undefined;
}

export function setVisionOnDraft(item: Item, cfg: VisionConfig): void {
  item.metadata[VISION_KEY] = cfg;
}

export function clearVisionOnDraft(item: Item): void {
  delete item.metadata[VISION_KEY];
}

export function getLightTag(item: Item): LightTag | undefined {
  const v = item.metadata[LIGHT_KEY];
  return isLightTag(v) ? v : undefined;
}
```

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: no errors.

---

### Task 6: `lightBuilder.ts`

**Files:**
- Create: `src/lib/lightBuilder.ts`

- [ ] **Step 1: Write the builder**

```ts
import { buildLight, type Item, type Light } from "@owlbear-rodeo/sdk";
import { LIGHT_KEY } from "./visionMetadata";
import { feetToPixels } from "./range";

export function buildVisionLight(
  token: Item,
  rangeFt: number,
  dpi: number,
  gridMultiplier: number,
): Light {
  const radiusPx = feetToPixels(rangeFt, dpi, gridMultiplier);
  return buildLight()
    .attenuationRadius(radiusPx)
    .sourceRadius(25)
    .falloff(1)
    .innerAngle(360)
    .outerAngle(360)
    .lightType("PRIMARY")
    .attachedTo(token.id)
    .disableAttachmentBehavior(["ROTATION", "SCALE"])
    .layer("CHARACTER")
    .position(token.position)
    .metadata({
      [LIGHT_KEY]: { tokenId: token.id, range: rangeFt },
    })
    .build();
}
```

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: no errors.

---

### Task 7: `reconcile.ts`

**Files:**
- Create: `src/lib/reconcile.ts`

- [ ] **Step 1: Write the reconciler**

```ts
import OBR, { isImage, type Item } from "@owlbear-rodeo/sdk";
import { getVision, getLightTag, LIGHT_KEY } from "./visionMetadata";
import { buildVisionLight } from "./lightBuilder";
import { feetToPixels } from "./range";

export async function reconcileLocalLights(): Promise<void> {
  try {
    if (!(await OBR.scene.isReady())) return;

    const selfId = await OBR.player.getId();
    const [items, localItems, dpi, scale] = await Promise.all([
      OBR.scene.items.getItems(),
      OBR.scene.local.getItems(),
      OBR.scene.grid.getDpi(),
      OBR.scene.grid.getScale(),
    ]);
    const gridMultiplier = scale.parsed.multiplier;

    const desired = new Map<string, { token: Item; range: number }>();
    for (const item of items) {
      if (!isImage(item)) continue;
      if (item.layer !== "CHARACTER" && item.layer !== "MOUNT") continue;
      if (item.createdUserId !== selfId) continue;
      const vision = getVision(item);
      if (!vision) continue;
      desired.set(item.id, { token: item, range: vision.range });
    }

    const existing = new Map<string, { lightId: string; storedRange: number }>();
    for (const local of localItems) {
      const tag = getLightTag(local);
      if (!tag) continue;
      existing.set(tag.tokenId, { lightId: local.id, storedRange: tag.range });
    }

    const toAdd: Item[] = [];
    const toUpdate: { lightId: string; tokenId: string; range: number }[] = [];
    const toDelete: string[] = [];

    for (const [tokenId, { token, range }] of desired) {
      const cur = existing.get(tokenId);
      if (!cur) {
        toAdd.push(buildVisionLight(token, range, dpi, gridMultiplier));
      } else if (cur.storedRange !== range) {
        toUpdate.push({ lightId: cur.lightId, tokenId, range });
      }
    }

    for (const [tokenId, { lightId }] of existing) {
      if (!desired.has(tokenId)) toDelete.push(lightId);
    }

    if (toAdd.length) await OBR.scene.local.addItems(toAdd);
    if (toUpdate.length) {
      const ids = toUpdate.map((u) => u.lightId);
      await OBR.scene.local.updateItems(ids, (drafts) => {
        for (const draft of drafts) {
          const upd = toUpdate.find((u) => u.lightId === draft.id);
          if (!upd) continue;
          const radius = feetToPixels(upd.range, dpi, gridMultiplier);
          (draft as unknown as { attenuationRadius: number }).attenuationRadius = radius;
          const tag = draft.metadata[LIGHT_KEY];
          if (tag && typeof tag === "object") {
            (tag as { range: number }).range = upd.range;
          }
        }
      });
    }
    if (toDelete.length) await OBR.scene.local.deleteItems(toDelete);
  } catch (err) {
    console.warn("[vision-plus] reconcile failed:", err);
  }
}

export async function reconcileOnGridChange(): Promise<void> {
  // When DPI or scale changes, rebuild every local light's radius.
  try {
    if (!(await OBR.scene.isReady())) return;
    const [localItems, dpi, scale] = await Promise.all([
      OBR.scene.local.getItems(),
      OBR.scene.grid.getDpi(),
      OBR.scene.grid.getScale(),
    ]);
    const gridMultiplier = scale.parsed.multiplier;
    const ids = localItems
      .filter((i) => getLightTag(i) !== undefined)
      .map((i) => i.id);
    if (!ids.length) return;
    await OBR.scene.local.updateItems(ids, (drafts) => {
      for (const draft of drafts) {
        const tag = getLightTag(draft);
        if (!tag) continue;
        const radius = feetToPixels(tag.range, dpi, gridMultiplier);
        (draft as unknown as { attenuationRadius: number }).attenuationRadius = radius;
      }
    });
  } catch (err) {
    console.warn("[vision-plus] grid reconcile failed:", err);
  }
}
```

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: no errors.

---

### Task 8: Background entry — context menus + subscriptions

**Files:**
- Create: `src/background.ts`
- Create: `public/background.html`

- [ ] **Step 1: Write `src/background.ts`**

```ts
import OBR from "@owlbear-rodeo/sdk";
import { getPluginId } from "./lib/getPluginId";
import { VISION_KEY } from "./lib/visionMetadata";
import { reconcileLocalLights, reconcileOnGridChange } from "./lib/reconcile";

const ADD_MENU_ID = getPluginId("menu/add");
const SETTINGS_MENU_ID = getPluginId("menu/settings");

OBR.onReady(async () => {
  await OBR.contextMenu.create({
    id: ADD_MENU_ID,
    icons: [
      {
        icon: "/icon.svg",
        label: "Add Vision",
        filter: {
          every: [
            { key: "type", value: "IMAGE" },
            { key: ["metadata", VISION_KEY], value: undefined, operator: "==" },
          ],
          some: [
            { key: "layer", value: "CHARACTER" },
            { key: "layer", value: "MOUNT" },
          ],
        },
      },
    ],
    onClick: async (context) => {
      const ids = context.items.map((i) => i.id);
      if (!ids.length) return;
      await OBR.scene.items.updateItems(ids, (items) => {
        for (const item of items) {
          item.metadata[VISION_KEY] = { range: 30 };
        }
      });
    },
  });

  await OBR.contextMenu.create({
    id: SETTINGS_MENU_ID,
    icons: [
      {
        icon: "/icon.svg",
        label: "Vision Settings",
        filter: {
          every: [
            { key: "type", value: "IMAGE" },
            { key: ["metadata", VISION_KEY], value: undefined, operator: "!=" },
          ],
          some: [
            { key: "layer", value: "CHARACTER" },
            { key: "layer", value: "MOUNT" },
          ],
        },
      },
    ],
    embed: {
      url: "/",
      height: 140,
    },
  });

  // Initial reconcile + ongoing subscriptions.
  await reconcileLocalLights();

  OBR.scene.onReadyChange(() => {
    reconcileLocalLights();
  });

  OBR.scene.items.onChange(() => {
    reconcileLocalLights();
  });

  OBR.scene.grid.onChange(() => {
    reconcileOnGridChange();
  });
});
```

Notes:
- The context menu filter uses `key: ["metadata", VISION_KEY]` to test a nested metadata key per OBR's `ToolFilter` spec. If the SDK rejects this form, fall back to two regular extensions (one always-visible menu) — see Open-Question handling below.
- "Add Vision" is hidden when the metadata key already exists (`== undefined`). "Vision Settings" is hidden when it doesn't (`!= undefined`).

- [ ] **Step 2: Write `public/background.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Vis+ background</title>
  </head>
  <body>
    <script type="module" src="/src/background.ts"></script>
  </body>
</html>
```

- [ ] **Step 3: Verify**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: no errors. The `["metadata", VISION_KEY]` array-form key is allowed by SDK 3.1.0 typings — if TS rejects it, narrow with `as unknown as string` and add a `// SDK accepts array path; see contextMenu filter docs` comment.

---

### Task 9: Vite multi-entry config + manifest

**Files:**
- Modify: `vite.config.ts`
- Modify: `public/manifest.json`

- [ ] **Step 1: Update `vite.config.ts` for multi-entry**

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "path";

export default defineConfig({
  plugins: [react()],
  server: {
    cors: {
      origin: "https://www.owlbear.rodeo",
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        background: resolve(__dirname, "public/background.html"),
      },
    },
  },
});
```

Note: `public/` files are normally served as-is, but to compile `src/background.ts` referenced from `public/background.html`, we treat the HTML as a build input. After build, both `index.html` and `background.html` will be emitted in `dist/`.

- [ ] **Step 2: Update `public/manifest.json`**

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

- [ ] **Step 3: Verify build**

Run: `npm run build`
Expected: `dist/` contains `index.html`, `background.html`, and the bundled `assets/`.

---

### Task 10: Theme bridge + popover entry

**Files:**
- Create: `src/lib/theme.ts`
- Create: `src/popover.tsx`
- Modify: `index.html`
- Delete: `src/main.tsx`, `src/App.tsx`, `src/App.css` (and `src/assets/` if empty after).

- [ ] **Step 1: Write `src/lib/theme.ts`**

```ts
import OBR, { type Theme } from "@owlbear-rodeo/sdk";

function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.style.setProperty("--vp-bg", theme.background.default);
  root.style.setProperty("--vp-paper", theme.background.paper);
  root.style.setProperty("--vp-text", theme.text.primary);
  root.style.setProperty("--vp-text-secondary", theme.text.secondary);
  root.style.setProperty("--vp-primary", theme.primary.main);
}

export async function initThemeSync(): Promise<() => void> {
  const initial = await OBR.theme.getTheme();
  applyTheme(initial);
  const unsub = OBR.theme.onChange(applyTheme);
  return unsub;
}
```

- [ ] **Step 2: Write `src/popover.tsx`**

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import OBR from "@owlbear-rodeo/sdk";
import "./index.css";
import { VisionPopover } from "./components/VisionPopover";
import { initThemeSync } from "./lib/theme";

OBR.onReady(async () => {
  await initThemeSync();
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <VisionPopover />
    </StrictMode>,
  );
});
```

- [ ] **Step 3: Update `index.html`**

Replace the `<script>` line to point at `popover.tsx`:
```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/icon.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Vis+ Vision Settings</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/popover.tsx"></script>
  </body>
</html>
```

- [ ] **Step 4: Delete scaffold files**

Run:
```bash
rm src/main.tsx src/App.tsx src/App.css
```

(If `src/assets/` is now empty, also `rm -r src/assets`. Otherwise leave it.)

- [ ] **Step 5: Verify build**

Run: `npm run build`
Expected: build succeeds. (Will fail until Task 11 creates `VisionPopover.tsx` — that's expected; do Task 11 next.)

---

### Task 11: VisionPopover UI

**Files:**
- Create: `src/components/VisionPopover.tsx`

- [ ] **Step 1: Implement the component**

```tsx
import { useEffect, useRef, useState } from "react";
import OBR, { isImage, type Item } from "@owlbear-rodeo/sdk";
import { VISION_KEY, getVision } from "../lib/visionMetadata";

const DEBOUNCE_MS = 200;

async function loadTargetItem(): Promise<Item | undefined> {
  const selection = await OBR.player.getSelection();
  if (!selection || selection.length === 0) return undefined;
  const items = await OBR.scene.items.getItems([selection[0]]);
  const item = items[0];
  if (!item || !isImage(item)) return undefined;
  return item;
}

export function VisionPopover() {
  const [tokenId, setTokenId] = useState<string | undefined>();
  const [range, setRange] = useState<number>(30);
  const [loaded, setLoaded] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const item = await loadTargetItem();
      if (!active) return;
      if (!item) {
        setLoaded(true);
        return;
      }
      setTokenId(item.id);
      const v = getVision(item);
      if (v) setRange(v.range);
      setLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  function commitRange(next: number) {
    if (!tokenId) return;
    const clamped = Math.max(0, Math.min(999, Math.round(next)));
    setRange(clamped);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      OBR.scene.items.updateItems([tokenId], (items) => {
        for (const item of items) {
          item.metadata[VISION_KEY] = { range: clamped };
        }
      });
    }, DEBOUNCE_MS);
  }

  async function removeVision() {
    if (!tokenId) return;
    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        delete item.metadata[VISION_KEY];
      }
    });
    // Note: context-menu embed popovers are managed by OBR; once metadata is
    // removed, the "Vision Settings" menu filter no longer matches and the
    // popover dismisses on next interaction. No programmatic close needed.
  }

  if (!loaded) return null;
  if (!tokenId) {
    return (
      <div className="p-3 text-sm" style={{ color: "var(--vp-text-secondary)" }}>
        No token selected.
      </div>
    );
  }

  return (
    <div
      className="flex flex-col gap-3 p-3 text-sm"
      style={{ background: "var(--vp-paper)", color: "var(--vp-text)" }}
    >
      <label className="flex items-center justify-between gap-3">
        <span>Range</span>
        <span className="flex items-center gap-1">
          <input
            type="number"
            min={0}
            max={999}
            value={range}
            onChange={(e) => commitRange(Number(e.target.value))}
            className="w-20 rounded px-2 py-1 text-right"
            style={{
              background: "var(--vp-bg)",
              color: "var(--vp-text)",
              border: "1px solid var(--vp-border)",
            }}
          />
          <span style={{ color: "var(--vp-text-secondary)" }}>ft</span>
        </span>
      </label>
      <button
        type="button"
        onClick={removeVision}
        className="rounded px-3 py-2 text-sm font-medium"
        style={{
          background: "transparent",
          color: "#ff6b6b",
          border: "1px solid var(--vp-border)",
        }}
      >
        Remove Vision
      </button>
    </div>
  );
}
```

- [ ] **Step 2: Verify build**

Run: `npm run build`
Expected: build succeeds. Both `index.html` and `background.html` emit. No TS errors.

---

### Task 12: Manual smoke test

**Files:** none.

- [ ] **Step 1: Start dev server**

Run: `npm run dev`
Expected: Vite starts on `localhost:5173` with CORS allowing `https://www.owlbear.rodeo`.

- [ ] **Step 2: Add the extension to Owlbear Rodeo**

In an OBR room, open Settings → Extensions → Add Custom Extension → URL: `http://localhost:5173/manifest.json`. Confirm the extension loads.

- [ ] **Step 3: Run the spec test checklist**

For each item, document the result. If any fails, return to the relevant task and fix.

1. **Add vision (player flow):** As Player A, place a CHARACTER token. Right-click → "Add Vision". Confirm Player A sees a 30 ft circle of light. Player B sees nothing. GM sees nothing extra (Dynamic Fog handles GM view).
2. **Adjust range:** Right-click the same token → "Vision Settings". Change 30 → 60 in the input. Confirm the light grows after debounce (~200 ms).
3. **Remove vision:** Click "Remove Vision". Confirm the light disappears immediately.
4. **Persistence:** Add vision to two tokens owned by different players. Reload the room. Confirm both lights reappear for the right players.
5. **Owner reassignment:** As GM, use OBR's built-in Assign Owner to move a vision token from Player A to Player B. Confirm Player A's light disappears, Player B's appears, without reloading.
6. **Grid scale change:** Change the scene's grid scale from "5 ft" → "10 ft". Confirm vision radii halve in pixel terms (still 30 ft logically).
7. **Filter coverage:** Right-click a non-image (e.g., a drawing) and confirm neither menu appears. Right-click an image on the PROP layer — neither menu appears. Right-click a CHARACTER and a MOUNT — menus appear correctly.

- [ ] **Step 4: Build for production sanity check**

Run: `npm run build`
Expected: clean build, both HTMLs emitted. The user can deploy `dist/` to a static host of their choice.

---

## Open-Question Handling

If during Task 8 the OBR SDK's context menu filter does **not** support testing nested metadata keys via `key: ["metadata", VISION_KEY]`, fall back to:
- Register a single context menu item "Vision" always visible on CHARACTER/MOUNT images.
- The popover (Task 11) detects whether vision metadata exists and renders either an "Add Vision" call-to-action or the range/remove UI accordingly.

This fallback removes the menu-level conditional but preserves user flow.
