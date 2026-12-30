/**
 * Playground semantic validation — real-browser coverage.
 *
 * Confirms that ORPHAN_NODE, CROSS_POOL_SEQUENCE_FLOW and UNBALANCED_GATEWAY
 * appear in the Playground warning panel when a user types a diagram that
 * triggers them, that UNDEFINED_NODE_REF is an error, as in the plugin, and that
 * a valid diagram produces no panel at all.
 *
 * These tests catch wiring regressions between the validation module and the
 * Playground UI — something the existing unit tests cannot reach because they
 * exercise the module in isolation.
 */

import { expect, test } from '@playwright/test';

// ── Fixture sources ───────────────────────────────────────────────────────────

/** Triggers ORPHAN_NODE: t2 has no incoming or outgoing flows. */
const SOURCE_ORPHAN_NODE = [
  'process-map',
  'start s1 "Start"',
  'task t1 "Connected Task"',
  'task t2 "Orphaned Task"',
  'end e1 "End"',
  's1 --> t1',
  't1 --> e1',
].join('\n');

const SOURCE_ORPHAN_NODE_WITH_DISTANT_LINE = [
  'process-map',
  ...Array.from({ length: 40 }, (_, index) => `%% Context note ${index + 1}`),
  'start s1 "Start"',
  'task t1 "Connected Task"',
  'task t2 "Orphaned Task"',
  'end e1 "End"',
  's1 --> t1',
  't1 --> e1',
].join('\n');
const ORPHAN_WARNING_LINE = 44;

const SOURCE_NOTE_ASSOCIATION = [
  'process-map',
  'start s1 "Start"',
  'task t1 "Review request"',
  'end e1 "Complete"',
  'note n1 "See SLA policy"',
  's1 --> t1',
  't1 --> e1',
  't1 --- n1',
].join('\n');

/**
 * Triggers CROSS_POOL_SEQUENCE_FLOW: t1 → e1 is a sequence flow crossing pool
 * boundaries.
 */
const SOURCE_CROSS_POOL = [
  'process-map',
  'pool p1 "Pool A" {',
  '  start s1 "Start"',
  '  task t1 "Task A"',
  '}',
  'pool p2 "Pool B" {',
  '  end e1 "End"',
  '}',
  's1 --> t1',
  't1 --> e1',
].join('\n');

const SOURCE_CROSS_POOL_WITH_DISTANT_LINE = [
  'process-map',
  ...Array.from({ length: 40 }, (_, index) => `%% Context note ${index + 1}`),
  'pool p1 "Pool A" {',
  '  start s1 "Start"',
  '  task t1 "Task A"',
  '}',
  'pool p2 "Pool B" {',
  '  end e1 "End"',
  '}',
  's1 --> t1',
  't1 --> e1',
].join('\n');
const CROSS_POOL_WARNING_LINE = 50;

/**
 * Triggers UNBALANCED_GATEWAY: g1 has 2 incoming and 2 outgoing flows,
 * acting simultaneously as a join and a split.
 */
const SOURCE_UNBALANCED_GATEWAY = [
  'process-map',
  'start s1 "Start A"',
  'start s2 "Start B"',
  'xor g1 "Mixed Decision"',
  'end e1 "End A"',
  'end e2 "End B"',
  's1 --> g1',
  's2 --> g1',
  'g1 --> e1',
  'g1 --> e2',
].join('\n');

const SOURCE_UNBALANCED_GATEWAY_WITH_DISTANT_LINE = [
  'process-map',
  ...Array.from({ length: 40 }, (_, index) => `%% Context note ${index + 1}`),
  'start s1 "Start A"',
  'start s2 "Start B"',
  'xor g1 "Mixed Decision"',
  'end e1 "End A"',
  'end e2 "End B"',
  's1 --> g1',
  's2 --> g1',
  'g1 --> e1',
  'g1 --> e2',
].join('\n');
const UNBALANCED_GATEWAY_WARNING_LINE = 44;

/** Triggers UNDEFINED_NODE_REF: "ghost" is never declared as a node. */
const SOURCE_UNDEFINED_NODE_REF = [
  'process-map',
  'start s1 "Start"',
  'task t1 "Task"',
  'end e1 "End"',
  's1 --> t1',
  't1 --> ghost',
].join('\n');

const SOURCE_UNDEFINED_NODE_REF_WITH_DISTANT_LINE = [
  'process-map',
  ...Array.from({ length: 40 }, (_, index) => `%% Context note ${index + 1}`),
  'start s1 "Start"',
  'task t1 "Task"',
  'end e1 "End"',
  's1 --> t1',
  't1 --> ghost',
].join('\n');
const UNDEFINED_NODE_REF_LINE = 46;

