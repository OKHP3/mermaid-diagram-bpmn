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

The build is fully static — no environment variables, no secrets, no runtime configuration.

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

The Vite build uses `base: '/mermaid-diagram-bpmn/'` to match the GitHub Pages subpath.

The workflow runs release gates, typecheck, tests and content checks before it deploys. See the workflow file for the current list.

### Replit Deployments (development)

The app runs on Replit via its web workflow on the port assigned by the `PORT` environment variable.

Development workflow:
```bash
# Handled by Replit workflow — do not run manually
pnpm --filter @workspace/mermaid-diagram-bpmn run dev
```

### Manual / self-hosted

1. Run `pnpm --filter @workspace/mermaid-diagram-bpmn run build` to generate `dist/`
2. Upload the contents of `dist/` to your hosting provider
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

- Version 0.1.1 is on npm. It uses the earlier Mermaid API. It installs next to Mermaid 13 without a
  warning and then fails with `plugin.parse is not a function`.
- Version 0.2.0 is a source candidate for `mermaid@13.0.0`. It is not yet published. It adds lazy,
  script-tag and editor entries; see the [package guide](../../lib/bpmn-plugin/README.md).

The 0.2.0 plugin is registered like this:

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
| npm package | `@okhp3/mermaid-diagram-bpmn` | Manual publish | 0.1.1 published (fails on Mermaid 13); 0.2.0 not yet published |
