import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { avatarResponse } from "./api/avatar.ts";
import { discordPresenceResponse } from "./api/discord-presence.ts";

/** Serves the Discord API routes in dev, the way Vercel serves them in production. */
function devApi(token: string | undefined): Plugin {
  return {
    name: "dev-api-discord",
    configureServer(server) {
      server.middlewares.use("/api/discord-presence", async (_req, res) => {
        const response = await discordPresenceResponse(token);
        res.statusCode = response.status;
        response.headers.forEach((value, key) => {
          res.setHeader(key, value);
        });
        res.end(await response.text());
      });
      server.middlewares.use("/api/avatar", async (req, res) => {
        const response = await avatarResponse(
          new URL(req.originalUrl ?? "/", "http://localhost"),
          token,
        );
        res.statusCode = response.status;
        response.headers.forEach((value, key) => {
          res.setHeader(key, value);
        });
        res.end(await response.text());
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), devApi(loadEnv(mode, process.cwd(), "").DISCORD_BOT_TOKEN)],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: {
    // Hashed build output, kept apart from public/assets so it can be cached as immutable (vercel.json).
    assetsDir: "static",
    // Never base64-inline font files into render-blocking CSS.
    assetsInlineLimit: (filePath) => (/\.(woff2|otf|ttf)$/.test(filePath) ? false : undefined),
    // Read by scripts/prerender.ts to modulepreload each route's own chunks.
    manifest: true,
    // Three.js (~630 kB raw / ~160 kB gzip) is strictly lazy-loaded on scroll via SceneBox.
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks: app edits don't bust React, Router or Three in visitors'
        // caches. motion is left to Rolldown on purpose: one motion chunk would pull LazyMotion's
        // animation features (lib/motionFeatures.ts) back into the first load.
        codeSplitting: {
          minSize: 10_000,
          groups: [
            {
              name: "react",
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 30,
            },
            { name: "router", test: /node_modules[\\/]react-router[\\/]/, priority: 20 },
            { name: "three", test: /node_modules[\\/]three[\\/]/, priority: 20 },
            // Collapse shared Motion runtime helpers into one chunk while keeping single-use
            // lazy features (lib/motionFeatures.ts -> domAnimation) out of first load.
            {
              name: "motion-core",
              test: /node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/,
              minShareCount: 2,
              minSize: 0,
              priority: 10,
            },
          ],
        },
      },
    },
  },
  server: { host: "0.0.0.0", port: 5173, allowedHosts: [".ts.net"] },
  preview: { host: "0.0.0.0", port: 4173 },
}));
