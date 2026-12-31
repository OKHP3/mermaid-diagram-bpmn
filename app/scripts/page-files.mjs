/**
 * The pages that get a file of their own in the build.
 *
 * The site is one page that draws every address itself. GitHub Pages does not
 * know that: for an address without a file it answers 404 and sends 404.html,
 * which leads a browser to the right page. A reader does not notice, but link
 * previews, search engines and link checkers stop at the 404. With a copy of
 * index.html as playground.html, GitHub Pages answers 200 for /playground.
 *
 * Addresses with others below them, such as /skills, keep the detour. A folder
 * and a file with one name would compete there.
 */
import { readFileSync } from "node:fs";

const APP = new URL("../src/App.tsx", import.meta.url);

/** Addresses from the routes of the app, without the slash: `playground`, `guide` and so on. */
export function pageNames(source = readFileSync(APP, "utf8")) {
  const paths = [...source.matchAll(/<Route path="\/([^"]+)"/g)].map(([, path]) => path);
  return paths.filter((path) => /^[\w-]+$/.test(path) && !paths.some((other) => other.startsWith(`${path}/`)));
}
