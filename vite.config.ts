import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteStaticCopy } from "vite-plugin-static-copy";

// CesiumJS ships web workers, widgets CSS and assets that must be served as static files.
const cesiumSource = "node_modules/cesium/Build/Cesium";
const cesiumBaseUrl = "cesium";

// BASE_PATH lets the same code deploy at a domain root (Netlify: "/") or a sub-path
// (GitHub Pages project site: "/Urbanverse3D/").
const base = process.env.BASE_PATH || "/";

export default defineConfig({
  base,
  define: {
    CESIUM_BASE_URL: JSON.stringify(`${base}${cesiumBaseUrl}`),
  },
  plugins: [
    react(),
    viteStaticCopy({
      targets: [
        { src: `${cesiumSource}/ThirdParty`, dest: cesiumBaseUrl },
        { src: `${cesiumSource}/Workers`, dest: cesiumBaseUrl },
        { src: `${cesiumSource}/Assets`, dest: cesiumBaseUrl },
        { src: `${cesiumSource}/Widgets`, dest: cesiumBaseUrl },
      ],
    }),
  ],
  build: {
    chunkSizeWarningLimit: 6000,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: { cesium: ["cesium"], react: ["react", "react-dom"] },
      },
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
