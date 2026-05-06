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
  return OBR.theme.onChange(applyTheme);
}
