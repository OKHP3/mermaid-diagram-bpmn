/** What the site says about a skill must match the skill. */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BP_SKILL_VERSION, SKILLS } from '../data/skills-registry';

const skillText = (id: string) => readFileSync(resolve(__dirname, '../../../skills', id, 'SKILL.md'), 'utf8');
const versionIn = (text: string) => /^\s+version: "([\d.]+)"/m.exec(text)?.[1];

describe('skills registry', () => {
  it.each(SKILLS.map(skill => [skill.id, skill] as const))('shows the version that %s declares', (id, skill) => {
    expect(versionIn(skill.skillMdPreview)).toBe(versionIn(skillText(id)));
  });

  it.each(SKILLS.map(skill => [skill.id, skill] as const))('gives %s the version of the suite', (id, skill) => {
    for (const text of [skillText(id), skill.skillMdPreview]) {
      expect(/^\s+bp_skill_version: "?([\d.]+)"?/m.exec(text)?.[1]).toBe(BP_SKILL_VERSION);
    }
  });

  it('names no older Mermaid plugin API', () => {
    const texts = [JSON.stringify(SKILLS), ...SKILLS.map(skill => skillText(skill.id))];
    expect(texts.filter(text => /Mermaid 11|External Diagram API/.test(text))).toEqual([]);
  });
});
