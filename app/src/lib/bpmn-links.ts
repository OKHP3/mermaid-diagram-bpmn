/**
 * bpmn-links.ts
 *
 * The page behind a step: `click a1 href "stories.md#a1" "Why this step"`, in the
 * spelling of Mermaid's flowcharts.
 *
 * The text of a diagram often comes from someone else, so an address is checked
 * before anything shows it. The rule is that of Mermaid's own links: http, https,
 * mailto and relative addresses. Each writer still checks it for its own place.
 */

export type LinkTarget = '_self' | '_blank' | '_parent' | '_top';
export const LINK_TARGETS: readonly LinkTarget[] = ['_self', '_blank', '_parent', '_top'];

export interface BpmnLink {
  href: string;
  /** What the author says is there, such as "Why this step". Shown as a tooltip and in the written steps. */
  tip?: string;
  target?: LinkTarget;
}

/** What a link is called when the author does not say. */
export const linkText = (link: BpmnLink): string => link.tip || 'More about this step';

const SCHEME = /^([a-z][a-z\d+.-]*):/i;
export const LINK_SCHEMES: readonly string[] = ['http', 'https', 'mailto'];
/** Characters that no address needs and that can hide what it is: controls, invisible ones, `<` and `>`. */
const HIDING = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}<>]/u;
/** The two joiners are letters' business in some scripts, and ids can hold them. */
const JOINERS = /[\u200c\u200d]/g;
/** `//host` and its spelling with backslashes, which leave the site without a scheme. */
const NETWORK = /^[\\/]{2}/;
const NAMED: Readonly<Record<string, string>> = { colon: ':', tab: '\t', newline: '\n', sol: '/', bsol: '\\', num: '#', percnt: '%', amp: '&', lt: '<', gt: '>' };

/** One layer of percent escapes, HTML entities and Mermaid's own `#58;` taken off, without what does not show. */
function unwrapped(text: string): string {
  const plain = text
    .replace(/&#(?:x([\da-f]{1,6})|(\d{1,7}));?|#(\d{1,7});/gi, (whole, hex?: string, html?: string, mermaid?: string) => {
      const code = hex ? parseInt(hex, 16) : Number(html ?? mermaid);
      return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    })
    .replace(/[&#]([a-z]{2,8});/gi, (whole, name: string) => NAMED[name.toLowerCase()] ?? whole);
  let decoded = plain;
  try { decoded = decodeURIComponent(plain); } catch { /* A lone percent sign stands for itself. */ }
  return decoded.replace(new RegExp(HIDING, 'gu'), '').replace(/\\[nrt]/g, '').trim();
}

/** The scheme of an address, in lower case. Undefined for a relative one. */
export const schemeOf = (href: string): string | undefined => SCHEME.exec(href)?.[1].toLowerCase();

/** An address like "#a1" has a meaning only on the page that shows the diagram, not in an editor. */
export const isRelative = (link: BpmnLink): boolean => schemeOf(link.href) === undefined;

/**
 * The address when it is safe to follow, as it was written. Undefined when it is not.
 * `schemes` narrows the list for a place that allows less.
 */
export function safeHref(written: string, schemes: readonly string[] = LINK_SCHEMES): string | undefined {
  const href = written.trim();
  let form = href.replace(JOINERS, '');
  if (!form || HIDING.test(form)) return undefined;
  // An address that is wrapped more often than this hides something.
  for (let layer = 0; layer < 8; layer++) {
    const scheme = schemeOf(form);
    if (NETWORK.test(form) || (scheme !== undefined && !(LINK_SCHEMES.includes(scheme) && schemes.includes(scheme)))) return undefined;
    const next = unwrapped(form);
    if (next === form) return href;
    form = next;
  }
  return undefined;
}
