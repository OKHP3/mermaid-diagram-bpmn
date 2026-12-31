import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { EXPORT_THEME, LIGHT_THEME, getStyles, type BpmnThemeOptions } from '../bpmn-styles';

// Concrete theme used across structural tests so changes to LIGHT_THEME
// (which uses CSS custom properties) don't break assertion matching.
const CONCRETE_THEME: BpmnThemeOptions = {
  lineColor:    '#aabbcc',
  mainBkg:      '#111111',
  nodeBorder:   '#222222',
  clusterBkg:   '#333333',
  clusterBorder: '#777777',
  textColor:    '#444444',
  primaryColor: '#555555',
};

// ── Class-name presence ───────────────────────────────────────────────────────

describe('getStyles — required class names', () => {
  const css = getStyles(CONCRETE_THEME);

  const REQUIRED_CLASSES = [
    '.bpmn-event',
    '.bpmn-event-end',
    '.bpmn-task',
    '.bpmn-task-hover',
    '.bpmn-task-accent',
    '.bpmn-call',
    '.bpmn-frame',
    '.bpmn-group',
    '.bpmn-event-inner',
    '.bpmn-event-waiting',
    '.bpmn-marker',
    '.bpmn-marker-filled',
    '.bpmn-data',
    '.bpmn-annotation',
    '.bpmn-message-start',
    '.bpmn-condition',
    '.bpmn-text-outer',
    '.bpmn-gateway',
    '.bpmn-gateway-marker',
    '.bpmn-gateway-or-marker',
    '.bpmn-pool',
    '.bpmn-pool-header',
    '.bpmn-lane',
    '.bpmn-flow-sequence',
    '.bpmn-flow-conditional',
    '.bpmn-flow-default',
    '.bpmn-flow-message',
    '.bpmn-flow-association',
    '.bpmn-arrow',
    '.bpmn-arrow-open',
    '.bpmn-slash',
    '.bpmn-text',
    '.bpmn-text-muted',
    '.bpmn-text-label',
  ];

  for (const cls of REQUIRED_CLASSES) {
    it(`contains ${cls}`, () => {
      expect(css).toContain(cls);
    });
  }
});

// ── Theme value interpolation ─────────────────────────────────────────────────

describe('getStyles — color values are applied', () => {
  const css = getStyles(CONCRETE_THEME);

  it('uses lineColor for flow strokes', () => {
    // .bpmn-flow-sequence { stroke: <lineColor> ... }
    expect(css).toContain(`stroke: ${CONCRETE_THEME.lineColor}`);
  });

  it('uses mainBkg for task and event fill', () => {
    // .bpmn-task { fill: <mainBkg> ... }
    expect(css).toContain(`fill: ${CONCRETE_THEME.mainBkg}`);
  });

  it('uses nodeBorder for tasks and clusterBorder for pools', () => {
    expect(css).toContain(`.bpmn-task { fill: ${CONCRETE_THEME.mainBkg}; stroke: ${CONCRETE_THEME.nodeBorder}`);
    expect(css).toContain(`.bpmn-pool { fill: none; stroke: ${CONCRETE_THEME.clusterBorder}`);
  });

  it('uses clusterBkg for pool-header and lane-header fill', () => {
    expect(css).toContain(`fill: ${CONCRETE_THEME.clusterBkg}`);
  });

  it('uses textColor for text fill', () => {
    expect(css).toContain(`fill: ${CONCRETE_THEME.textColor}`);
  });

  it('uses primaryColor for end event and hover styles', () => {
    expect(css).toContain(`fill: ${CONCRETE_THEME.primaryColor}`);
  });
});

// ── Color isolation — one theme does not bleed into another ──────────────────

describe('getStyles — themes are independent', () => {
  it('distinct themes produce distinct output', () => {
    const a = getStyles({ ...CONCRETE_THEME, primaryColor: '#ff0000' });
    const b = getStyles({ ...CONCRETE_THEME, primaryColor: '#00ff00' });
    expect(a).not.toBe(b);
    expect(a).toContain('#ff0000');
    expect(a).not.toContain('#00ff00');
    expect(b).toContain('#00ff00');
    expect(b).not.toContain('#ff0000');
  });
});

// ── LIGHT_THEME — structural sanity ──────────────────────────────────────────

