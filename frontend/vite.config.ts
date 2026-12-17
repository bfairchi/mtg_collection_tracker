import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0", // inside the container; only published to 127.0.0.1 + Tailscale
    port: 5173,
    // allow Tailscale MagicDNS names (*.ts.net)
    allowedHosts: [".ts.net"],
    proxy: {
      "/api": {
        target: process.env.API_PROXY_TARGET ?? "http://localhost:8008",
        changeOrigin: true,
      },
    },
  },
});
