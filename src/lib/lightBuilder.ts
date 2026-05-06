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
    .falloff(0.2)
    .innerAngle(360)
    .outerAngle(360)
    .lightType("PRIMARY")
    .attachedTo(token.id)
    .disableAttachmentBehavior(["SCALE", "COPY"])
    .disableAutoZIndex(true)
    .layer("FOG")
    .position(token.position)
    .metadata({
      [LIGHT_KEY]: { tokenId: token.id, range: rangeFt },
    })
    .build();
}
