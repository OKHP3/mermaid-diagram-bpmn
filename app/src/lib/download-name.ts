/**
 * The base name of a diagram's downloads, without extension. The .mmd and the SVG
 * of one diagram take the same name. Letters of every script are kept.
 */

import { parseSource } from "./bpmn-parser";

/** Short enough for a file system that counts bytes, whatever the script. */
const MAX_CHARACTERS = 60;

export function fileNameSlug(name: string): string {
  const words = name
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+/, "");
  return [...words].slice(0, MAX_CHARACTERS).join("").replace(/-+$/, "") || "diagram";
}

/** An unchanged example goes by its own name, anything else by its title. */
export function diagramBaseName(source: string, exampleName?: string): string {
  if (exampleName) return fileNameSlug(exampleName);
  const { db } = parseSource(source);
  return fileNameSlug(db.getDiagramTitle() || db.getAccTitle() || "");
}
