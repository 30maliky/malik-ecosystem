import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { getClientRuntime } from "./lib/runtime";
import "@fontsource-variable/inter";
import "@malik/ui/styles.css";
import "./styles.css";

const QuickMemoryApp = lazy(() =>
  import("./apps/memory/QuickMemoryApp").then((m) => ({ default: m.QuickMemoryApp }))
);

// Set data-runtime synchronously BEFORE React renders so <Scroll mode="window" /> & CSS
// immediately target #root on Android/iOS mobile WebView with zero mount race.
document.documentElement.dataset.runtime = getClientRuntime().kind;

const isQuickMemoryMode =
  Boolean(window.malikDesktop?.isQuickMemoryWindow) ||
  new URLSearchParams(window.location.search).get("quick-memory") === "1";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      {isQuickMemoryMode ? (
        <Suspense fallback={null}>
          <QuickMemoryApp />
        </Suspense>
      ) : (
        <App />
      )}
    </ErrorBoundary>
  </StrictMode>
);

// Signal to Desktop/Mobile OTA shell that the JS bundle parsed and mounted cleanly
(window as Window & { __MALIK_APP_BOOTED__?: boolean }).__MALIK_APP_BOOTED__ = true;
