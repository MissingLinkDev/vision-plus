import { useEffect, useRef, useState } from "react";
import OBR, { isImage, type Item } from "@owlbear-rodeo/sdk";
import Stack from "@mui/material/Stack";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { getPluginId } from "../lib/getPluginId";
import { VISION_KEY, getVision } from "../lib/visionMetadata";
import { NumberField } from "./NumberField";

const DEBOUNCE_MS = 200;
const SETTINGS_MENU_ID = getPluginId("menu/settings");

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
  const [unit, setUnit] = useState<string>("ft");
  const [loaded, setLoaded] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const scale = await OBR.scene.grid.getScale();
        if (active) setUnit(scale.parsed?.unit?.toString() || "ft");
      } catch {
        // ignore
      }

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

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const h = Math.ceil(entry.contentRect.height);
        if (h > 0) {
          OBR.popover.setHeight(SETTINGS_MENU_ID, h).catch(() => {});
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [loaded]);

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
  }

  if (!loaded) return null;
  if (!tokenId) {
    return (
      <Stack ref={rootRef} p={1}>
        <Typography variant="body2" color="text.secondary">
          No token selected.
        </Typography>
      </Stack>
    );
  }

  return (
    <Stack ref={rootRef} p={0.5} spacing={0.5}>
      <NumberField
        value={range}
        onChange={commitRange}
        size="small"
        fullWidth
        autoFocus
        min={0}
        max={999}
        step={5}
        unit={unit}
      />
      <Button
        variant="text"
        color="error"
        size="small"
        onClick={removeVision}
      >
        Remove Vision
      </Button>
    </Stack>
  );
}
