import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const frontend = new URL("http://127.0.0.1:5173");
const api = "http://127.0.0.1:3000";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { tsconfigPaths: true },
  server: {
    host: frontend.hostname,
    port: Number(frontend.port),
    strictPort: true,
    cors: false,
    proxy: {
      "^/api/": {
        target: api,
        changeOrigin: true,
        bypass(request) {
          // Only forward same-origin requests to the single-user local API.
          const { host, origin } = request.headers;
          if (host !== frontend.host || (origin && origin !== frontend.origin)) return false;
          if (origin) request.headers.origin = api;
        },
      },
    },
  },
  preview: { host: frontend.hostname, proxy: {} },
});
