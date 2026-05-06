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
        if (!tag) return;
        const radius = feetToPixels(tag.range, dpi, gridMultiplier);
        (draft as unknown as { attenuationRadius: number }).attenuationRadius = radius;
      }
    });
  } catch (err) {
    console.warn("[vision-plus] grid reconcile failed:", err);
  }
}
