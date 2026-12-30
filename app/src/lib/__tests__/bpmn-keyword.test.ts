/**
 * The first word is `process-map`. `bpmn-beta`, the word until 0.3.0, gives the same diagram, steps and text
 * with one warning, and the options in the old section `bpmn` still count (DEC-039).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createMermaid } from 'mermaid';
import { describe, expect, it } from 'vitest';
import { detect, withNewKeyword } from '../bpmn-detector';
import { diagnose } from '../bpmn-diagnose';
import { bpmnPlugin } from '../bpmn-plugin';
import { bpmnSteps, stepsText } from '../bpmn-steps';
import { findDiagrams } from '../exchange/markdown';

const root = join(import.meta.dirname, '../../../..');
const files = ['app', 'docs', 'skills', 'context', 'evals'].flatMap(folder =>
  readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
    .filter(name => name.endsWith('.mmd') && !/node_modules|dist/.test(name)).map(name => join(root, folder, name)));

const mermaid = createMermaid();
await mermaid.registerPlugins([bpmnPlugin]);
const OLD = 'OLD_KEYWORD';
const draw = async (text: string, format?: 'ascii') => {
  const { svg, text: cells, warnings } = await mermaid.render('same', text, format && { format }) as { svg?: string; text?: string; warnings: { code: string }[] };
  return { svg, cells, codes: warnings.map(({ code }) => code) };
};

const LEVELS = 'start s "S"\nsubprocess p "P" {\n  task a "Inside"\n}\nend e "E"\ns --> p --> e\n';
const front = (section: string, option: string, word = 'process-map') => `---\nconfig:\n  ${section}:\n    ${option}\n---\n${word}\n${LEVELS}`;

describe('the first word', () => {
  it('gives the same drawing, steps and problems for every diagram file here, whichever it is', async () => {
    const texts = files.map(file => readFileSync(file, 'utf8')).filter(text => detect(text));
    expect(texts.length).toBeGreaterThan(40);
    for (const text of texts) {
      const old = text.replace('process-map', 'bpmn-beta');
      expect(withNewKeyword(old)).toBe(text);
      expect(withNewKeyword(text)).toBe(text);
      for (const format of [undefined, 'ascii'] as const) {
        const drawn = await draw(old, format);
        expect({ ...drawn, codes: drawn.codes.filter(code => code !== OLD) }).toEqual(await draw(text, format));
      }
      expect(stepsText(bpmnSteps(old))).toBe(stepsText(bpmnSteps(text)));
      const { warnings, ...rest } = diagnose(old);
      expect({ ...rest, warnings: warnings.filter(({ code }) => code !== OLD) }).toEqual(diagnose(text));
    }
  }, 60_000);

  it('gives a warning on its line when it is the old one', async () => {
    expect(diagnose(`%% note\nbpmn-beta LR\n${LEVELS}`).warnings[0]).toMatchObject({ code: OLD, line: 2 });
    expect((await draw(`bpmn-beta\n${LEVELS}`)).codes).toEqual([OLD]);
    expect(diagnose(`process-map\n${LEVELS}`).warnings.map(({ code }) => code)).not.toContain(OLD);
  });

  it('alone is a diagram that somebody has just started, not an error', () => {
    for (const word of ['process-map', 'bpmn-beta']) expect(diagnose(word).errors).toEqual([]);
  });

  it('is one diagram type to the host', () => {
    expect(mermaid.detectType(`process-map\n${LEVELS}`)).toBe('process-map');
    expect(mermaid.detectType(`bpmn-beta\n${LEVELS}`)).toBe('process-map');
  });

  it('is found in a Markdown block', () => {
    expect(findDiagrams('```mermaid\nprocess-map\nstart s\n```\n~~~mermaid\nbpmn-beta\nstart s\n~~~')).toHaveLength(2);
  });
});

describe('the options', () => {
  it('stand under process-map, without a warning', async () => {
    const { svg, codes } = await draw(front('process-map', 'depth: 0'));
    expect(codes).toEqual([]);
    expect(svg).not.toContain('Inside');
  });

  it('still count in the old section, where the host says that it does not know it', async () => {
    const { svg, codes } = await draw(front('bpmn', 'depth: 0', 'bpmn-beta'));
    expect([...codes].sort()).toEqual(['CONFIG_UNKNOWN_KEY', OLD]);
    expect(svg).not.toContain('Inside');
    expect((await draw(front('bpmn', 'foldToggle: false'))).svg).not.toContain('bpmn-unfolded');
    expect((await draw(front('bpmn', 'useMaxWidth: false'))).svg).not.toContain('max-width');
    expect((await draw(front('bpmn', 'focus: nowhere'))).codes).toContain('FOCUS_NOT_FOUND');
  });

  it('take the new section first', async () => {
    const both = front('process-map', 'depth: 1').replace('config:\n', 'config:\n  bpmn:\n    depth: 0\n');
    expect((await draw(both)).svg).toContain('Inside');
  });
});
