import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { PluginGate } from "./PluginGate";
import { PluginThemeProvider } from "./PluginThemeProvider";
import { VisionPopover } from "./components/VisionPopover";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PluginGate>
      <PluginThemeProvider>
        <VisionPopover />
      </PluginThemeProvider>
    </PluginGate>
  </StrictMode>,
);
