# OKH Forge UI System v0.1.0

Design system shared across all OverKill Hill P³ companion apps.

## What it is

The Forge UI System is a thin, opinionated design layer built on top of Tailwind CSS v4.
It provides a canonical token set and a small collection of utility classes that make
every OKH P³ app — Mermaid BPMN, and any future tools — feel like they come from the
same workbench.

It is not a component library. It is a vocabulary of tokens and class names that sit
between raw Tailwind utilities and app-specific layouts.

---

## Files

| File | Role |
|------|------|
| `src/styles/forge-tokens.css` | Shared design tokens, copied from OverKill Hill's `theme.css`. Generated, so never edit it by hand |
| `src/index.css` | Tokens this app adds or sets differently, and the forge-* utility classes |
| `src/components/Layout.tsx` | Structural shell: forge-header, forge-main, forge-footer |
| `src/pages/*.tsx` | Consumers of forge-* classes; no one-off color values |

---

## Brand primitives

Defined in `:root` inside `src/styles/forge-tokens.css`. These are raw hex values that describe the
OKH Forge brand palette. Do not scatter these hex values across component files — always
reference via CSS variable.

```css
--okh-forge-bg:      #f0ebe5;   /* warm field — page background   */
--okh-forge-paper:   #f6f2ee;   /* warm paper — card surface      */
--okh-forge-ink:     #0f172a;   /* deep ink — body text           */
--okh-forge-teal:    #1c3a34;   /* forge teal — structural accent */
--okh-forge-rust:    #c46a2c;   /* rust-orange — primary action   */
--okh-forge-amber:   #e6a03c;   /* amber — secondary accent       */
--okh-forge-code-bg: #0f1f1c;   /* dark workbench — code panels   */
--okh-forge-code-fg: #d4c9b5;   /* warm parchment — code text     */
```

**To change a value:** edit the `@forge-tokens` block in OverKill Hill's `theme.css`. The sync brings it here.
**Do not change:** the variable names themselves — other CSS rules reference them.

---

## Header tokens

The OKH header is always dark, regardless of light/dark page theme.

```css
--okh-header-bg:     var(--forge-header-bg);     /* #1c3a34, forge teal */
--okh-header-text:   var(--forge-header-fg);     /* #e5e7eb, near-white */
--okh-header-muted:  rgba(229, 231, 235, 0.7);   /* 5:1 on the header  */
--okh-header-border: var(--forge-header-border);
--okh-header-active: var(--okh-forge-rust);
--okh-header-hover:  rgba(255, 255, 255, 0.07);
```

---

## Semantic tokens

Theme-responsive HSL values wired into Tailwind via `@theme inline`.
Defined for light mode in `:root` and overridden for dark mode in `.dark`.

| Token | Purpose |
|-------|---------|
| `--background` | Page body background |
| `--foreground` | Default body text |
| `--card` / `--card-foreground` | Card surface and text |
| `--border` | Default border color |
| `--muted` / `--muted-foreground` | Muted surfaces and text |
| `--primary` / `--primary-foreground` | Primary action (rust-orange) |
| `--accent` / `--accent-foreground` | Light rust tint accent |
| `--ring` | Focus ring color |

---

## Canonical utility classes

### Layout

| Class | Use |
|-------|-----|
| `.forge-shell` | Top-level page wrapper (`min-h-screen flex flex-col`) |
| `.forge-header` | Sticky always-dark header surface |
| `.forge-main` | Flex-1 main content area |
| `.forge-footer` | Always-dark footer surface, darker than the header, 11 px text |
| `.forge-grid` | Blueprint grid background texture |
| `.diagram-grid` | Dot grid for diagram preview panels |

### Navigation & header interactive elements

| Class | Use |
|-------|-----|
| `.forge-brand-title` | Header logo title span ("BPMN for Mermaid"): Alfa Slab One, 17 px, warm cream |
| `.forge-brand-badge` | Header `process-map` code badge — muted color, subtle white-tinted background |
| `.forge-footer-slug` | Plain footer text, muted |
| `.forge-footer-brand` | OverKill Hill P³ footer link: amber, underlined on hover |
| `.forge-footer-replit`, `.forge-footer-mermaid` | Footer links in each brand's own color, underlined on hover |
| `.forge-nav-link` | Desktop nav link — muted at rest, header-text + hover-bg on hover |
| `.forge-nav-link--active` | Desktop active route — header-text color, hover-bg, semibold |
| `.forge-nav-active-indicator` | Active-route underline `<span>` — rust-orange bar below active link |
| `.forge-icon-btn` | Header icon button (GitHub, theme toggle, menu): 28 px with a thin border, muted at rest, brighter on hover |
| `.forge-mobile-nav-link` | Mobile menu link — header-text at rest, transparent background |
| `.forge-mobile-nav-link--active` | Mobile active route — rust-orange color, semibold, tinted background |
| `.forge-footer-link` | Mobile-menu GitHub link — muted at rest, header-text on hover |

### Content

| Class | Use |
|-------|-----|
| `.forge-card` | Standard content card (border + rounded + padding + shadow) |
| `.forge-card-title` | Section title inside a card |
| `.forge-eyebrow` | Small-caps mono label above headings |
| `.forge-callout` | Rust left-border emphasis block |
| `.forge-status-pill` | Inline status badge base |

