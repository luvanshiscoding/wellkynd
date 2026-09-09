// Platform-independent Vite config. Use this when building or hosting the app
// outside the Lovable editor (Vercel, Netlify, Cloudflare, your own server):
//
//   bun run build:standalone     # or: vite build -c vite.config.standalone.ts
//   bun run dev:standalone
//
// It has no editor-specific plugins or dependencies — only TanStack Start,
// React, Tailwind, tsconfig paths, image tooling and Nitro.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";
import { imagetools } from "vite-imagetools";

export default defineConfig({
  server: { port: 8080, host: true },
  plugins: [
    tsConfigPaths(),
    tailwindcss(),
    tanstackStart({ server: { entry: "server" } }),
    react(),
    nitro(),
    imagetools(),
  ],
});
