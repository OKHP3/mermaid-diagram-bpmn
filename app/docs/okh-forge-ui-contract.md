# OKH Forge UI Contract for BPMN for Mermaid

## 1. Purpose

BPMN for Mermaid is the structural sibling to Mermaid Theme Builder. Both tools are
part of the OverKill Hill P³ studio and consume the same OKH Forge design language.
They share fonts, palette, radius scale, header surface and dark palette. A user arriving at BPMN for Mermaid from Mermaid Theme Builder should
recognize the same studio hand without any visual discontinuity.

---

## 2. Authority Order

The first item wins. A later item may set a token differently only when this app needs it,
and section 3 lists every color where it does. Since 2026-12-31 there is none.

1. **OverKill Hill stylesheet**
   `https://github.com/OKHP3/OverKill-Hill/blob/main/assets/css/theme.css`
   The only place where shared Forge tokens are edited. They sit between the lines
   `@forge-tokens:start` and `@forge-tokens:end`.

2. **Copy of that block**
   `app/src/styles/forge-tokens.css`
   A generated file. `.github/workflows/sync-forge-tokens.yml` copies the block here every Monday, or
   on demand, and opens a pull request when it changed. Never edit it by hand. Mermaid Theme Builder keeps
   the same copy at `src/styles/forge-tokens.css`.

3. **This app's own tokens and styles**
   `app/src/index.css`
   Only the tokens this app adds or sets differently, and utility classes such as `.forge-eyebrow`,
   `.forge-code-panel` and `.forge-grid`. `pnpm run brand:check` fails when it repeats a shared value.

To copy the block by hand, download `theme.css` and run:

```bash
node scripts/sync-forge-tokens.mjs --source path/to/theme.css \
  --target app/src/styles/forge-tokens.css --write
```

Use `--check` in place of `--write` to compare only. The script fails when the block is missing, repeated or damaged.

---

## 3. Non-Negotiable Visual Contract

### Fonts

| Role    | Family            | Weights         |
|---------|-------------------|-----------------|
| Display | Alfa Slab One     | 400             |
| Body    | DM Sans           | 400 500 600 700 |
| Mono    | JetBrains Mono    | 400 500         |

Google Fonts href (exact):
```
https://fonts.googleapis.com/css2?family=Alfa+Slab+One&family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap
```

### Raw Forge Palette

| Token                  | Value     |
|------------------------|-----------|
| `--okh-forge-bg`       | `#f0ebe5` |
| `--okh-forge-paper`    | `#f6f2ee` |
| `--okh-forge-ink`      | `#0f172a` |
| `--okh-forge-teal`     | `#1c3a34` |
| `--okh-forge-rust`     | `#c46a2c` |
| `--okh-forge-amber`    | `#e6a03c` |
| `--okh-forge-code-bg`  | `#0f1f1c` |
| `--okh-forge-code-fg`  | `#d4c9b5` |

### Light Semantic Tokens

These are the shared values in `app/src/styles/forge-tokens.css`. This site uses them unchanged. "Here only" marks a token
for small colored text, set in `app/src/index.css`.

| Token                  | Value         | Shared         |
|------------------------|---------------|----------------|
| `--background`         | `33 18% 94%`  | yes            |
| `--foreground`         | `222 47% 11%` | yes            |
| `--border`             | `30 20% 88%`  | yes            |
| `--card`               | `34 35% 95%`  | yes            |
| `--card-foreground`    | `222 47% 11%` | yes            |
| `--card-border`        | `30 20% 88%`  | yes            |
| `--popover`            | `34 35% 97%`  | yes            |
| `--primary`            | `25 63% 47%`  | yes            |
| `--primary-foreground` | `222 47% 11%` | yes            |
| `--secondary`          | `33 28% 92%`  | yes            |
| `--secondary-foreground` | `222 30% 20%` | yes            |
| `--muted`              | `33 25% 91%`  | yes            |
| `--muted-foreground`   | `220 9% 35%`  | yes            |
| `--accent`             | `25 40% 92%`  | yes            |
| `--accent-foreground`  | `25 63% 35%`  | yes            |
| `--accent-border`      | from `--accent` | yes            |
| `--destructive`        | `0 72% 51%`   | yes            |
| `--input`              | `30 20% 85%`  | yes            |
| `--ring`               | `25 63% 47%`  | yes            |
| `--primary-text`       | `25 63% 35%`  | no, here only  |
| `--destructive-text`   | `0 72% 42%`   | no, here only  |
| `--radius`             | `0.75rem`     | yes            |
| `--forge-grid-size`    | `28px`        | yes            |

### Dark Semantic Tokens

| Token                  | Value         | Shared         |
|------------------------|---------------|----------------|
| `--background`         | `224 30% 8%`  | yes            |
| `--foreground`         | `220 14% 92%` | yes            |
| `--border`             | `224 20% 18%` | yes            |
| `--card`               | `224 25% 11%` | yes            |
| `--card-foreground`    | `220 14% 92%` | yes            |
| `--card-border`        | `224 20% 18%` | yes            |
| `--popover`            | `224 25% 11%` | yes            |
| `--popover-foreground` | `220 14% 92%` | yes            |
| `--primary`            | `25 63% 58%`  | yes            |
| `--primary-foreground` | `222 47% 11%` | yes            |
| `--secondary`          | `224 20% 16%` | yes            |
| `--secondary-foreground` | `220 14% 88%` | yes            |
| `--muted`              | `224 20% 14%` | yes            |
| `--muted-foreground`   | `220 12% 56%` | yes            |
| `--accent`             | `25 25% 18%`  | yes            |
| `--accent-foreground`  | `25 50% 75%`  | yes            |
| `--accent-border`      | from `--accent` | yes            |
| `--destructive`        | `0 72% 58%`   | yes            |
| `--input`              | `224 20% 18%` | yes            |
| `--ring`               | `25 63% 58%`  | yes            |
| `--primary-text`       | `25 63% 58%`  | no, here only  |
| `--destructive-text`   | `0 80% 70%`   | no, here only  |