describe('getStyles with LIGHT_THEME', () => {
  const css = getStyles(LIGHT_THEME);

  it('returns a non-empty string', () => {
    expect(typeof css).toBe('string');
    expect(css.trim().length).toBeGreaterThan(0);
  });

  it('contains at least 20 CSS rules', () => {
    // Each rule has a { } block; count opening braces as a proxy.
    const ruleCount = (css.match(/\{/g) ?? []).length;
    expect(ruleCount).toBeGreaterThanOrEqual(20);
  });

  it('still includes .bpmn-task', () => {
    expect(css).toContain('.bpmn-task');
  });
});

// ── Contrast ──────────────────────────────────────────────────────────────────

describe('outlines are easy to see', () => {
  /** WCAG 2.2 relative luminance. */
  const luminance = (rgb: number[]) => {
    const [r, g, b] = rgb.map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: number[], b: number[]) => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
  };
  const fromHex = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);
  const fromHsl = (h: number, s: number, l: number) => [0, 8, 4].map(n => {
    const k = (n + h / 30) % 12;
    return l / 100 - (s / 100) * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  });
  // The shared tokens first, then this app's own, as index.css imports them.
  const css = ['../../styles/forge-tokens.css', '../../index.css']
    .map(file => readFileSync(resolve(__dirname, file), 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');
  /** The last value a palette gives a custom property, as RGB. */
  const inPalette = (selector: RegExp, name: string) => {
    const blocks = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, at]) => selector.test(at.trim()));
    const values = blocks.flatMap(([, , body]) =>
      [...body.matchAll(new RegExp(`(?:^|\\s)${name}:\\s*([\\d.]+)\\s+([\\d.]+)%\\s+([\\d.]+)%`, 'g'))]);
    const [, h, s, l] = values.at(-1)!;
    return fromHsl(Number(h), Number(s), Number(l));
  };
  /** The values of a custom property, first for the light palette and then for the dark one. */
  const palettes = (value: string) => {
    const name = /var\((--[\w-]+)\)/.exec(value)![1];
    return [inPalette(/(^|\n):root(:not\(\.dark\))?$/, name), inPalette(/(^|\n)\.dark$/, name)];
  };

  it('on the site, in light and dark mode (3:1)', () => {
    for (const key of ['nodeBorder', 'clusterBorder', 'lineColor', 'primaryColor'] as const) {
      const [lines, papers] = [palettes(LIGHT_THEME[key]), palettes(LIGHT_THEME.mainBkg)];
      expect(lines).toHaveLength(2);
      lines.forEach((line, i) => expect(contrast(line, papers[i]), `${key} in palette ${i}`).toBeGreaterThanOrEqual(3));
    }
  });

  it('in a downloaded SVG (3:1), on its own fill and on white', () => {
    for (const key of ['nodeBorder', 'clusterBorder', 'lineColor', 'primaryColor'] as const) {
      for (const paper of [EXPORT_THEME.mainBkg, '#ffffff']) {
        expect(contrast(fromHex(EXPORT_THEME[key]), fromHex(paper)), `${key} on ${paper}`).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

// ── .bpmn-text-muted: labels on connectors stay readable ─────────────────────

describe('getStyles — labels on connectors', () => {
  // lineColor and textColor differ here, so the assertion shows which one is used.
  const mutedRule = getStyles(CONCRETE_THEME).match(/\.bpmn-text-muted\s*\{[^}]+\}/)?.[0] ?? '';

  it('are drawn in the text color at full strength', () => {
    expect(mutedRule).toContain(`fill: ${CONCRETE_THEME.textColor}`);
    expect(mutedRule).not.toContain('opacity');
  });
});

// ── Text hierarchy — muted annotations remain monospace ───────────────────────

describe('getStyles — muted and primary text use distinct font families', () => {
  const css = getStyles(CONCRETE_THEME);
  const mutedRule = css.match(/\.bpmn-text-muted\s*\{[^}]+\}/)?.[0] ?? '';
  const primaryRule = css.match(/\.bpmn-text\s*\{[^}]+\}/)?.[0] ?? '';
  const fontFamilyFor = (rule: string) =>
    rule.match(/font-family:\s*([^;]+);/)?.[1].trim() ?? '';

  it('.bpmn-text-muted uses the monospace font token', () => {
    expect(mutedRule).toContain('--app-font-mono');
  });

  it('.bpmn-text uses the sans-serif font token', () => {
    expect(primaryRule).toContain('--app-font-sans');
  });

  it('uses different font-family values for muted and primary text', () => {
    expect(fontFamilyFor(mutedRule)).not.toBe('');
    expect(fontFamilyFor(primaryRule)).not.toBe('');
    expect(fontFamilyFor(mutedRule)).not.toBe(fontFamilyFor(primaryRule));
  });
});
