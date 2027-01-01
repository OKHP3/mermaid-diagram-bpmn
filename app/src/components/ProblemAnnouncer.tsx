import { useEffect, useState } from "react";
import type { Problem } from "@/lib/bpmn-diagnose";

/** Long enough that a pause between words is not taken for the end of an edit. */
const PAUSE_MS = 1000;

function summary(errors: Problem[], warnings: Problem[]): string {
  const problems = errors.length > 0 ? errors : warnings;
  if (problems.length === 0) return "";
  const [{ line, message }] = problems;
  const kind = errors.length > 0 ? "error" : "warning";
  return `${problems.length} ${kind}${problems.length === 1 ? "" : "s"}. ${line == null ? "" : `Line ${line}: `}${message}`;
}

/**
 * Tells a screen reader about the errors and warnings in the source, once the author stops typing.
 * Half a line is nearly always an error, so the panels that show each one at once are not announced.
 */
export function ProblemAnnouncer({ source, errors, warnings }: { source: string; errors: Problem[]; warnings: Problem[] }) {
  const [message, setMessage] = useState("");
  const now = summary(errors, warnings);
  useEffect(() => {
    const timer = setTimeout(() => setMessage(before => now || (before && "No errors or warnings.")), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [source, now]);
  return <p role="status" className="sr-only" data-testid="problem-live-region">{message}</p>;
}
