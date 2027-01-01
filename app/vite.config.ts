import { build, defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { PAGES, pageFile, pageHtml } from "./scripts/page-previews.mjs";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

/** The plugin and its folding extension, as files that a page can load without a bundler. */
const browserModules: Record<string, () => ReturnType<typeof build>> = {
  "bpmn-plugin.mjs": () => build({
    configFile: path.resolve(import.meta.dirname, "../lib/bpmn-plugin/vite.config.ts"),
    logLevel: "warn",
    build: { write: false },
  }),
  "bpmn-folding.mjs": () => build({
    configFile: false,
    logLevel: "warn",
    build: {
      write: false,
      lib: { entry: path.resolve(import.meta.dirname, "../lib/bpmn-plugin/src/folding.ts"), formats: ["es"], fileName: () => "index.mjs" },
    },
  }),
};

async function buildBrowserModule(name: string): Promise<string> {
  const result = await browserModules[name]();
  const bundle = (Array.isArray(result) ? result : [result]).find(
    (output) => "output" in output && output.output.some((file) => file.fileName === "index.mjs"),
  );
  if (bundle && "output" in bundle && bundle.output.length === 1) {
    const [entry] = bundle.output;
    if (entry.type === "chunk" && entry.isEntry && !entry.imports.length && !entry.dynamicImports.length) {
      return entry.code;
    }
  }
  throw new Error(`Expected one self-contained ES module for ${name}`);
}

function browserPluginAsset(): Plugin {
  return {
    name: "bpmn-browser-plugin-asset",
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const pathname = request.url?.split("?")[0];
        const name = Object.keys(browserModules).find((file) => pathname === `${server.config.base}${file}`);
        if (!name || !["GET", "HEAD"].includes(request.method ?? "")) {
          next();
          return;
        }

        try {
          const source = await buildBrowserModule(name);
          response.setHeader("Content-Type", "application/javascript; charset=utf-8");
          response.setHeader("Cache-Control", "no-store");
          response.end(source);
        } catch (error) {
          next(error);
        }
      });
    },
    async generateBundle() {
      for (const fileName of Object.keys(browserModules)) {
        this.emitFile({ type: "asset", fileName, source: await buildBrowserModule(fileName) });
      }
    },
  };
}

/** An HTML file for every fixed route and every skill page. The reason is in scripts/page-previews.mjs. */
function pagePreviews(): Plugin {
  return {
    name: "bpmn-page-previews",
    apply: "build",
    enforce: "post",
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const index = bundle["index.html"];
        if (index?.type !== "asset") throw new Error("Expected index.html in the build");
        for (const page of PAGES) {
          this.emitFile({ type: "asset", fileName: pageFile(page.route), source: pageHtml(String(index.source), page) });
        }
      },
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
      pagePreviews(),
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
