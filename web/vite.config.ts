import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type ProxyOptions } from "vite";

const frontend = new URL("http://127.0.0.1:5173");

function localApiProxy(): ProxyOptions {
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }
  const apiOrigin = new URL(`http://127.0.0.1:${port}`).origin;

  return {
    target: apiOrigin,
    changeOrigin: true,
    bypass(request) {
      // Only forward same-origin requests to the single-user local API.
      const { host, origin } = request.headers;
      if (host !== frontend.host || (origin && origin !== frontend.origin)) return false;
      if (origin) request.headers.origin = apiOrigin;
    },
  };
}

export default defineConfig(({ command, isPreview }) => ({
  plugins: [react(), tailwindcss()],
  resolve: { tsconfigPaths: true },
  server: {
    host: frontend.hostname,
    port: Number(frontend.port),
    strictPort: true,
    cors: false,
    proxy: command === "serve" && !isPreview ? { "^/api/": localApiProxy() } : undefined,
  },
  preview: { host: frontend.hostname, proxy: {} },
}));
