/**
 * plugin-installation.test.tsx
 *
 * Tests for the PluginInstallation page consolidation (Task #208).
 *
 * Scope:
 *   - All main sections are present
 *   - Copy button is present on every code block with correct aria-label
 *   - Source and legacy npm installations use their own version pairs
 *   - Browser installation uses the downloadable ES module and the exact CDN pin
 *   - Host-demo link is present and labeled as browser-verified
 *   - Known limits section lists all five expected limits
 *   - Version compatibility table shows the exact MERMAID_VERSION_TARGET
 *   - Resources section includes GitHub repo, issue tracker, and CONTRIBUTING link
 *
 * @vitest-environment happy-dom
 */

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import PluginInstallation from "@/pages/PluginInstallation";
import releaseManifest from "../../public/release-manifest.json";
import { MERMAID_VERSION_TARGET } from "@/lib/bpmn-plugin";

// ── Module mocks ──────────────────────────────────────────────────────────────

// bpmn-plugin has no DOM dependencies; we let it run real to get the actual
// MERMAID_VERSION_TARGET value. No mocks needed.

vi.mock("wouter", () => ({
  Link: ({ href, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>{children}</a>
  ),
  useLocation: () => ["/", vi.fn()],
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

function setup() {
  return render(<PluginInstallation />);
}

// ── Sections present ──────────────────────────────────────────────────────────

describe("PluginInstallation — section presence", () => {
  it("renders the Install section", () => {
    setup();
    expect(screen.getByTestId("section-install")).not.toBeNull();
  });

  it("renders the Mermaid 13 registration section", () => {
    setup();
    expect(screen.getByTestId("code-register").textContent).toContain("import mermaid from 'mermaid/slim'");
  });

  it("renders the Browser-verified demo section", () => {
    setup();
    expect(screen.getByTestId("section-demo")).not.toBeNull();
  });

  it("renders the Version compatibility section", () => {
    setup();
    expect(screen.getByTestId("section-version")).not.toBeNull();
  });

  it("renders the Known limits section", () => {
    setup();
    expect(screen.getByTestId("section-known-limits")).not.toBeNull();
  });

  it("renders the Security level note section", () => {
    setup();
    expect(screen.getByTestId("section-security")).not.toBeNull();
  });

  it("renders the Resources section", () => {
    setup();
    expect(screen.getByTestId("section-resources")).not.toBeNull();
  });
});

// ── Copy buttons ──────────────────────────────────────────────────────────────

describe("PluginInstallation — copy buttons", () => {
  it("install code block has a copy button", () => {
    setup();
    expect(screen.getByTestId("code-install-copy-btn")).not.toBeNull();
  });

  it("install copy button has accessible aria-label", () => {
    setup();
    const btn = screen.getByTestId("code-install-copy-btn");
    expect(btn.getAttribute("aria-label")).toBeTruthy();
    expect(btn.getAttribute("aria-label")!.toLowerCase()).toContain("copy");
  });

  it("register code block has a copy button", () => {
    setup();
    expect(screen.getByTestId("code-register-copy-btn")).not.toBeNull();
  });

  it("render code block has a copy button", () => {
    setup();
    expect(screen.getByTestId("code-render-copy-btn")).not.toBeNull();
  });
});

// ── npm publication status badge ──────────────────────────────────────────────

describe("PluginInstallation installation paths", () => {
  it("pairs the legacy plugin with Mermaid 12 and explains how to fix a Mermaid 13 mismatch", () => {
    setup();
    const legacy = screen.getByRole("link", { name: "plugin 0.1.1 on npm" });
    expect(legacy.getAttribute("href")).toContain("/v/0.1.1");
    const guidance = screen.getByTestId("npm-status-badge").textContent;
    expect(guidance).toContain("only with Mermaid 12.4.1 or earlier");
    expect(guidance).toContain("plugin.parse is not a function");
    expect(guidance).toContain("On Mermaid 13, install plugin 0.2.0 or later");
    expect(screen.getByTestId("code-install-legacy").querySelector("code")?.textContent).toBe(
      "npm install --save-exact @okhp3/mermaid-diagram-bpmn@0.1.1 mermaid@12.4.1",
    );
  });

  it("installs the current release from npm, next to the Mermaid version it was tested with", () => {
    setup();
    expect(screen.getByTestId("code-install").querySelector("code")?.textContent).toBe(
      "npm install mermaid@13.0.0 @okhp3/mermaid-diagram-bpmn@0.4.1",
    );
    expect(screen.getByTestId("code-script-tag").querySelector("code")?.textContent).toContain(
      'src="https://cdn.jsdelivr.net/npm/@okhp3/mermaid-diagram-bpmn@0.4.1"',
    );
  });

  it("installs the source tarball with the current exact Mermaid pin", () => {
    setup();
    expect(screen.getByTestId("code-build-source").textContent).toContain("pnpm plugin:build");
    const command = screen.getByTestId("code-install-source").querySelector("code")?.textContent;
    expect(command).toContain(`npm install --save-exact mermaid@${MERMAID_VERSION_TARGET} `);
    expect(command).toContain(`/lib/bpmn-plugin/okhp3-mermaid-diagram-bpmn-${releaseManifest.pluginVersion}.tgz`);
    expect(command).toMatch(/\.tgz"$/);
  });

  it("uses the standalone ES module and an exact Mermaid CDN pin for the browser", () => {
    setup();
    const download = screen.getByRole("link", { name: "Download the BPMN plugin ES module" });
    expect(download.hasAttribute("download")).toBe(true);
    expect(download.getAttribute("href")).toBe(`${import.meta.env.BASE_URL}bpmn-plugin.mjs`);
    const example = screen.getByRole("link", { name: "Open the standalone browser example" });
    expect(example.getAttribute("href")).toBe(`${import.meta.env.BASE_URL}browser-cdn-example.html`);
    const snippet = screen.getByTestId("code-browser").querySelector("code")?.textContent;
    expect(snippet).toContain("import { bpmnPlugin } from './bpmn-plugin.mjs'");
    expect(snippet).toContain(`mermaid@${MERMAID_VERSION_TARGET}/dist/mermaid.esm.min.mjs`);
  });
});

// ── Browser-verified demo link ────────────────────────────────────────────────

describe("PluginInstallation — host-demo link", () => {
  it("demo section contains a link to the host demo page", () => {
    setup();
    const link = screen.getByTestId("link-host-demo") as HTMLAnchorElement;
    expect(link).not.toBeNull();
    expect(link.href).toContain("mermaid-host-demo");
  });

  it("demo link text describes it as a live demo", () => {
    setup();
    const link = screen.getByTestId("link-host-demo");
    expect(link.textContent!.toLowerCase()).toMatch(/live|demo/);
  });

  it("demo section text mentions 'browser' or 'browser-verified'", () => {
    setup();
    const section = screen.getByTestId("section-demo");
    expect(section.textContent!.toLowerCase()).toContain("browser");
  });
});

// ── Version compatibility ─────────────────────────────────────────────────────

describe("PluginInstallation — version compatibility", () => {
  it("compatibility table is present", () => {
    setup();
    expect(screen.getByTestId("compat-table")).not.toBeNull();
  });

  it("table shows the exact MERMAID_VERSION_TARGET version", () => {
    setup();
    const table = screen.getByTestId("compat-table");
    expect(table.textContent).toContain(MERMAID_VERSION_TARGET);
  });

  it("table row shows 'source-verified' status", () => {
    setup();
    const table = screen.getByTestId("compat-table");
    const rows = Array.from(table.querySelectorAll("tbody tr"), row =>
      Array.from(row.querySelectorAll("th, td"), cell => cell.textContent),
    );
    expect(rows).toContainEqual(["0.4.1", "mermaid@13.0.0", "Published on npm"]);
    expect(rows).toContainEqual([releaseManifest.pluginVersion, `mermaid@${MERMAID_VERSION_TARGET}`, "source-verified"]);
  });
});

// ── Known limits ──────────────────────────────────────────────────────────────

describe("PluginInstallation — known limits", () => {
  it("known limits list is present", () => {
    setup();
    expect(screen.getByTestId("known-limits-list")).not.toBeNull();
  });

  it("'no-xml' limit is present", () => {
    setup();
    expect(screen.getByTestId("known-limit-no-xml")).not.toBeNull();
  });

  it("'node-subset' limit is present", () => {
    setup();
    expect(screen.getByTestId("known-limit-node-subset")).not.toBeNull();
  });

  it("'single-level-pools' limit is present", () => {
    setup();
    expect(screen.getByTestId("known-limit-single-level-pools")).not.toBeNull();
  });

  it("'auto-layout' limit is present", () => {
    setup();
    expect(screen.getByTestId("known-limit-auto-layout")).not.toBeNull();
  });

  it("describes the plugin's scope and strict browser security", () => {
    setup();
    expect(screen.getByTestId("known-limit-descriptive")).not.toBeNull();
    expect(screen.getByTestId("section-security").textContent).toContain("strict");
  });

  it("known limits section links to the issue tracker", () => {
    setup();
    const section = screen.getByTestId("section-known-limits");
    const issueLink = section.querySelector("a[href*='/issues']") as HTMLAnchorElement | null;
    expect(issueLink).not.toBeNull();
    expect(issueLink!.getAttribute("href")).toContain("github.com");
  });
});

// ── Resources ─────────────────────────────────────────────────────────────────

describe("PluginInstallation — resources section", () => {
  it("resources list is present", () => {
    setup();
    expect(screen.getByTestId("resources-list")).not.toBeNull();
  });

  it("GitHub repository link is present", () => {
    setup();
    const list = screen.getByTestId("resources-list");
    const githubLink = list.querySelector("a[href*='github.com/OKHP3/mermaid-diagram-bpmn']");
    expect(githubLink).not.toBeNull();
  });

  it("issue tracker link is present", () => {
    setup();
    const list = screen.getByTestId("resources-list");
    const issueLink = list.querySelector("a[href*='/issues']") as HTMLAnchorElement | null;
    expect(issueLink).not.toBeNull();
    expect(issueLink!.textContent!.toLowerCase()).toMatch(/issue/);
  });

  it("CONTRIBUTING.md link is present", () => {
    setup();
    const list = screen.getByTestId("resources-list");
    const contribLink = list.querySelector("a[href*='CONTRIBUTING']") as HTMLAnchorElement | null;
    expect(contribLink).not.toBeNull();
  });

  it("contributing link text mentions 'contributing' or 'guide'", () => {
    setup();
    const list = screen.getByTestId("resources-list");
    const contribLink = list.querySelector("a[href*='CONTRIBUTING']");
    expect(contribLink!.textContent!.toLowerCase()).toMatch(/contribut|guide/);
  });

  it("host-demo link is also in the resources list", () => {
    setup();
    const list = screen.getByTestId("resources-list");
    const demoLink = list.querySelector("a[href='/mermaid-host-demo']") as HTMLAnchorElement | null;
    expect(demoLink).not.toBeNull();
  });

  it("Mermaid external-diagrams docs link is present", () => {
    setup();
    const list = screen.getByTestId("resources-list");
    const mermaidLink = list.querySelector("a[href*='mermaid.js.org']") as HTMLAnchorElement | null;
    expect(mermaidLink).not.toBeNull();
  });
});
