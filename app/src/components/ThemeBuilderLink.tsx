import { ExternalLinkAnchor } from "@/components/ExternalLinkAnchor";

/** Opens the sister app on its Apply tab. The hash skips its welcome screen. */
const THEME_BUILDER_URL = "https://okhp3.github.io/mermaid-theme-builder/#apply";

/** Link to the sister app that sets the colors of a diagram, process maps included. */
export function ThemeBuilderLink({ className }: { className?: string }) {
  return (
    <ExternalLinkAnchor href={THEME_BUILDER_URL} className={className} data-testid="link-theme-builder">
      Mermaid Theme Builder
    </ExternalLinkAnchor>
  );
}
