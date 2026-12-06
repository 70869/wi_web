import "@fontsource-variable/jetbrains-mono";
import "./styles.css";
import { inject } from "@vercel/analytics";
import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import { startReloadsAtTop } from "./lib/scroll";
import { pageFor } from "./routes";

startReloadsAtTop();

const root = document.getElementById("root");
if (root) {
  // Load this URL's route chunk first so hydration matches the prerendered markup without suspending.
  const preloaded = await pageFor(location.pathname)
    .preload()
    .then(
      () => true,
      () => false,
    );
  const app = (
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>
  );
  // Production pages arrive prerendered; dev starts from an empty root. Hydrate only markup
  // rendered for this URL once its chunk is ready: a host's SPA fallback may serve another route's HTML.
  const prerendered =
    preloaded &&
    Boolean(root.firstElementChild) &&
    root.dataset.route === pageFor(location.pathname).path;
  if (prerendered) hydrateRoot(root, app);
  else {
    root.replaceChildren();
    createRoot(root).render(app);
  }
}

// Vercel Web Analytics (see /privacy). Production only.
if (import.meta.env.PROD) inject();
