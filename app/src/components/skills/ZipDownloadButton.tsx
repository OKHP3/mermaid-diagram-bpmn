import { fetchSkillFile } from "@/lib/skill-download";
import { useState } from "react";
import { Archive, Loader2 } from "lucide-react";

interface ZipEntry {
  path: string;
  url: string;
}

interface ZipDownloadButtonProps {
  entries: ZipEntry[];
  /** Text files that aren't public assets, loaded only on download. */
  loadFiles?: () => Promise<Record<string, string>>;
  filename: string;
  label?: string;
  className?: string;
  variant?: "primary" | "outline";
  readme?: string;
  /** Called once after a successful download completes. Use for analytics. */
  onDownloaded?: () => void;
}

export function ZipDownloadButton({
  entries,
  loadFiles,
  filename,
  label = "Download ZIP",
  className = "",
  variant = "primary",
  readme,
  onDownloaded,
}: ZipDownloadButtonProps) {
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [failure, setFailure] = useState("");

  async function handleDownload() {
    if (loading) return;
    setLoading(true);
    setFailure("");
    setProgress(0);

    try {
      const { zip } = await import("fflate");

      const files: Record<string, Uint8Array> = {};

      if (readme) {
        files["README.md"] = new TextEncoder().encode(readme);
      }

      for (const [path, text] of Object.entries((await loadFiles?.()) ?? {})) {
        files[path] = new TextEncoder().encode(text);
      }

      const total = entries.length;
      let done = 0;

      const results = await Promise.allSettled(
        entries.map(async (entry) => {
          files[entry.path] = new Uint8Array(await fetchSkillFile(entry.url));
          done++;
          setProgress(Math.round((done / total) * 100));
        })
      );
      if (results.some(result => result.status === "rejected")) {
        setFailure("A required file could not be downloaded. Check your connection and try again.");
        return;
      }

      await new Promise<void>((resolve, reject) => {
        zip(files, { level: 6 }, (err, data) => {
          if (err) { reject(err); return; }
          const blob = new Blob([data], { type: "application/zip" });
          const href = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = href;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(href);
          onDownloaded?.();
          resolve();
        });
      });
    } catch {
      setFailure("The pack could not be assembled. Please try again.");
    } finally {
      setLoading(false);
      setProgress(0);
    }
  }

  const baseClass =
    variant === "primary" ? "forge-btn-primary" : "forge-btn-outline";

  return (
    <>
    <button
      onClick={handleDownload}
      disabled={loading}
      className={`${baseClass} ${className}`}
      style={{ opacity: loading ? 0.8 : 1, minWidth: 160 }}
    >
      {loading ? (
        <>
          <Loader2 size={13} className="animate-spin" />
          {progress > 0 ? `${progress}%` : "Assembling…"}
        </>
      ) : (
        <>
          <Archive size={13} />
          {label}
        </>
      )}
    </button>
    {failure && <span role="alert" className="text-sm">{failure}</span>}
    </>
  );
}
