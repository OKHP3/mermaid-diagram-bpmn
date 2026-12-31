# Deployment — BPMN for Mermaid

**Project:** BPMN for Mermaid (`mermaid-diagram-bpmn`)
**Owner:** OverKill Hill P³ / Jamie Hill
**Architecture:** Fully static — no backend, no server-side logic, no runtime configuration

---

## Architecture overview

BPMN for Mermaid is a fully static single-page application. All parsing, layout, and SVG rendering happens in the browser. There is no backend, no API, no database, and no server-side rendering.

The application can be deployed to any static hosting service that supports:
- Single-page app (SPA) routing with a fallback to `index.html`
- HTTPS

---

## Build

```bash
# From repo root
pnpm --filter @workspace/mermaid-diagram-bpmn run build
```

Output is emitted to `app/dist/public/`.

The build is fully static. It needs no secrets and no runtime configuration. `BASE_PATH` sets the folder it is served from, and is `/` when left out.

To verify before deploy:

```bash
pnpm --filter @workspace/mermaid-diagram-bpmn run test
pnpm --filter @workspace/mermaid-diagram-bpmn run typecheck
```

Both must pass before deploying.

---

## Deployment targets

### GitHub Pages (current public demo)

The app is deployed automatically to GitHub Pages on every push to `main` via `.github/workflows/deploy-gh-pages.yml`.

**Live URL:** `https://okhp3.github.io/mermaid-diagram-bpmn`

The workflow sets `BASE_PATH=/mermaid-diagram-bpmn/` to match the GitHub Pages subpath.

The workflow runs release gates, typecheck, tests and content checks before it deploys. See the workflow file for the current list.

### Replit Deployments (development)

The app runs on Replit via its web workflow on the port assigned by the `PORT` environment variable.

Development workflow:
```bash
# Handled by Replit workflow — do not run manually
pnpm --filter @workspace/mermaid-diagram-bpmn run dev
```

### Manual / self-hosted

1. Run `pnpm --filter @workspace/mermaid-diagram-bpmn run build` to generate `app/dist/public/`. For a site in a subfolder, set `BASE_PATH` first, for example `BASE_PATH=/mermaid-diagram-bpmn/`
2. Upload the contents of `app/dist/public/` to your hosting provider
3. Configure your server to serve `index.html` for all paths (SPA fallback)

Example nginx config:
```nginx
location /mermaid-diagram-bpmn/ {
  try_files $uri $uri/ /mermaid-diagram-bpmn/index.html;
}
```

---

## GitHub Actions workflow

`.github/workflows/deploy-gh-pages.yml` is the source of truth for the steps. Publishing to npm is a
separate workflow, `.github/workflows/publish-npm.yml`. It starts when the owner publishes a GitHub Release.

---

## npm package

The package source is `lib/bpmn-plugin/`, published as `@okhp3/mermaid-diagram-bpmn`.

- Version 0.4.1 is for Mermaid 13. It has lazy, script-tag and editor entries; see the
  [package guide](../../lib/bpmn-plugin/README.md).
- Use version 0.1.1 only with Mermaid 12.4.1 or earlier. Its declared peer range (`>=10.0.0`)
  allows Mermaid 13, but the plugin uses the earlier API. If rendering fails with
  `plugin.parse is not a function` on Mermaid 13, install plugin 0.4.1.

The 0.4.1 plugin is registered like this:

```ts
import mermaid from 'mermaid';
import { bpmnPlugin } from '@okhp3/mermaid-diagram-bpmn';

mermaid.registerPlugins([bpmnPlugin]);
```

See [the release checklist](./release-checklist.md) before any publish.

---

## Environments

| Environment | URL | Trigger | Status |
|---|---|---|---|
| Development | Replit preview pane | Manual workflow start | Active |
| Public demo | `okhp3.github.io/mermaid-diagram-bpmn` | Push to main | Active |
| npm package | `@okhp3/mermaid-diagram-bpmn` | GitHub Release | 0.4.1 published. 0.1.1 fails on Mermaid 13 |
