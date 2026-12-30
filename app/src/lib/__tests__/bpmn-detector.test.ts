import { describe, it, expect } from 'vitest';
import { detect, DETECTOR_KEY, withNewKeyword } from '../bpmn-detector';

describe('detect', () => {
  it('returns true for a bpmn-beta header', () => {
    expect(detect('bpmn-beta\nstart s1 "Hello"')).toBe(true);
  });

  it('reads the new first word, with a direction and a comment', () => {
    for (const head of ['process-map', 'process-map LR', 'process-map %% orders']) expect(detect(`${head}\nstart s1 "Hello"`)).toBe(true);
  });

  it('leaves names that only start like it, and the names of Mermaid\'s own diagram', () => {
    for (const head of ['process-maps', 'process-map-beta', 'processmap', 'process', 'bpmn', 'bpmn LR']) expect(detect(`${head}\nstart s1 "Hello"`)).toBe(false);
  });

  it('returns false for flowchart syntax', () => {
    expect(detect('graph TD\nA --> B')).toBe(false);
  });

  it('returns false for empty string', () => {
    expect(detect('')).toBe(false);
  });

  it('ignores %% comments before header', () => {
    expect(detect('%% comment\nbpmn-beta\nstart s1 "Hello"')).toBe(true);
  });

  it('returns false when bpmn-beta is not on first non-comment line', () => {
    expect(detect('start s1 "Hello"\nbpmn-beta')).toBe(false);
  });

  it('exports the correct DETECTOR_KEY constant', () => {
    expect(DETECTOR_KEY).toBe('process-map');
  });
});

describe('withNewKeyword', () => {
  it('changes the first word and nothing else', () => {
    const rest = 'start s1 "bpmn-beta"\r\n%% bpmn-beta stays here\r\n';
    expect(withNewKeyword(`bpmn-beta LR\r\n${rest}`)).toBe(`process-map LR\r\n${rest}`);
  });

  it('finds the word after front matter, directives and comments that name it too', () => {
    const before = '\ufeff---\ntitle: bpmn-beta\n---\n%%{init: {"theme": "bpmn-beta"}}%%\n%% bpmn-beta\n\n  ';
    expect(withNewKeyword(`${before}bpmn-beta\nstart s1`)).toBe(`${before}process-map\nstart s1`);
  });

  it('leaves every other text as it is', () => {
    for (const text of ['', 'process-map\nstart s1', 'graph TD\nbpmn-beta --> b', 'bpmn-beta-2\nstart s1', '%% bpmn-beta', '---\nbpmn-beta']) {
      expect(withNewKeyword(text)).toBe(text);
    }
  });

  it('ends quickly on a long line of directives', () => {
    const text = `${'%%{a}%%'.repeat(20_000)}\ngraph TD`;
    const start = performance.now();
    expect(withNewKeyword(text)).toBe(text);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
