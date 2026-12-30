/**
 * The files the site writes for an agent must teach syntax the parser accepts:
 * every process-map sample in them reads with no error and no warning.
 */

import { describe, expect, it } from 'vitest';
import { detect } from '../lib/bpmn-detector';
import { parseSource } from '../lib/bpmn-parser';
import { validate } from '../lib/bpmn-validate';
import { blankBundle, purchaseBundle } from '../lib/process-bundle';
import { AGENT_TARGETS, type AgentTarget } from '../lib/process-handoff';
import { buildHandoffFiles } from '../lib/process-handoff-download';
import { buildSessionHandoff } from '../lib/session-handoff-download';
import { emptySession, type Activation } from '../lib/transcript-session';

const targets = Object.keys(AGENT_TARGETS) as AgentTarget[];

function samplesIn(markdown: string): string[] {
  const text = markdown.replace(/\r\n/g, '\n');
  const fences = text.matchAll(/^([ \t]*)(`{3,}|~{3,})[ \t]*([\w-]*)[^\n]*\n([\s\S]*?)^[ \t]*\2[ \t]*$/gm);
  return [...fences]
    .map(([, indent, , language, body]) => ({
      language,
      body: indent ? body.replace(new RegExp(`^${indent}`, 'gm'), '') : body,
    }))
    .filter(({ language, body }) => language === 'process-map' || detect(body))
    .map(({ body }) => body);
}

function problemsIn(source: string): string[] {
  const { db, issues } = parseSource(source);
  return [
    ...issues.map(issue => `${issue.severity} ${issue.code} (line ${issue.line}): ${issue.message}`),
    ...validate(db).map(problem => `${problem.code}: ${problem.message}`),
  ];
}

function sessionFiles(target: AgentTarget) {
  const session = emptySession();
  const activation: Activation = {
    id: 'act-1', action: 'Build draft', revisionId: 'rev-1', segmentId: 'seg-1', key: 'key',
    baseHash: 'hash', base: purchaseBundle(), status: 'handoff-ready',
  };
  return buildSessionHandoff(session, activation, target);
}

function problemsInFiles(files: Record<string, string>): string[] {
  return Object.entries(files)
    .filter(([path]) => path.endsWith('.md'))
    .flatMap(([path, content]) => samplesIn(content).flatMap(
      sample => problemsIn(sample).map(problem => `${path}: ${problem}`),
    ));
}

describe.each(targets)('handoff package for %s', target => {
  it.each([['blank', blankBundle], ['purchase', purchaseBundle]] as const)(
    'holds only samples that read cleanly (%s brief)', (_name, bundle) => {
      const files = buildHandoffFiles(bundle(), target);
      expect(samplesIn(files['HANDOFF.md'])).not.toHaveLength(0);
      expect(problemsInFiles(files)).toEqual([]);
    },
  );

  it('holds only samples that read cleanly in a transcript session package', () => {
    const files = sessionFiles(target);
    expect(Object.keys(files)).toContain('SESSION-TASK.md');
    expect(samplesIn(files['references/bpmn-beta-standard.md'])).not.toHaveLength(0);
    expect(problemsInFiles(files)).toEqual([]);
  });

  it('does not teach a flow keyword, a "->" arrow or a "#" comment', () => {
    const prompt = buildHandoffFiles(blankBundle(), target)['HANDOFF.md'];
    expect(prompt).not.toMatch(/\bflow \w+ ->|# pns:|older notation/);
  });
});
