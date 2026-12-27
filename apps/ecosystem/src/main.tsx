import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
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
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);

// Signal to Desktop/Mobile OTA shell that the JS bundle parsed and mounted cleanly
(window as Window & { __MALIK_APP_BOOTED__?: boolean }).__MALIK_APP_BOOTED__ = true;
