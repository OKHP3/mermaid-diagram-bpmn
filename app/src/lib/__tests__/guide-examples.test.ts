import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { parse } from '../bpmn-parser';
import { layoutGraph } from '../bpmn-layout';

/**
 * The user guide in docs/guide/ and the packages in skills/ show diagram text
 * to people and to agents. These tests keep every complete example readable by
 * the parser, so neither can teach syntax that the project does not accept.
 */

const ROOT = join(__dirname, '../../../..');
const GUIDE_DIR = join(ROOT, 'docs/guide');
const NODE_LINE = /^(start|end|intermediate|subprocess|task(?::[a-zA-Z]+)?|xor|or|and|note)\s/;
const FLOW_LINE = /\s(-->|==>|~~>|---)\s/;

function guideExamples(): { name: string; source: string }[] {
  const found: { name: string; source: string }[] = [];
  for (const file of readdirSync(join(GUIDE_DIR, 'examples')).filter((f) => f.endsWith('.mmd')).sort()) {
    found.push({ name: `examples/${file}`, source: readFileSync(join(GUIDE_DIR, 'examples', file), 'utf8') });
  }
  for (const file of readdirSync(GUIDE_DIR).filter((f) => f.endsWith('.md')).sort()) {
    const text = readFileSync(join(GUIDE_DIR, file), 'utf8');
    let index = 0;
    for (const match of text.matchAll(/```bpmn-beta\r?\n([\s\S]*?)```/g)) {
      found.push({ name: `${file} block ${++index}`, source: match[1] });
    }
  }
  return found;
}

function skillExamples(): { name: string; source: string }[] {
  return readdirSync(join(ROOT, 'skills'), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.md'))
    .sort()
    .flatMap((file) => {
      const text = readFileSync(join(ROOT, 'skills', file), 'utf8');
      return [...text.matchAll(/```[a-z-]*\r?\n([\s\S]*?)```/g)]
        .map((match, index) => ({ name: `skills/${file} block ${index + 1}`, source: match[1] }))
        .filter(({ source }) => /^\s*bpmn-beta\s*\r?\n\s*\S/.test(source) && !source.includes('...'));
    });
}

describe('skill examples', () => {
  it('reads every complete example that a skill shows an agent', () => {
    const examples = skillExamples();
    expect(examples.length).toBeGreaterThanOrEqual(2);
    for (const { name, source } of examples) {
      expect(parse(source).getNodes().length, name).toBeGreaterThan(0);
    }
  });
});

describe('user guide examples', () => {
  it('reads every statement of every complete example', () => {
    const examples = guideExamples();
    expect(examples.length).toBeGreaterThanOrEqual(10);
    for (const { name, source } of examples) {
      const lines = source.split(/\r?\n/).map((line) => line.trim());
      const db = parse(source);
      const layout = layoutGraph(db);
      const declared = lines.filter((line) => NODE_LINE.test(line)).length;
      const connected = lines.filter((line) => !line.startsWith('%%') && FLOW_LINE.test(line)).length;
      expect(lines[0], name).toBe('bpmn-beta');
      expect(declared, `${name}: declarations`).toBeGreaterThan(0);
      expect(db.getNodes().length, `${name}: every declaration is read`).toBe(declared);
      expect(db.getFlows().length, `${name}: every flow is read`).toBe(connected);
      expect(layout.nodes.length, `${name}: every element is drawn`).toBe(declared);
      expect(layout.edges.length, `${name}: every flow is drawn`).toBe(connected);
    }
  });
});