/**
 * Triggers two positional warnings at once: the orphan declaration is on line
 * 44 and the flow out of the end event is on line 48. Keeping both warnings
 * in one fixture verifies that selecting a later item replaces the earlier
 * editor highlight rather than leaving stale navigation state behind.
 */
const SOURCE_MULTIPLE_WARNINGS = [
  'process-map',
  ...Array.from({ length: 40 }, (_, index) => `%% Context note ${index + 1}`),
  'start s1 "Start"',
  'task t1 "Connected Task"',
  'task t2 "Orphaned Task"',
  'end e1 "End"',
  's1 --> t1',
  't1 --> e1',
  'e1 --> t1',
].join('\n');
const MULTIPLE_WARNINGS = {
  orphan: { code: 'ORPHAN_NODE', line: 44 },
  endOutflow: { code: 'END_EVENT_OUTFLOW', line: 48 },
};

const SOURCE_MULTIPLE_WARNINGS_WITH_SHIFTED_LINES = [
  'process-map',
  ...Array.from({ length: 42 }, (_, index) => `%% Context note ${index + 1}`),
  'start s1 "Start"',
  'task t1 "Connected Task"',
  'task t2 "Orphaned Task"',
  'end e1 "End"',
  's1 --> t1',
  't1 --> e1',
  'e1 --> t1',
].join('\n');

/** A fully valid minimal diagram — no warnings expected. */
const SOURCE_VALID = [
  'process-map',
  'start s1 "Start"',
  'task t1 "Do the work"',
  'end e1 "End"',
  's1 --> t1',
  't1 --> e1',
].join('\n');

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Navigate to the Playground and replace the source editor content. */
async function openPlaygroundWith(page: Parameters<typeof test>[1] extends (args: { page: infer P }) => unknown ? P : never, source: string) {
  await page.goto('playground?view=split');
  await page.locator('[data-testid="textarea-bpmn-source"]').fill(source);
}

async function assertLintWarningLineNavigation(
  page: Parameters<typeof test>[1] extends (args: { page: infer P }) => unknown ? P : never,
  source: string,
  code: string,
  expectedLine: number,
) {
  await openPlaygroundWith(page, source);

  const textarea = page.locator('[data-testid="textarea-bpmn-source"]');
  const lineButton = page.getByRole('button', {
    name: `Go to line ${expectedLine} for ${code}`,
  });
  await expect(lineButton).toHaveText(`Line ${expectedLine}`);
  await textarea.evaluate((editor) => {
    editor.scrollTop = 0;
    editor.dispatchEvent(new Event('scroll', { bubbles: true }));
  });
  await lineButton.click();

  const highlight = page.locator('[data-testid="editor-lint-warning-line-highlight"]');
  await expect(highlight).toHaveAttribute('data-lint-warning-line', String(expectedLine));
  await expect(textarea).toBeFocused();
  await expect.poll(() => textarea.evaluate((editor) => editor.scrollTop)).toBeGreaterThan(0);
}

// ── Tests ─────────────────────────────────────────────────────────────────────

test('ORPHAN_NODE — warning panel is visible and names the disconnected node', async ({ page }) => {
  await openPlaygroundWith(page, SOURCE_ORPHAN_NODE);

  const panel = page.locator('[data-testid="div-lint-warnings"]');
  await expect(panel).toBeVisible();
  // The message names the orphaned node and explains the problem
  await expect(panel).toContainText('Orphaned Task');
  await expect(panel).toContainText('has no incoming or outgoing flows');
  // Warning item carries the ORPHAN_NODE code and the node id
  await expect(page.locator('[data-testid="lint-warning-ORPHAN_NODE-t2"]')).toBeVisible();
  // Diagram still renders despite the warning
  await expect(page.locator('[data-testid="div-diagram-preview"] svg')).toBeVisible();
  // No hard parse error panel
  await expect(page.locator('[data-testid="text-parse-error"]')).toHaveCount(0);
});

test('ORPHAN_NODE — Line button focuses and scrolls to the flagged source row', async ({ page }) => {
  await openPlaygroundWith(page, SOURCE_ORPHAN_NODE_WITH_DISTANT_LINE);

  const textarea = page.locator('[data-testid="textarea-bpmn-source"]');
  const lineButton = page.getByRole('button', {
    name: `Go to line ${ORPHAN_WARNING_LINE} for ORPHAN_NODE`,
  });
  await expect(lineButton).toHaveText(`Line ${ORPHAN_WARNING_LINE}`);
  await textarea.evaluate((editor) => {
    editor.scrollTop = 0;
    editor.dispatchEvent(new Event('scroll', { bubbles: true }));
  });
  await lineButton.click();

  const highlight = page.locator('[data-testid="editor-lint-warning-line-highlight"]');
  await expect(highlight).toHaveAttribute('data-lint-warning-line', String(ORPHAN_WARNING_LINE));
  await expect(textarea).toBeFocused();
  await expect.poll(() => textarea.evaluate((editor) => editor.scrollTop)).toBeGreaterThan(0);
});

