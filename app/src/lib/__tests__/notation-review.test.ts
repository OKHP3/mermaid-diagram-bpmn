/**
 * The sheets in docs/notation-review/ go to BPMN practitioners who check the notation. Each picture is what the plugin
 * draws now, and together they show every element, so that a review covers all of them.
 *
 * After an intended change: `vitest run notation-review -u`.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createMermaid } from 'mermaid';
import { describe, expect, it } from 'vitest';
import { diagnose } from '../bpmn-diagnose';
import { ACTIVITY_MARKERS, DATA_ROLES, EVENT_TRIGGERS, TASK_TYPES } from '../bpmn-parser';
import { bpmnPlugin } from '../bpmn-plugin';

const ROOT = resolve(__dirname, '../../../..');
const FOLDER = join(ROOT, 'docs/notation-review');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8').replace(/\r\n/g, '\n');
const SHEETS = readdirSync(join(FOLDER, 'sheets')).filter(file => file.endsWith('.mmd')).map(file => file.replace(/\.mmd$/, ''));

describe('notation review', () => {
  it.each(SHEETS)('shows what the plugin draws from %s', async name => {
    const source = read(`docs/notation-review/sheets/${name}.mmd`);
    const { errors, warnings } = diagnose(source);
    expect([...errors, ...warnings]).toEqual([]);
    const mermaid = createMermaid();
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default' });
    await mermaid.registerPlugins([bpmnPlugin]);
    const { svg } = await mermaid.render(`sheet-${name}`, source);
    await expect(svg.replace('style="', 'style="background:#fff;')).toMatchFileSnapshot(join(FOLDER, `sheets/${name}.svg`));
  });

  it('prints every sheet, in order', () => {
    const shown = [...read('docs/notation-review/README.md').matchAll(/\]\(sheets\/([\w-]+)\.svg\)/g)].map(match => match[1]);
    expect(shown).toEqual(SHEETS);
  });

  it('has every drawn element of the two tables in conformance.md, and every trigger, type and marker of the language', () => {
    const sheets = SHEETS.map(name => read(`docs/notation-review/sheets/${name}.mmd`)).join('\n');
    const syntax = [...read('app/docs/conformance.md').matchAll(/^\|[^|]+\| Yes \| (.+?) \|/gm)].flatMap(match => [...match[1].matchAll(/`([^`]+)`/g)].map(code => code[1]));
    const word = (code: string) => /^[a-z]+(?:-[a-z]+)?(?::[a-z-]+)?/.exec(code)![0];
    const keywords = [...new Set(syntax.filter(code => !/^[a-z] /.test(code)).map(word))];
    expect(keywords.length).toBeGreaterThan(30);
    expect(keywords.filter(keyword => !new RegExp(`^\\s*${keyword} `, 'm').test(sheets))).toEqual([]);
    const written = [
      ...Object.keys(EVENT_TRIGGERS).map(trigger => `:${trigger} `),
      ...TASK_TYPES.map(type => `task:${type} `), ...DATA_ROLES.map(role => `data:${role} `),
      ...ACTIVITY_MARKERS.map(marker => `" ${marker}`), 'complex ', ' non-interrupting',
    ];
    expect(written.filter(part => !sheets.includes(part))).toEqual([]);
    // The same trigger looks different when it doesn't stop its activity.
    const boundary = syntax.filter(code => code.startsWith('boundary:'));
    expect(boundary.length).toBeGreaterThan(8);
    expect(boundary.filter(code => !new RegExp(`^\\s*${word(code)} .* on \\w+${code.endsWith('non-interrupting') ? ' non-interrupting' : ''}$`, 'm').test(sheets))).toEqual([]);
    for (const arrow of ['-->', '==>', '~~>', '---', '..>']) expect(sheets).toContain(` ${arrow} `);
    expect(SHEETS.filter(name => read(`docs/notation-review/sheets/${name}.svg`).includes('bpmn-condition"'))).not.toEqual([]);
  });
});
