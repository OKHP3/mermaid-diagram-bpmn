import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { ExternalLinkAnchor } from "@/components/ExternalLinkAnchor";
import { PLUGIN_INSTALL_COMMAND } from "@/data/skills-registry";

/** The one command that installs the process skills in Claude Code. */
export function InstallAllSkills() {
  const [status, setStatus] = useState<"" | "copied" | "failed">("");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(PLUGIN_INSTALL_COMMAND);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
    setTimeout(() => setStatus(""), 4000);
  }

  return (
    <div className="mt-8 max-w-2xl rounded-xl border border-border overflow-hidden">
      <p className="px-4 py-2.5 text-sm font-semibold text-foreground">Install them all in Claude Code</p>
      <pre tabIndex={0} className="forge-code-panel p-4 text-xs leading-relaxed whitespace-pre-wrap break-words m-0">
        {PLUGIN_INSTALL_COMMAND}
      </pre>
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <button onClick={handleCopy} className="forge-btn-outline inline-flex items-center gap-2">
          {status === "copied" ? <Check size={13} /> : <Copy size={13} />}
          Copy the command
        </button>
        <span role="status" className="text-sm text-foreground">
          {status === "copied" && "Copied."}
          {status === "failed" && "Copying did not work. Select the command and copy it."}
        </span>
      </div>
      <p className="px-4 pb-3 text-sm text-muted-foreground leading-relaxed">
        Type it in a session. It brings these 15 skills and three that read or compare existing records. The{" "}
        <ExternalLinkAnchor
          href="https://github.com/OKHP3/mermaid-diagram-bpmn/blob/main/docs/agent-skills-install.md#install-all-of-them-in-one-step"
          className="text-primary underline-offset-2 underline"
        >
          install guide
        </ExternalLinkAnchor>{" "}
        has the commands for GitHub Copilot CLI, and the way for other agents.
      </p>
    </div>
  );
}