test('association — an attached note is not flagged as an orphan', async ({ page }) => {
  await openPlaygroundWith(page, SOURCE_NOTE_ASSOCIATION);

  await expect(page.locator('[data-testid="div-lint-warnings"]')).toHaveCount(0);
  const diagram = page.locator('[data-testid="div-diagram-preview"] svg');
  await expect(diagram).toBeVisible();
  await expect(diagram.locator('.bpmn-flow-association')).toHaveCount(1);
  await expect(diagram.locator('.bpmn-arrow-line')).toHaveCount(0);
  await expect(page.locator('[data-testid="text-parse-error"]')).toHaveCount(0);
});

test('CROSS_POOL_SEQUENCE_FLOW — warning panel names the cross-boundary flow', async ({ page }) => {
  await openPlaygroundWith(page, SOURCE_CROSS_POOL);

  const panel = page.locator('[data-testid="div-lint-warnings"]');
  await expect(panel).toBeVisible();
  // The message names both pools and explains the correction
  await expect(panel).toContainText('crosses pool boundaries');
  await expect(panel).toContainText('message flow');
  // Diagram still renders
  await expect(page.locator('[data-testid="div-diagram-preview"] svg')).toBeVisible();
  await expect(page.locator('[data-testid="text-parse-error"]')).toHaveCount(0);
});

test('CROSS_POOL_SEQUENCE_FLOW — Line button highlights the offending flow row', async ({ page }) => {
  await assertLintWarningLineNavigation(
    page,
    SOURCE_CROSS_POOL_WITH_DISTANT_LINE,
    'CROSS_POOL_SEQUENCE_FLOW',
    CROSS_POOL_WARNING_LINE,
  );
});

test('UNBALANCED_GATEWAY — warning panel identifies the mixed join/split gateway', async ({ page }) => {
  await openPlaygroundWith(page, SOURCE_UNBALANCED_GATEWAY);

  const panel = page.locator('[data-testid="div-lint-warnings"]');
  await expect(panel).toBeVisible();
  // The message names the gateway and explains that it acts as both join and split
  await expect(panel).toContainText('Mixed Decision');
  await expect(panel).toContainText('acting as both a join and a split');
  // Warning item carries the UNBALANCED_GATEWAY code and the gateway node id
  await expect(page.locator('[data-testid="lint-warning-UNBALANCED_GATEWAY-g1"]')).toBeVisible();
  // Diagram still renders
  await expect(page.locator('[data-testid="div-diagram-preview"] svg')).toBeVisible();
  await expect(page.locator('[data-testid="text-parse-error"]')).toHaveCount(0);
});

test('UNBALANCED_GATEWAY — Line button highlights the gateway declaration row', async ({ page }) => {
  await assertLintWarningLineNavigation(
    page,
    SOURCE_UNBALANCED_GATEWAY_WITH_DISTANT_LINE,
    'UNBALANCED_GATEWAY',
    UNBALANCED_GATEWAY_WARNING_LINE,
  );
});

test('UNDEFINED_NODE_REF is an error that names the missing node, and the last good drawing stays', async ({ page }) => {
  await openPlaygroundWith(page, SOURCE_VALID);
  await expect(page.locator('[data-testid="div-diagram-preview"] svg')).toContainText('Do the work');
  await page.locator('[data-testid="textarea-bpmn-source"]').fill(SOURCE_UNDEFINED_NODE_REF);

  await expect(page.getByTestId('text-parse-error')).toHaveText('1 error');
  await expect(page.getByTestId('text-parse-error-detail')).toContainText('"ghost"');
  await expect(page.getByTestId('div-lint-warnings')).toHaveCount(0);
  await expect(page.getByTestId('badge-last-valid')).toBeVisible();
  await expect(page.locator('[data-testid="div-diagram-preview"] svg')).toContainText('Do the work');
});

test('UNDEFINED_NODE_REF — Line button selects the id that does not exist', async ({ page }) => {
  await openPlaygroundWith(page, SOURCE_UNDEFINED_NODE_REF_WITH_DISTANT_LINE);

  const textarea = page.locator<HTMLTextAreaElement>('[data-testid="textarea-bpmn-source"]');
  await page.getByRole('button', { name: `Go to line ${UNDEFINED_NODE_REF_LINE} for UNDEFINED_NODE_REF` }).click();
  await expect(textarea).toBeFocused();
  expect(await textarea.evaluate(editor => editor.value.slice(editor.selectionStart, editor.selectionEnd))).toBe('ghost');
  await expect.poll(() => textarea.evaluate((editor) => editor.scrollTop)).toBeGreaterThan(0);
});

