import { build, defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

const browserPluginFile = "bpmn-plugin.mjs";

async function buildBrowserPlugin(): Promise<string> {
  const result = await build({
    configFile: path.resolve(import.meta.dirname, "../lib/bpmn-plugin/vite.config.ts"),
    logLevel: "warn",
    build: { write: false },
  });
  const bundle = (Array.isArray(result) ? result : [result]).find(
    (output) => "output" in output && output.output.some((file) => file.fileName === "index.mjs"),
  );
  if (bundle && "output" in bundle && bundle.output.length === 1) {
    const [entry] = bundle.output;
    if (entry.type === "chunk" && entry.isEntry && !entry.imports.length && !entry.dynamicImports.length) {
      return entry.code;
    }
  }
  throw new Error("Expected one self-contained BPMN plugin ES module");
}

function browserPluginAsset(): Plugin {
  return {
    name: "bpmn-browser-plugin-asset",
    configureServer(server) {
      const modulePath = `${server.config.base}${browserPluginFile}`;
      server.middlewares.use(async (request, response, next) => {
        if (request.url?.split("?")[0] !== modulePath || !["GET", "HEAD"].includes(request.method ?? "")) {
          next();
          return;
        }

        try {
          const source = await buildBrowserPlugin();
          response.setHeader("Content-Type", "application/javascript; charset=utf-8");
          response.setHeader("Cache-Control", "no-store");
          response.end(source);
        } catch (error) {
          next(error);
        }
      });
    },
    async generateBundle() {
      this.emitFile({ type: "asset", fileName: browserPluginFile, source: await buildBrowserPlugin() });
    },
  };
}

export default defineConfig(async ({ command }) => {
  // PORT is only used for the dev server; fall back to 3000 if not set (e.g. during CI builds).
  const port = Number(process.env.PORT || "3000");

  // BASE_PATH defaults to "/" — GitHub Pages CI sets it to "/mermaid-diagram-bpmn/"
  const basePath = process.env.BASE_PATH || "/";

  const replitPlugins =
    command === "serve" &&
    process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, ".."),
            }),
          ),
          await import("@replit/vite-plugin-dev-banner").then((m) =>
            m.devBanner(),
          ),
        ]
      : [];

  return {
    base: basePath,
    plugins: [
      react(),
      tailwindcss(),
      ...(command === "serve" ? [runtimeErrorOverlay()] : []),
      ...replitPlugins,
      browserPluginAsset(),
      {
        name: "mermaid-bundled-license-notices",
        apply: "build",
        generateBundle() {
          const appRequire = createRequire(import.meta.url);
          const manifestPath = appRequire.resolve("mermaid/package.json");
          const directory = path.dirname(manifestPath);
          const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
          const notices = [
            `mermaid@${manifest.version} | https://github.com/mermaid-js/mermaid`,
            readFileSync(path.join(directory, "LICENSE"), "utf8"),
            readFileSync(path.join(directory, "THIRD_PARTY_NOTICES"), "utf8"),
          ];
          this.emitFile({ type: "asset", fileName: "third-party-notices.txt", source: notices.join("\n") });
        },
      },
    ],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "src"),
        "@assets": path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
      },
      dedupe: ["react", "react-dom"],
    },
    root: path.resolve(import.meta.dirname),
    build: {
      outDir: path.resolve(import.meta.dirname, "dist/public"),
      emptyOutDir: true,
      manifest: true,
    },
    // Mermaid is intentionally lazy in production. Pre-optimizing it only for
    // the Vite dev server prevents the preview proxy from timing out while it
    // first transforms this large dependency after opening the Host Demo route.
    optimizeDeps: {
      include: ["mermaid/slim"],
    },
    server: {
      port,
      strictPort: true,
      host: "0.0.0.0",
      allowedHosts: true,
      fs: {
        strict: true,
      },
    },
    preview: {
      port,
      host: "0.0.0.0",
      allowedHosts: true,
    },
  };
});
