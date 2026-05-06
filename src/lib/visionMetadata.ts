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

export function getLightTag(item: Item): LightTag | undefined {
  const v = item.metadata[LIGHT_KEY];
  return isLightTag(v) ? v : undefined;
}
