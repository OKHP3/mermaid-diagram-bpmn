// @vitest-environment happy-dom
// The Workbench draws Mermaid Theme Builder palettes, so each page that explains the colors has to say where they come from.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { THEME_BUILDER_URL } from "@/components/ThemeBuilderLink";
import About from "@/pages/About";
import Playground from "@/pages/Playground";
import UserGuide from "@/pages/UserGuide";

afterEach(cleanup);

const show = (page: React.ReactNode) =>
  render(<Router hook={memoryLocation({ path: "/" }).hook}>{page}</Router>);

describe("the way to Mermaid Theme Builder", () => {
  it.each([
    ["Workbench", <Playground />],
    ["guide", <UserGuide />],
    ["About page", <About />],
  ])("is on the %s", (_name, page) => {
    show(page);
    const link = screen.getByRole("link", { name: "Mermaid Theme Builder" });
    expect(link.getAttribute("href")).toBe(THEME_BUILDER_URL);
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("stays out of a guided session, which has its own next step", () => {
    show(<Playground processSession={{ source: 'process-map\n  start s "Start"\n  end e "End"\n  s --> e' } as never} />);
    expect(screen.queryByTestId("link-theme-builder")).toBeNull();
  });
});
