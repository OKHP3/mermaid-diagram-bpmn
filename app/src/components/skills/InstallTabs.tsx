import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { AGENT_TARGETS } from "@/lib/process-handoff";
import { installCommand } from "@/data/skills-registry";

interface InstallTabsProps {
  skillId: string;
}

const PLATFORMS = [
  { id: "claude", label: "Claude Code", folder: AGENT_TARGETS.claude.directory },
  { id: "openai", label: "OpenAI Codex", folder: AGENT_TARGETS.codex.directory },
  { id: "copilot", label: "GitHub Copilot", folder: AGENT_TARGETS.copilot.directory },
  { id: "gemini", label: "Gemini CLI", folder: ".agents/skills" },
  { id: "cursor", label: "Cursor", folder: ".cursor/skills" },
  { id: "manual", label: "Manual", folder: AGENT_TARGETS.portable.directory },
];

export function InstallTabs({ skillId }: InstallTabsProps) {
  const [activeTab, setActiveTab] = useState("claude");
  const [copied, setCopied] = useState(false);

  const active = PLATFORMS.find((p) => p.id === activeTab) ?? PLATFORMS[0];
  const code = active.id === "manual"
    ? [
        `# Copy the whole folder, not only SKILL.md, to your agent's skills folder:`,
        `# https://github.com/OKHP3/mermaid-diagram-bpmn/tree/main/skills/${skillId}`,
      ].join("\n")
    : installCommand(skillId, active.folder);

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
        <pre tabIndex={0} role="group" aria-label="Install commands" className="forge-code-panel p-4 text-xs leading-relaxed overflow-x-auto m-0">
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
        The command copies the whole folder, with the scripts and references that the instructions call. The scripts
        need Node.js, and the command needs curl and tar, as in macOS, Linux and Git Bash.{" "}
        <a
          href="https://github.com/OKHP3/mermaid-diagram-bpmn/blob/main/docs/agent-skills-install.md"
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline-offset-2 underline"
        >
          See the install guide
        </a>{" "}
        for other ways and for the folder each agent reads.
      </div>
    </div>
  );
}
