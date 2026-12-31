import { useEffect, useRef, useState } from "react";
import { stepsText } from "@/lib/bpmn-steps";
import type { Step, StepPart, WrittenSteps } from "@/lib/bpmn-steps";
import { isRelative, linkText } from "@/lib/bpmn-links";
import type { BpmnLink } from "@/lib/bpmn-links";

const placeOf = (id: string) => `step-of-${id}`;

/** A mention of another step is a link to it, so a reader can follow each way out of a decision. */
function Words({ parts }: { parts: StepPart[] }) {
  return <>{parts.map((part, i) => typeof part === "string" ? part : <a
    key={i} href={`#${placeOf(part.id)}`}
    onClick={event => {
      event.preventDefault();
      const target = document.getElementById(placeOf(part.id));
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "nearest" });
    }}
  >{part.text}</a>)}</>;
}

/** The page behind a step. An address like "#a1" belongs to the page that shows the diagram, so here it is only named. */
function Behind({ link }: { link: BpmnLink }) {
  return isRelative(link) ? <span>({linkText(link)}: <code>{link.href}</code>)</span>
    : <a href={link.href} target="_blank" rel="noopener noreferrer">{linkText(link)}<span className="sr-only"> (opens in a new tab)</span></a>;
}

function StepList({ steps }: { steps: Step[] }) {
  // The numbers are text, because links and copies name them. The role keeps it a list in Safari without markers.
  return <ol role="list">
    {steps.map(step => <li key={step.id}>
      {step.role && <p className="workbench-step-role">{step.role}</p>}
      <p id={placeOf(step.id)} tabIndex={-1}><span className="workbench-step-number">{step.number}.</span> <Words parts={step.parts} />{step.link && <> <Behind link={step.link} /></>}</p>
      {step.steps.length > 0 && <StepList steps={step.steps} />}
    </li>)}
  </ol>;
}

/** The process as numbered steps, at the level of detail that the drawing shows. */
export function ReadAsSteps({ written }: { written: WrittenSteps }) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function copy() {
    if (timer.current) clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(stepsText(written));
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }
    timer.current = setTimeout(() => setCopyState("idle"), 2000);
  }

  return <section id="workbench-steps" className="workbench-steps" aria-labelledby="workbench-steps-title" tabIndex={0} data-testid="section-steps">
    <div className="workbench-steps-head">
      <h2 id="workbench-steps-title">{written.title}, step by step</h2>
      <button type="button" className="workbench-action" onClick={copy} data-testid="button-copy-steps">
        {copyState === "copied" ? "Copied!" : copyState === "error" ? "Copy failed" : "Copy steps"}
      </button>
      <span role="status" className="sr-only">{copyState === "copied" ? "Steps copied as text." : copyState === "error" ? "The steps could not be copied." : ""}</span>
    </div>
    {written.description && <p>{written.description}</p>}
    {written.about && <p>{written.about}</p>}
    {written.steps.length > 0 ? <StepList steps={written.steps} /> : <p>There are no steps to read yet.</p>}
    {written.notes.map((note, i) => <p key={i}>{note}</p>)}
  </section>;
}
