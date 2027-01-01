import { useEffect } from "react";

/** The title of a fixed page. Use the one in scripts/page-previews.mjs, which writes the HTML file for a direct link. */
export function usePageTitle(title: string): void {
  useEffect(() => { document.title = `${title} | BPMN for Mermaid`; }, [title]);
}
