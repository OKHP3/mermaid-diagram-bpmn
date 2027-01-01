// Loaded only on download. Built from the canonical skill folder, so the pack
// holds every file that SKILL.md links to or runs. The suite's own tests stay out.
const skill = import.meta.glob<string>(
  [
    "../../../skills/okhp3-process-intake-and-scope/**",
    "!../../../skills/**/node_modules/**",
    "!../../../skills/**/tests/**",
  ],
  { query: "?raw", import: "default", eager: true },
);

export const STARTER_SKILL_FILES: Record<string, string> = Object.fromEntries(
  Object.entries(skill).map(([path, content]) => [path.replace("../../../", ""), content]),
);
