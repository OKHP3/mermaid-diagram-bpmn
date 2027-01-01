import { ExternalLinkAnchor } from "@/components/ExternalLinkAnchor";

const NEW_ISSUE = "https://github.com/OKHP3/mermaid-diagram-bpmn/issues/new?template=";

/**
 * Where to say that a diagram reads or draws wrong. The links carry no diagram source:
 * an issue is public, and only the author knows which names have to change first.
 */
export function FeedbackLinks() {
  return (
    <p data-testid="text-feedback">
      Did something draw or read wrong?{" "}
      <ExternalLinkAnchor href={`${NEW_ISSUE}diagram-problem.yml`} className="text-primary underline underline-offset-2">Report the problem</ExternalLinkAnchor>
      {" "}or{" "}
      <ExternalLinkAnchor href={`${NEW_ISSUE}process-question.yml`} className="text-primary underline underline-offset-2">ask how to draw it</ExternalLinkAnchor>.
      {" "}Both open an empty form on GitHub, which needs an account. What you post there is public, so change real names first.
    </p>
  );
}
