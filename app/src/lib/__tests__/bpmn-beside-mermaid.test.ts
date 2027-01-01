/**
 * What happens on the day Mermaid has a BPMN diagram of its own (mermaid-js/mermaid#9252) and a page has
 * both. A stand-in takes the place of a built-in diagram and claims `bpmn-beta` and `bpmn`, as the
 * proposal does. It can't show how Mermaid's own will draw.
 */
import { createMermaid } from 'mermaid';
import { describe, expect, it } from 'vitest';
import { bpmnPlugin } from '../bpmn-plugin';

type Diagram = Parameters<ReturnType<typeof createMermaid>['registerPlugins']>[0][number];

const STEPS = 'start s "S"\ntask a "A"\nxor g "G?"\ntask b "B"\ntask c "C"\ns --> a --> g\ng --> b\ng --> c';
const OURS = `process-map LR\n${STEPS}`;
const THEIRS = ['bpmn-beta LR', 'bpmn LR'].map(header => `${header}\n${STEPS}`);

/** `info` is a diagram that ships with Mermaid, so what replaces it is asked with Mermaid's own. */
const standIn = {
  id: 'info', formats: ['svg'], layoutKind: 'custom',
  detector: (text: string) => /^\s*bpmn(?:-beta)?(?![\w-])/.test(text),
  parse: () => ({ model: {}, ast: { type: 'Document', children: [] }, diagnostics: [], symbols: [], statements: [] }),
  configSection: 'bpmn', configDefaults: { nodeSpacing: 35, rankSpacing: 40 },
  layout: () => ({}),
  render: () => {},
} as unknown as Diagram;

async function host(order: 'ours first' | 'ours last' | 'ours alone', config = {}) {
  const mermaid = createMermaid();
  mermaid.initialize(config);
  if (order !== 'ours last') await mermaid.registerPlugins([bpmnPlugin]);
  if (order !== 'ours alone') await mermaid.registerPlugins([standIn], { replace: true });
  if (order === 'ours last') await mermaid.registerPlugins([bpmnPlugin]);
  return mermaid;
}
const svgOf = async (mermaid: Awaited<ReturnType<typeof host>>) => (await mermaid.render('same', OURS) as { svg: string }).svg;

describe('beside a BPMN diagram of Mermaid\'s own', () => {
  it('is not needed yet: this Mermaid has none', () => {
    // When this fails, Mermaid has shipped one. Put it in the place of the stand-in, and update the guide, the
    // package README and docs/strategy.md, which say that it is only proposed.
    for (const text of THEIRS) expect(() => createMermaid().detectType(text)).toThrow(expect.objectContaining({ code: 'UNSUPPORTED_DIAGRAM' }));
  });

  it.each(['ours first', 'ours last'] as const)('leaves bpmn-beta to Mermaid and keeps process-map, with %s', async order => {
    const mermaid = await host(order);
    for (const text of THEIRS) expect(mermaid.detectType(text)).toBe('info');
    expect(mermaid.detectType(OURS)).toBe('process-map');
    expect(await svgOf(mermaid)).toBe(await svgOf(await host('ours alone')));
  });

  it('takes spacing that a site sets under bpmn, unless process-map sets its own', async () => {
    // The stand-in has spacing of its own by default. Only what the site writes reaches this plugin.
    const plain = await svgOf(await host('ours last'));
    expect(plain).toBe(await svgOf(await host('ours alone')));
    const site = { bpmn: { nodeSpacing: 90, rankSpacing: 120 } };
    expect(await svgOf(await host('ours last', site))).not.toBe(plain);
    const own = { 'process-map': { nodeSpacing: 20, rankSpacing: 30 } };
    expect(await svgOf(await host('ours last', { ...site, ...own }))).toBe(await svgOf(await host('ours last', own)));
  });
});