### Code surfaces

| Class | Use |
|-------|-----|
| `.forge-code-panel` | Dark code/editor textarea background |
| `.forge-code-panel-tab` | Dark tab bar above a code panel |

### Buttons

| Class | Use |
|-------|-----|
| `.forge-btn-primary` | Rust-orange filled pill — primary CTA |
| `.forge-btn-outline` | Warm-paper bordered pill — secondary action |
| `.forge-btn-accent` | Rust-tinted subtle button |

### Tabs

| Class | Use |
|-------|-----|
| `.forge-tabs` | Horizontal tab row container |
| `.forge-tab` | Inactive tab pill |
| `.forge-tab-active` | Active tab pill (primary color) |
| `.forge-layer-tab-active` | Active tab pill using `--layer-color` CSS var |

### Section navigation

| Class | Use |
|-------|-----|
| `.forge-section-tab` | Sticky in-page nav tab — muted at rest |
| `.forge-section-tab--active` | Active state — primary color + 2px underline |

### Playground code surfaces

| Class | Use |
|-------|-----|
| `.forge-experimental-notice` | Amber tinted banner above experimental examples |
| `.forge-parse-error-text` | Rust/coral error text (parse indicator) |
| `.forge-parse-error-bar` | Dark error detail bar below the code panel |

### Pipeline table

| Class | Use |
|-------|-----|
| `.forge-pipeline-end` | Muted "Pipeline end" badge (terminal node indicator) |

### Layer-color dynamic classes

These classes read `--layer-color` from a CSS custom property. Set it inline on the
element or a containing ancestor: `style={{ "--layer-color": layerColor } as CSSProperties}`.

| Class | Use |
|-------|-----|
| `.forge-layer-dot` | Small circle indicator filled with layer color |
| `.forge-layer-badge` | Tinted bg (13%) + layer color text — most common badge |
| `.forge-layer-badge--soft` | Tinted bg (10%) + border (21%) + layer color text |
| `.forge-layer-badge--filled` | Solid layer color bg + white text (CORE badge, pipeline highlight) |
| `.forge-layer-badge--outlined` | Dashed border (35%) + layer color text (EXTENSION badge) |
| `.forge-layer-border-top` | 4px top border in layer color (SkillDetail header accent) |
| `.forge-layer-border-left` | 3px left border in layer color (mobile card accent) |
| `.forge-layer-text` | Text colored with layer color |

---

## Deprecated aliases

The following old class names still work via CSS aliases, but should not be used in new code.

| Old name | New canonical name |
|----------|--------------------|
| `.btn-forge` | `.forge-btn-primary` |
| `.btn-forge-outline` | `.forge-btn-outline` |
| `.code-panel` | `.forge-code-panel` |
| `.code-panel-tab` | `.forge-code-panel-tab` |

---

## Keeping sibling apps visually aligned

When building a new OKH P³ companion app:

1. Copy `scripts/sync-forge-tokens.mjs`, its test and `.github/workflows/sync-forge-tokens.yml`, set `LOCAL_PATH`, and import the token file after Tailwind.
2. Do not change brand primitive values — change only app-specific accent layers on top.
3. Use `.forge-header` / `.forge-main` / `.forge-footer` for the shell.
4. Use `.forge-btn-primary` and `.forge-btn-outline` for all CTAs.
5. Use `.forge-code-panel` and `.forge-code-panel-tab` for any code/editor surfaces.
6. Use the same three fonts: DM Sans (body/UI), Alfa Slab One (display headings), JetBrains Mono (code/DSL).
7. Keep the header always-dark — do not make it theme-responsive.

The goal is that a user who switches between OKH apps should recognize the same
workbench aesthetic without the apps looking identical.

---

## Sibling design contract

The following rules govern all apps that share the OKH Forge foundation.

### Fixed — do not override

| Item | Rule |
|------|------|
| Brand primitive tokens (`--okh-forge-*`) | Values are locked across all sibling apps. Do not override or replace them with app-specific hex values. |
| Header and footer surfaces | Always dark. The header uses `--okh-header-bg`, the footer the darker `--forge-footer-bg`. Never made theme-responsive. |
| Primary typefaces | DM Sans (body/UI), Alfa Slab One (display headings), JetBrains Mono (code/DSL). No other primary typeface families. |
| Shell class names | `.forge-shell`, `.forge-header`, `.forge-main`, `.forge-footer` — always present, always in this structure. |

### Variable — may differ per app

| Item | Rule |
|------|------|
| Semantic HSL tokens (`--background`, `--primary`, etc.) | May be tuned per app's domain emphasis within the Forge palette range. |
| Content sections and page structure | Each app determines its own pages and information architecture. |
| Domain-specific utility classes | Apps may add their own `forge-*` classes for domain surfaces (e.g. `.diagram-grid`). |
| Accent emphasis | The amber/rust split may be weighted differently per app. |

### Sibling relationships

| App | Role |
|-----|------|
| **BPMN for Mermaid** (`mermaid-diagram-bpmn`) | Structural/specification sibling — process notation tooling, contributor prototype. |
| **Mermaid Theme Builder** | Visual/configuration sibling — same forge foundation, theming domain register. |

Both apps share the same brand primitives, shell classes, and typeface stack. They are designed to feel like products from the same workbench while serving distinct user goals.