### Contrast

Small text needs 4.5:1, and shapes, icons and outlines need 3:1 (WCAG 2.2 AA). Brand rust is
3.4:1 on the page background, so it is for shapes, lines and large type. Small rust text uses `--primary-text`,
and text on a rust button is navy (`--primary-foreground`), because white on rust reaches 3.9:1.
`app/e2e/site-accessibility.spec.ts` checks every page in both themes.

### Header Surface

| Role                 | Value                      |
|----------------------|----------------------------|
| Background           | `#1c3a34` (forge teal)     |
| Foreground           | `#e5e7eb`                  |
| Muted text           | `rgba(229, 231, 235, 0.7)` |
| Border               | `rgba(255, 255, 255, 0.07)`|
| Active accent        | `#c46a2c` (forge rust)     |
| App name             | Alfa Slab One, 17 px, `--forge-header-title` (`#e8dcc8`) |
| Icon buttons         | 28 px square, 14 px icon, 6 px radius, 1 px border in `rgba(255, 255, 255, 0.15)` |

The app name is smaller where it would crowd the header: 14 px below 360 px, and 15 px from 768 to 899 px.

### Footer Surface

| Role                 | Value                      |
|----------------------|----------------------------|
| Background           | `--forge-footer-bg` (`#0f1a17`), darker than the header |
| Text                 | `--forge-footer-fg`, DM Sans, 11 px |
| Border               | `--forge-footer-border`    |
| OverKill Hill P³ link | `--okh-forge-amber`       |
| Replit link          | `#ff3c00`, 5.0:1 on the footer |
| Mermaid.ai link      | `#ff3670`, 5.1:1 on the footer |

### Blueprint Grid

Lines of 1 px every `--forge-grid-size` (28 px), in `--forge-grid-light` or `--forge-grid-dark`.

### Radius

Base radius: `0.75rem`. Buttons follow the next section.

### Buttons and selected states

| Role | Value |
|------|-------|
| Main action, everywhere | Rust fill (`--primary`) with navy text (`--primary-foreground`) |
| Other actions | Card fill, 1 px border |
| Buttons where people work: Workbench, intake, transcript sessions | 6 px corners |
| Links that look like buttons on reading pages | Pill |
| Selected view | Rust fill with navy text |
| Selected step or sheet | Rust line below |
| Light and dark button | Shows the theme in use: a sun in light, a moon in dark |

Teal is for the header and for quiet marks, such as the line beside a note. It isn't an action color.

### Diagram colors

Diagram colors are not part of this contract. In a Mermaid host they come from the host's Mermaid
theme. On this site they come from the semantic tokens above.

---

## 4. What May Differ

BPMN for Mermaid may differ from Mermaid Theme Builder in:

- App icon and favicon
- `process-map` DSL badge in the header
- DSL syntax examples and diagram fixtures
- Process-modeling vocabulary and reference pages
- Spec pages, DSL reference, and roadmap content
- Agent Skills browser (if present)
- Playground-first workflow and dual-pane editor layout
- Deployment URL and domain

---

## 5. What May Not Differ

BPMN for Mermaid may not differ from Mermaid Theme Builder in:

- Base font families (Alfa Slab One / DM Sans / JetBrains Mono)
- Raw Forge palette values (`--okh-forge-*`)
- Base semantic token palette (light and dark)
- Header color (`#1c3a34` background, `#e5e7eb` foreground)
- Radius scale (`0.75rem` base)
- Dark-mode hue family (slate-blue 224, not olive 88)
- Primary accent (`#c46a2c` rust-orange)
- Blueprint grid motif
- Code panel treatment (`--okh-forge-code-bg` / `--okh-forge-code-fg`)
- Card treatment and shadow scale
- Footer treatment
- Button corners and action color (section 3, Buttons and selected states)
- Default first-load mode (light when no stored preference)

---

## 6. Iframe Boundary

The parent OverKill Hill website (`overkillhill.com`) cannot style this app through the
iframe boundary. CSS variables, custom properties, and stylesheets do not cross iframe
origins. The app must carry its own complete local token copy in
`app/src/styles/forge-tokens.css` and apply all Forge styles independently. Do not rely on
the parent page for any visual contract item.

---

## 7. Drift Test

Run these checks before any release or after any token or layout change:

```bash
# Forbidden font remnants
grep -r 'Fraunces' app/src/
grep -r "family=Inter" app/index.html

# Forbidden color remnants
grep -r '#1890ff' app/src/
grep -r '#1c2118' app/src/

# Forbidden dark hue remnants
grep -r '88 18% 9%' app/src/

# Forbidden radius remnant
grep -r '^  --radius: 0\.5rem' app/src/

# Font load: must include Alfa Slab One, DM Sans, JetBrains Mono
grep 'Alfa+Slab+One' app/index.html

# First-load theme behavior: must default to light
# Check: useDarkMode() or equivalent reads localStorage and uses dark only if stored
grep -rn 'prefers-color-scheme\|matchMedia' app/src/
```

Visual check: open BPMN for Mermaid and Mermaid Theme Builder side by side in a fresh
private window. The header, body background, card surfaces, fonts, and dark-mode palette
should be visually indistinguishable at the token level.

---

## 8. Brand Firewall

This project has no affiliation with any employer, client, or commercial organization.

- No employer content or references, client names, or employer color examples
- No examples drawn from professional or client work
- All BPMN process examples are generic or openly published standards examples

Any contribution must pass this firewall before merging.
