export const PLUGIN_ID = "com.missinglinkdev.vision-plus";

export function getPluginId(suffix: string): string {
  return `${PLUGIN_ID}/${suffix}`;
}