test('multiple warnings — each Line button selects its own source row and keeps focus', async ({ page }) => {
  await openPlaygroundWith(page, SOURCE_MULTIPLE_WARNINGS);

  const panel = page.locator('[data-testid="div-lint-warnings"]');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('2 Warnings');

  const textarea = page.locator('[data-testid="textarea-bpmn-source"]');
  const highlight = page.locator('[data-testid="editor-lint-warning-line-highlight"]');
  const orphanLineButton = page.getByRole('button', {
    name: `Go to line ${MULTIPLE_WARNINGS.orphan.line} for ${MULTIPLE_WARNINGS.orphan.code}`,
  });
  const endOutflowLineButton = page.getByRole('button', {
    name: `Go to line ${MULTIPLE_WARNINGS.endOutflow.line} for ${MULTIPLE_WARNINGS.endOutflow.code}`,
  });

  await expect(orphanLineButton).toHaveText(`Line ${MULTIPLE_WARNINGS.orphan.line}`);
  await expect(endOutflowLineButton).toHaveText(`Line ${MULTIPLE_WARNINGS.endOutflow.line}`);

  await textarea.evaluate((editor) => {
    editor.scrollTop = 0;
    editor.dispatchEvent(new Event('scroll', { bubbles: true }));
  });
  await orphanLineButton.click();
  await expect(highlight).toHaveAttribute(
    'data-lint-warning-line',
    String(MULTIPLE_WARNINGS.orphan.line),
  );
  await expect(textarea).toBeFocused();
  await expect.poll(() => textarea.evaluate((editor) => editor.scrollTop)).toBeGreaterThan(0);

  await textarea.evaluate((editor) => {
    editor.scrollTop = 0;
    editor.dispatchEvent(new Event('scroll', { bubbles: true }));
  });
  await endOutflowLineButton.click();
  await expect(highlight).toHaveAttribute(
    'data-lint-warning-line',
    String(MULTIPLE_WARNINGS.endOutflow.line),
  );
  await expect(textarea).toBeFocused();
  await expect.poll(() => textarea.evaluate((editor) => editor.scrollTop)).toBeGreaterThan(0);
});

test('warning navigation resets after source edits and follows updated line numbers', async ({ page }) => {
  await openPlaygroundWith(page, SOURCE_MULTIPLE_WARNINGS);

  const textarea = page.locator('[data-testid="textarea-bpmn-source"]');
  const highlight = page.locator('[data-testid="editor-lint-warning-line-highlight"]');
  const originalLineButton = page.getByRole('button', {
    name: `Go to line ${MULTIPLE_WARNINGS.orphan.line} for ${MULTIPLE_WARNINGS.orphan.code}`,
  });

  await originalLineButton.click();
  await expect(highlight).toHaveAttribute(
    'data-lint-warning-line',
    String(MULTIPLE_WARNINGS.orphan.line),
  );

  await textarea.fill(SOURCE_MULTIPLE_WARNINGS_WITH_SHIFTED_LINES);
  await expect(highlight).toHaveCount(0);

  const updatedLineButton = page.getByRole('button', {
    name: 'Go to line 46 for ORPHAN_NODE',
  });
  await expect(updatedLineButton).toHaveText('Line 46');
  await updatedLineButton.click();
  await expect(highlight).toHaveAttribute('data-lint-warning-line', '46');
  await expect(textarea).toBeFocused();
});

test('warning highlight clears when edits remove all warnings', async ({ page }) => {
  await openPlaygroundWith(page, SOURCE_ORPHAN_NODE);

  const panel = page.locator('[data-testid="div-lint-warnings"]');
  const textarea = page.locator('[data-testid="textarea-bpmn-source"]');
  const highlight = page.locator('[data-testid="editor-lint-warning-line-highlight"]');

  await expect(panel).toBeVisible();
  await page.getByRole('button', { name: 'Go to line 4 for ORPHAN_NODE' }).click();
  await expect(highlight).toHaveAttribute('data-lint-warning-line', '4');

  await textarea.fill(SOURCE_VALID);

  await expect(panel).toHaveCount(0);
  await expect(page.locator('[data-testid="badge-lint-warnings"]')).toHaveCount(0);
  await expect(highlight).toHaveCount(0);
});

test('valid diagram — no warning panel appears and the diagram renders', async ({ page }) => {
  await openPlaygroundWith(page, SOURCE_VALID);

  // The warning panel must not appear for a structurally valid diagram
  await expect(page.locator('[data-testid="div-lint-warnings"]')).toHaveCount(0);
  await expect(page.locator('[data-testid="badge-lint-warnings"]')).toHaveCount(0);
  // Diagram renders correctly
  await expect(page.locator('[data-testid="div-diagram-preview"] svg')).toBeVisible();
  await expect(page.locator('[data-testid="text-parse-error"]')).toHaveCount(0);
});
