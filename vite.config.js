import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
    plugins: [react()],
    server: {
        port: 5173,
        open: true,
        // Contact form API runs on the server (server/contact-api); dev proxies to production.
        proxy: { "/api": { target: "https://nuvel.studio", changeOrigin: true } },
    },
});
