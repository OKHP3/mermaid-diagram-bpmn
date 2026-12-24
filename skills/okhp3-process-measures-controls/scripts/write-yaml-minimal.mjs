/**
 * write-yaml-minimal.mjs
 * Writes maps, lists and scalars as block YAML that parse-yaml-minimal.mjs reads back.
 *
 * Skills stay portable, so identical copies of this file live in each skill
 * that writes YAML. A repository test keeps the copies identical.
 */

const PLAIN = /^[A-Za-z][\w./-]*(?: [\w./-]+)*$/;
const RESERVED = /^(true|false|null|yes|no|on|off)$/i;

/** Text is quoted unless it is plainly safe, so that it comes back as text. */
function scalar(value) {
  if (typeof value !== 'string') return String(value ?? null);
  return PLAIN.test(value) && !RESERVED.test(value) ? value : JSON.stringify(value);
}

const isEmpty = (value) => value && typeof value === 'object' && !Object.keys(value).length;
const isBlock = (value) => value !== null && typeof value === 'object' && !isEmpty(value);
const inline = (value) => (isEmpty(value) ? (Array.isArray(value) ? '[]' : '{}') : scalar(value));

function block(value, pad) {
  if (Array.isArray(value)) {
    return value.flatMap((item) => {
      if (!isBlock(item)) return [`${pad}- ${inline(item)}`];
      const [first, ...rest] = block(item, `${pad}  `);
      return [`${pad}- ${first.trimStart()}`, ...rest];
    });
  }
  return Object.entries(value).filter(([, item]) => item !== undefined).flatMap(([key, item]) => (isBlock(item)
    ? [`${pad}${scalar(key)}:`, ...block(item, `${pad}  `)]
    : [`${pad}${scalar(key)}: ${inline(item)}`]));
}

export function toYaml(document) {
  return `${(isBlock(document) ? block(document, '') : [inline(document)]).join('\n')}\n`;
}
