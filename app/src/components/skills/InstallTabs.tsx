import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { AGENT_TARGETS } from "@/lib/process-handoff";
import worksheets from "@/data/process-worksheets.json";

interface InstallTabsProps {
  skillId: string;
}

const GITHUB_RAW = "https://raw.githubusercontent.com/OKHP3/mermaid-diagram-bpmn/main/skills";

const PLATFORMS = [
  { id: "claude", label: "Claude Code", folder: AGENT_TARGETS.claude.directory },
  { id: "openai", label: "OpenAI Codex", folder: AGENT_TARGETS.codex.directory },
  { id: "copilot", label: "GitHub Copilot", folder: AGENT_TARGETS.copilot.directory },
  { id: "gemini", label: "Gemini CLI", folder: AGENT_TARGETS.portable.directory },
  { id: "manual", label: "Manual", folder: AGENT_TARGETS.portable.directory },
];

export function InstallTabs({ skillId }: InstallTabsProps) {
  const [activeTab, setActiveTab] = useState("claude");
  const [copied, setCopied] = useState(false);

  const active = PLATFORMS.find((p) => p.id === activeTab) ?? PLATFORMS[0];
  const folder = `${active.folder}/${skillId}`;
  const references = Object.values(worksheets).filter(sheet => sheet.skill === skillId);
  const code = active.id === "manual"
    ? [
        `# Save SKILL.md in ${folder}/`,
        ...references.map(({ file }) => `# Save ${file} in ${folder}/references/`),
      ].join("\n")
    : [
        references.length
          ? "# Run from your project root for the skill guide and worksheets. Use the Guided intake ZIP for scripts."
          : "# Run from your project root for the skill guide.",
        `mkdir -p ${folder}${references.length ? "/references" : ""}`,
        `curl -fsSL -o ${folder}/SKILL.md ${GITHUB_RAW}/${skillId}/SKILL.md`,
        ...references.map(({ file }) =>
          `curl -fsSL -o ${folder}/references/${file} ${GITHUB_RAW}/${skillId}/references/${file}`
        ),
      ].join("\n");

  async function handleCopy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="rounded-xl border border-border overflow-hidden">
      {/* Tab bar */}
      <div className="flex overflow-x-auto" style={{ borderBottom: "1px solid hsl(var(--border))" }}>
        {PLATFORMS.map((p) => (
          <button
            key={p.id}
            onClick={() => setActiveTab(p.id)}
            className="px-4 py-2.5 text-xs font-medium whitespace-nowrap transition-colors shrink-0"
            style={{
              background: activeTab === p.id ? "hsl(var(--primary) / 0.1)" : "transparent",
              color: activeTab === p.id ? "hsl(var(--primary-text))" : "hsl(var(--muted-foreground))",
              borderBottom: activeTab === p.id ? "2px solid hsl(var(--primary))" : "2px solid transparent",
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Code block */}
      <div className="relative">
        <pre tabIndex={0} className="forge-code-panel p-4 text-xs leading-relaxed overflow-x-auto m-0">
          {code}
        </pre>
        <button
          onClick={handleCopy}
          className="absolute top-3 right-3 p-1.5 rounded transition-colors"
          style={{
            background: "rgba(255,255,255,0.08)",
            color: "rgba(230,223,201,0.6)",
          }}
          title="Copy"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
        </button>
      </div>

      {/* Note */}
      <div
        className="px-4 py-2.5 text-[10px] text-muted-foreground border-t border-border bg-muted/20"
      >
        The agentskills.io open standard defines the SKILL.md format. Install paths vary by platform —{" "}
        <a
          href="https://agentskills.io"
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline-offset-2 hover:underline"
        >
          see agentskills.io
        </a>{" "}
        for current guidance.
      </div>
    </div>
  );
}
