import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: false } },
});

// React Query only counts a tab becoming visible as focus. Coming back to the browser window from the editor or a
// terminal, where a branch was switched or a commit made, must re-read Git too, so the window's focus counts as well.
// Queries that depend on the branch are keyed by it, so they are read again only when it actually changed.
focusManager.setEventListener((handleFocus) => {
  const onVisibilityChange = () => handleFocus(document.visibilityState === "visible");
  const onWindowFocus = () => handleFocus(true);
  // Leaving counts too: React Query refetches only when focus changes, so each return must follow a leave.
  const onWindowBlur = () => handleFocus(false);
  window.addEventListener("visibilitychange", onVisibilityChange, false);
  window.addEventListener("focus", onWindowFocus, false);
  window.addEventListener("blur", onWindowBlur, false);
  return () => {
    window.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("focus", onWindowFocus);
    window.removeEventListener("blur", onWindowBlur);
  };
});

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Missing #root element");

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
