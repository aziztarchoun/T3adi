import basicSsl from "@vitejs/plugin-basic-ssl";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(() => {
  const useHttps =
    process.env.VITE_HTTPS === "true" || process.env.HTTPS === "true";

  return {
    // GitHub Pages serves the site from a sub-path.
    base: process.env.VITE_BASE_PATH ?? "/",
    envDir: "../..",
    // maplibre-gl loads its worker from a bundled URL; pre-bundling breaks
    // that worker resolution in dev.
    optimizeDeps: { exclude: ["maplibre-gl"] },
    plugins: [
      react(),
      ...(useHttps ? [basicSsl()] : []),
      VitePWA({
        registerType: "autoUpdate",
        // globPatterns already covers the icons. Listing them twice with
        // different revisions makes Workbox throw, which disables all caching.
        includeManifestIcons: false,
        // Precache all built assets including marker PNGs and brand SVGs
        workbox: {
          globPatterns: [
            "**/*.{js,mjs,css,html,ico,png,svg,woff2,webmanifest}",
          ],
          // Only Vite's hashed bundles are safe to cache by name. Icons, markers
          // and the map worker keep their names, so they need a content revision.
          dontCacheBustURLsMatching: /-[\w-]{8}\.(js|css)$/,
          // The API shares the site's address: opening one of its links must not
          // show the app instead.
          navigateFallbackDenylist: [/^\/(api|uploads)\//],
          // MapLibre requests its worker with ?v=<version>.
          ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^v$/],
          runtimeCaching: [
            // Map tiles — CacheFirst, 30-day expiry, up to 1 000 tiles
            {
              urlPattern:
                /^https:\/\/(api\.maptiler\.com|tiles\.openfreemap\.org)\//i,
              handler: "CacheFirst",
              options: {
                cacheName: "map-tiles",
                expiration: {
                  maxEntries: 1000,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            // Reports list — NetworkFirst, 1-hour cache, 5 s network timeout.
            // A function, because Workbox only matches a RegExp against another
            // origin from the start of the URL, and the API is on its own
            // domain in production. Moderation responses must not be cached.
            {
              urlPattern: ({ url }) => url.pathname.endsWith("/api/reports"),
              handler: "NetworkFirst",
              options: {
                // Renamed when the shape of a report changes.
                cacheName: "api-cache-3",
                expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 },
                networkTimeoutSeconds: 5,
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            // Google Fonts — CacheFirst, 1-year expiry
            {
              urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//i,
              handler: "CacheFirst",
              options: {
                cacheName: "google-fonts",
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        // Manifest is generated here so start_url / scope inherit the base URL
        manifest: {
          name: "T3adi? — Carte communautaire",
          short_name: "T3adi?",
          description: "Carte communautaire des routes dangereuses en Tunisie.",
          theme_color: "#0F283C",
          background_color: "#F8F8F6",
          display: "standalone",
          orientation: "portrait",
          lang: "fr",
          icons: [
            {
              src: "assets/icons/icon-192.png",
              sizes: "192x192",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "assets/icons/icon.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "assets/icons/maskable.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "maskable",
            },
          ],
        },
      }),
    ],
    server: {
      host: "0.0.0.0",
      port: 5173,
      https: useHttps ? {} : undefined,
      proxy: {
        "/api": "http://localhost:4000",
        "/uploads": "http://localhost:4000",
      },
    },
  };
});
