import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { getClientRuntime } from "./lib/runtime";
import "@fontsource-variable/inter";
import "@fontsource-variable/vazirmatn";
import "@malik/ui/styles.css";
import "./styles.css";

// Set data-runtime synchronously BEFORE React renders so <Scroll mode="window" /> & CSS
// immediately target #root on Android/iOS mobile WebView with zero mount race.
document.documentElement.dataset.runtime = getClientRuntime().kind;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
