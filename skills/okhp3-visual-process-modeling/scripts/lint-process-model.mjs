/**
 * lint-process-model.mjs
 * Process modeling quality checks for process-map diagrams.
 * No external dependencies. Run with: node scripts/lint-process-model.mjs
 */

import { readBpmnBeta } from './bpmn-beta-reader.mjs';

const GENERIC_GATEWAY_LABELS = new Set(['gateway', 'g1', 'g2', 'g3', 'g4', 'g5', 'decision', 'choice', 'branch']);
const GENERIC_TASK_LABELS = new Set(['task', 't1', 't2', 't3', 't4', 't5', 'step', 'action', 'activity', 'process']);
const GENERIC_ACC_TITLES = new Set(['business process diagram', 'bpmn diagram', 'process', 'diagram', 'untitled', '']);

const MAX_LANE_ELEMENTS = 15;

/**
 * Lint a process-map diagram for process modeling quality.
 *
 * @param {string} bpmnBetaCode
 * @returns {{ score: number, issues: Array<{ type: 'syntax'|'quality'|'naming'|'accessibility', message: string, suggestion: string }> }}
 */
export function lintProcessModel(bpmnBetaCode) {
  const model = readBpmnBeta(bpmnBetaCode);
  const issues = model.issues.filter((i) => i.severity === 'error').map((i) => ({
    type: 'syntax',
    message: `Line ${i.line}: ${i.message}`,
    suggestion: 'Fix this first. The checks below cover only the lines that could be read.',
  }));

  const elements = model.nodes.map((n) => ({
    ...n,
    keyword: n.kind === 'gateway' ? n.subtype : n.kind,
    lane: n.laneId ? `${n.laneParentId ?? n.poolId}/${n.laneId}` : null,
  }));
  const flows = model.flows;
  const accTitle = model.accTitle ?? '';
  const laneElementCounts = new Map();
  for (const e of elements) {
    if (e.lane) laneElementCounts.set(e.lane, (laneElementCounts.get(e.lane) || 0) + 1);
  }

  // ── Quality Checks ──────────────────────────────────────────────────────────

  if (!accTitle) {
    issues.push({
      type: 'accessibility',
      message: 'No accTitle found.',
      suggestion: "Add 'accTitle: [Descriptive Process Name]' after the process-map declaration.",
    });
  } else if (GENERIC_ACC_TITLES.has(accTitle.toLowerCase())) {
    issues.push({
      type: 'accessibility',
      message: `accTitle '${accTitle}' is too generic.`,
      suggestion: 'Use a specific, descriptive title that names the actual business process.',
    });
  }

  const gateways = elements.filter(e => e.kind === 'gateway');
  for (const gw of gateways) {
    // A join needs no name, and an unnamed gateway is drawn without one.
    if (!gw.label) continue;
    if (GENERIC_GATEWAY_LABELS.has(gw.label.toLowerCase()) || gw.label.toLowerCase() === gw.id.toLowerCase()) {
      issues.push({
        type: 'naming',
        message: `Gateway '${gw.id}' has a generic or ID-matching label: "${gw.label}".`,
        suggestion: 'Use a question or condition label that describes the decision (e.g., "Approved?" or "Credit Check Passed?").',
      });
    }
  }

  const tasks = elements.filter(e => ['task', 'subprocess', 'call'].includes(e.kind));
  for (const task of tasks) {
    if (GENERIC_TASK_LABELS.has(task.label.toLowerCase()) || task.label.toLowerCase() === task.id.toLowerCase()) {
      issues.push({
        type: 'naming',
        message: `Task '${task.id}' has a generic or ID-matching label: "${task.label}".`,
        suggestion: 'Use a verb-noun label that describes the specific action (e.g., "Review Purchase Request" or "Send Confirmation Email").',
      });
    }
    if (task.label.length < 4) {
      issues.push({
        type: 'naming',
        message: `Task '${task.id}' has a very short label: "${task.label}" (${task.label.length} chars).`,
        suggestion: 'Use a descriptive label of at least 5 characters.',
      });
    }
  }

  for (const [laneId, count] of laneElementCounts) {
    if (count > MAX_LANE_ELEMENTS) {
      issues.push({
        type: 'quality',
        message: `Lane '${laneId}' contains ${count} elements (threshold: ${MAX_LANE_ELEMENTS}).`,
        suggestion: 'Consider splitting this lane into sub-processes or breaking the diagram into multiple diagrams for readability.',
      });
    }
  }

  const andGateways = elements.filter(e => e.keyword === 'and');
  const andSplits = andGateways.filter(g => flows.filter(f => f.source === g.id).length >= 2);
  const andJoins = andGateways.filter(g => flows.filter(f => f.target === g.id).length >= 2);
  if (andSplits.length > andJoins.length) {
    issues.push({
      type: 'quality',
      message: `Found ${andSplits.length} AND split gateway(s) but only ${andJoins.length} AND join gateway(s).`,
      suggestion: 'Add a parallel (and) join gateway to re-merge the split branches, or route each branch to a separate end event.',
    });
  }

  const hasGateway = gateways.length > 0;
  if (!hasGateway && tasks.length >= 5) {
    issues.push({
      type: 'quality',
      message: 'Process has 5+ tasks but no gateways.',
      suggestion: 'Longer processes usually have decisions (xor) or parallel paths (and). If this is intentional, ignore this hint.',
    });
  }

  const deductions = issues.reduce((sum, issue) => {
    if (issue.type === 'syntax' || issue.type === 'accessibility') return sum + 15;
    if (issue.type === 'naming') return sum + 8;
    if (issue.type === 'quality') return sum + 5;
    return sum + 5;
  }, 0);

  const score = Math.max(0, 100 - deductions);

  return { score, issues };
}

// ─── CLI runner ───────────────────────────────────────────────────────────────

if (process.argv[1]?.endsWith('lint-process-model.mjs')) {
  import('node:fs').then(({ readFileSync }) => {
    import('node:path').then(({ resolve }) => {
      const file = process.argv[2];
      if (!file) {
        console.log('Usage: node scripts/lint-process-model.mjs <file.mmd>');
        process.exit(0);
      }
      try {
        const code = readFileSync(resolve(file), 'utf8');
        const read = readBpmnBeta(code);
        const unread = read.issues.filter((issue) => issue.severity === 'error');
        if (unread.length || !read.nodes.length) {
          throw new Error(unread.length ? `the diagram does not read, so it was not scored: line ${unread[0].line}: ${unread[0].message}` : `${file} has no process-map elements to score`);
        }
        const { score, issues } = lintProcessModel(code);
        console.log(`Process Model Quality Score: ${score}/100`);
        if (issues.length === 0) {
          console.log('No quality issues found.');
        } else {
          console.log(`Issues (${issues.length}):`);
          issues.forEach((issue, i) => {
            console.log(`  [${i + 1}] [${issue.type.toUpperCase()}] ${issue.message}`);
            console.log(`       -> ${issue.suggestion}`);
          });
        }
        process.exit(0);
      } catch (err) {
        console.error(`Error: ${err.message}`);
        process.exit(1);
      }
    });
  });
}
