import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { avatarResponse } from "./api/avatar";

/** Serves api/avatar.ts in dev, the way Vercel serves it in production. */
function devApi(token: string | undefined): Plugin {
  return {
    name: "dev-api-avatar",
    configureServer(server) {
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
    // Read by scripts/prerender.ts to modulepreload each route's own chunks.
    manifest: true,
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks: app edits don't bust React or motion in visitors' caches.
        codeSplitting: {
          groups: [
            {
              name: "react",
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 3,
            },
            { name: "router", test: /node_modules[\\/]react-router[\\/]/, priority: 2 },
            {
              name: "motion",
              test: /node_modules[\\/](motion|motion-dom|motion-utils|framer-motion|lenis)[\\/]/,
              priority: 1,
            },
          ],
        },
      },
    },
  },
  server: { host: "0.0.0.0", port: 5173, allowedHosts: [".ts.net"] },
  preview: { host: "0.0.0.0", port: 4173 },
}));
