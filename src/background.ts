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
            { key: "layer", value: "CHARACTER", coordinator: "||" },
            { key: "layer", value: "MOUNT" },
            { key: "type", value: "IMAGE" },
            { key: ["metadata", VISION_KEY], value: undefined },
          ],
        },
      },
    ],
    onClick: (context) => {
      const ids = context.items.map((i) => i.id);
      if (!ids.length) return;
      OBR.scene.items.updateItems(ids, (items) => {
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
            { key: "layer", value: "CHARACTER", coordinator: "||" },
            { key: "layer", value: "MOUNT" },
            { key: "type", value: "IMAGE" },
            { key: ["metadata", VISION_KEY], value: undefined, operator: "!=" },
          ],
        },
      },
    ],
    embed: {
      url: "/",
      height: 88,
    },
  });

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
