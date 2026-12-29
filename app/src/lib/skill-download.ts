/** The site can serve the app shell with status 200 for a missing static file. */
export async function fetchSkillFile(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok || response.headers?.get("content-type")?.toLowerCase().includes("text/html")) {
    throw new Error("The skill file is unavailable.");
  }
  const bytes = await response.arrayBuffer();
  if (!bytes.byteLength) throw new Error("The skill file is empty.");
  return bytes;
}
