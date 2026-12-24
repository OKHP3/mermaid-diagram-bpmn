# OKH Forge UI Contract for BPMN for Mermaid

## 1. Purpose

BPMN for Mermaid is the structural sibling to Mermaid Theme Builder. Both tools are
part of the OverKill Hill P³ studio and consume the same OKH Forge design language.
They share fonts, palette, radius scale, header surface and dark palette. A user arriving at BPMN for Mermaid from Mermaid Theme Builder should
recognize the same studio hand without any visual discontinuity.

---

## 2. Authority Order

Token decisions resolve in this order. A lower-level definition overrides only when
a specific BPMN-product concern requires it, never for general divergence.

1. **OverKill-Hill canonical stylesheet**
   `https://github.com/OKHP3/OverKill-Hill/blob/main/assets/css/theme.css`
   Authoritative source for the raw OKH Forge palette and brand identity.

2. **Mermaid Theme Builder token file**
   `https://github.com/OKHP3/mermaid-theme-builder/blob/main/src/styles/forge-tokens.css`
   Shared Forge token layer consumed by both sibling Mermaid tools.

3. **BPMN local copy**
   `app/src/styles/forge-tokens.css`
   Path-adopted local copy of the sibling token file. Do not invent BPMN-specific
   raw palette values here. Keep it in sync with the sibling.

4. **Local component styles**
   `app/src/index.css` and component CSS.
   Maps Forge raw vars into Tailwind semantic tokens; contains BPMN-specific utility
   classes such as `.forge-eyebrow`, `.forge-code-panel`, `.forge-grid`.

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

"This site" is `app/src/index.css`. "Theme Builder" is its `src/styles/forge-tokens.css` at `3b1a819`,
read on 2026-12-23. The two have drifted apart in several values. Bring them together in one
change to both projects, and keep the contrast ratios below.

| Token                  | This site     | Theme Builder |
|------------------------|---------------|---------------|
| `--background`         | `33 18% 94%`  | same          |
| `--foreground`         | `222 47% 11%` | same          |
| `--border`             | `38 28% 80%`  | `30 20% 88%`  |
| `--card`               | `34 35% 95%`  | same          |
| `--card-foreground`    | `222 47% 11%` | same          |
| `--card-border`        | `38 28% 80%`  | `30 20% 88%`  |
| `--popover`            | `34 35% 95%`  | `34 35% 97%`  |
| `--primary`            | `25 62% 47%`  | `25 63% 47%`  |
| `--primary-foreground` | `222 47% 11%` | same          |
| `--secondary`          | `38 22% 88%`  | `33 28% 92%`  |
| `--muted`              | `38 20% 89%`  | `33 25% 91%`  |
| `--muted-foreground`   | `33 18% 35%`  | `220 9% 35%`  |
| `--accent`             | `36 70% 91%`  | `25 40% 92%`  |
| `--accent-foreground`  | `19 60% 22%`  | `25 63% 35%`  |
| `--destructive`        | `0 78% 55%`   | `0 72% 51%`   |
| `--input`              | `38 28% 80%`  | `30 20% 85%`  |
| `--ring`               | `25 62% 47%`  | `25 63% 47%`  |
| `--primary-text`       | `25 63% 35%`  | none          |
| `--destructive-text`   | `0 72% 42%`   | none          |
| `--radius`             | `0.75rem`     | same          |

### Dark Semantic Tokens

| Token                  | This site     | Theme Builder |
|------------------------|---------------|---------------|
| `--background`         | `224 30% 8%`  | same          |
| `--foreground`         | `220 14% 92%` | same          |
| `--border`             | `224 20% 18%` | same          |
| `--card`               | `224 25% 11%` | same          |
| `--card-foreground`    | `220 14% 92%` | same          |
| `--card-border`        | `224 20% 18%` | same          |
| `--popover`            | `224 25% 11%` | same          |
| `--popover-foreground` | `220 14% 92%` | same          |
| `--primary`            | `25 63% 58%`  | same          |
| `--primary-foreground` | `222 47% 11%` | same          |
| `--secondary`          | `224 20% 15%` | `224 20% 16%` |
| `--muted`              | `224 20% 14%` | same          |
| `--muted-foreground`   | `220 10% 56%` | `220 12% 56%` |
| `--accent`             | `224 20% 18%` | `25 25% 18%`  |
| `--accent-foreground`  | `25 63% 70%`  | `25 50% 75%`  |
| `--destructive`        | `0 62% 45%`   | `0 72% 58%`   |
| `--input`              | `224 20% 18%` | same          |
| `--ring`               | `25 63% 58%`  | same          |
| `--primary-text`       | `25 63% 58%`  | none          |
| `--destructive-text`   | `0 80% 70%`   | none          |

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

### Radius

Base radius: `0.75rem`. Pill buttons may use `rounded-full`.

### Diagram colors

Diagram colors are not part of this contract. In a Mermaid host they come from the host's Mermaid
theme. On this site they come from the semantic tokens above.

---

## 4. What May Differ

BPMN for Mermaid may differ from Mermaid Theme Builder in:

- App icon and favicon
- `bpmn-beta` DSL badge in the header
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
- Default first-load mode (light when no stored preference)

---

## 6. Iframe Boundary

The parent OverKill Hill website (`overkillhill.com`) cannot style this app through the
iframe boundary. CSS variables, custom properties, and stylesheets do not cross iframe
origins. The app must carry its own complete local token copy in
`src/styles/forge-tokens.css` and apply all Forge styles independently. Do not rely on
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
grep -n 'prefers-color-scheme\|matchMedia' app/src/
```

Visual check: open BPMN for Mermaid and Mermaid Theme Builder side by side in a fresh
private window. The header, body background, card surfaces, fonts, and dark-mode palette
should be visually indistinguishable at the token level.

---

## 8. Brand Firewall

This project has no affiliation with any employer, client, or commercial organization.

- No BFS content
- No Builders FirstSource content
- No employer references, client names, or employer color examples
- No examples drawn from professional or client work
- All BPMN process examples are generic or openly published standards examples

Any contribution must pass this firewall before merging.
