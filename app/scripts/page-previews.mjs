/**
 * One HTML file for each fixed page, so that GitHub Pages answers a direct link
 * with 200 and link previews show that page's title and description. Without the
 * file the server answers 404 and 404.html sends the visitor back through the
 * home page: a browser gets there, a link preview does not.
 *
 * A new fixed route in src/App.tsx needs an entry here. The page of each skill
 * comes from the skill registry, so a new skill needs nothing here.
 */
import { SKILLS } from "../src/data/skills-registry.ts";

export const SITE_URL = "https://okhp3.github.io/mermaid-diagram-bpmn/";
export const SITE_TITLE = "BPMN for Mermaid";

/** The first sentence, and the next ones while they fit: previews cut off a longer text. */
function preview(text) {
  const [first, ...rest] = text.split(/(?<=\.) (?=[A-Z])/);
  let result = first;
  for (const sentence of rest) {
    if (sentence.startsWith("Use this skill") || result.length + sentence.length > 200) break;
    result += ` ${sentence}`;
  }
  return result;
}

/** Route, title before the site name, description. */
export const PAGES = [
  ["guide", "User guide", "Three diagrams to explore, the same examples in the Workbench, and a version to print."],
  ["playground", "Workbench", "Write a business process as text and see the diagram. Works in your browser, with no account."],
  ["intake", "Guided intake", "Describe a process step by step and take the record to your own agent."],
  ["sessions", "Transcript session", "Turn an interview transcript into process changes, and check the evidence for each claim."],
  ["architecture", "Architecture", "How the text becomes a diagram: parser, layout, router and renderer."],
  ["dsl", "DSL reference", "Every element of process-map, a documented BPMN 2.0 descriptive subset, with examples."],
  ["roadmap", "Roadmap", "What works today, what is planned and what is out of scope."],
  ["about", "About", "Why this project exists, what it covers and what it does not."],
  ["plugin", "Plugin installation", "Install the process-map plugin in Mermaid 13, with a bundler or from a script tag."],
  ["mermaid-host-demo", "Host demo", "Mermaid itself draws these process-map diagrams through the plugin."],
  ["comparison", "Syntax comparison", "One approval process in several notations, with sources and trade-offs for each."],
  ["release", "Release", "What the current release contains and how it was checked."],
  ["privacy", "Privacy notice", "What stays in your browser and what a shared link contains."],
  ["walkthrough", "Skills walkthrough", "Follow one process from the first interview to a published record."],
  ["walkthrough/purchase-approval", "Purchase approval", "A worked example: a purchase request from submission to order."],
  ["walkthrough/employee-offboarding", "Employee offboarding", "A worked example: what has to happen when somebody leaves."],
  ["walkthrough/vendor-onboarding", "Vendor onboarding", "A worked example: no purchase order before the agreement is signed."],
  ["skills", "Agent skills", "Portable SKILL.md packages for documenting a process with the people who do the work."],
  ...SKILLS.map(({ id, displayName, description }) => [`skills/${id}`, `${displayName}, an agent skill`, preview(description)]),
].map(([route, title, description]) => ({ route, title: `${title} | ${SITE_TITLE}`, description }));

/**
 * A route that is also a folder in the build gets an index file inside it.
 * Any other route gets route.html, which keeps the address without a slash.
 */
export function pageFile(route) {
  const isFolder = /^skills(\/|$)/.test(route) || PAGES.some((page) => page.route.startsWith(`${route}/`));
  return isFolder ? `${route}/index.html` : `${route}.html`;
}

const escape = (text) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

function replaceOnce(html, pattern, value) {
  if (html.match(new RegExp(pattern, "g"))?.length !== 1) throw new Error(`Expected one match for ${pattern} in index.html`);
  return html.replace(pattern, (_, before, after) => `${before}${escape(value)}${after}`);
}

/** The built index.html with the title, description and address of one page. */
export function pageHtml(indexHtml, { route, title, description }) {
  return [
    [/(<title>)[^<]*(<\/title>)/, title],
    [/(<meta name="description" content=")[^"]*(")/, description],
    [/(<meta property="og:title" content=")[^"]*(")/, title],
    [/(<meta property="og:description" content=")[^"]*(")/, description],
    [/(<meta property="og:url" content=")[^"]*(")/, SITE_URL + route],
  ].reduce((html, [pattern, value]) => replaceOnce(html, pattern, value), indexHtml);
}
