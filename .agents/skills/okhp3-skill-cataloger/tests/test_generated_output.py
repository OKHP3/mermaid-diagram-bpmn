"""End-to-end checks for links, freshness and unchanged runs."""

import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from urllib.parse import unquote


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "gen-skills-readme.py"
MARKERS = "<!-- SKILLS_CATALOG_START -->\n<!-- SKILLS_CATALOG_END -->\n"
FAMILY_MARKERS = "<!-- FAMILIES_TABLE_START -->\n<!-- FAMILIES_TABLE_END -->\n"


class GeneratedOutputTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def skill(self, path, version="1.0.0", description="A demo skill."):
        folder = self.root / path
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "SKILL.md").write_text(
            f"---\nname: {folder.name}\ndescription: {description}\n"
            f'metadata:\n  version: "{version}"\n---\n', encoding="utf-8")

    def write(self, path, text):
        target = self.root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding="utf-8")
        return target

    def run_tool(self, *args, code=0):
        result = subprocess.run(
            [sys.executable, str(SCRIPT), *args], cwd=self.root,
            capture_output=True, text=True, encoding="utf-8", check=False)
        self.assertEqual(result.returncode, code, result.stdout + result.stderr)
        return result

    def assert_links_resolve(self, path, count):
        file = self.root / path
        links = re.findall(r"\]\(([^)]+SKILL\.md)\)", file.read_text(encoding="utf-8"))
        self.assertEqual(len(links), count)
        for link in links:
            self.assertTrue((file.parent / unquote(link)).is_file(), link)

    def test_links_start_from_the_output_file(self):
        for name in ("alpha", "beta"):
            self.skill(f"skills/{name}")
        for target in ("skills/README.md", "README.md", "docs/deep/skills.md"):
            with self.subTest(target=target):
                self.write(target, MARKERS)
                self.run_tool("--skills-dir", "skills", "--mode", "project",
                              "--output", target)
                self.assert_links_resolve(target, 2)
        root_text = (self.root / "README.md").read_text(encoding="utf-8")
        self.assertIn("(skills/alpha/SKILL.md)", root_text)

    def test_full_links_start_from_the_output_file(self):
        self.skill("family/alpha")
        self.run_tool("--full")
        self.assert_links_resolve("README.md", 1)
        self.run_tool("--full", "--output", "docs/catalog.md")
        self.assert_links_resolve("docs/catalog.md", 1)

    def test_links_with_spaces_or_an_absolute_skills_path(self):
        self.skill("my skills/alpha")
        self.write("README.md", MARKERS)
        self.run_tool("--skills-dir", str(self.root / "my skills"), "--mode",
                      "project", "--output", "README.md")
        self.assert_links_resolve("README.md", 1)

    def test_check_current_follows_a_version_change(self):
        args = ("--skills-dir", "skills", "--mode", "project")
        self.skill("skills/alpha")
        self.write("skills/README.md", MARKERS)
        self.run_tool(*args, "--check-current", code=1)
        self.run_tool(*args)
        self.run_tool(*args, "--check-current")
        self.skill("skills/alpha", version="1.1.0")
        before = (self.root / "skills/README.md").read_bytes()
        result = self.run_tool(*args, "--check-current", code=1)
        self.assertIn("README.md", result.stderr)
        self.assertEqual((self.root / "skills/README.md").read_bytes(), before)
        self.run_tool(*args, "--check")

    def test_check_current_covers_every_full_mode_file(self):
        self.write("README.md", FAMILY_MARKERS + MARKERS)
        self.skill("one/alpha")
        self.skill("two/beta")
        self.run_tool("--full")
        self.run_tool("--full", "--check-current")
        for path in ("README.md", "one/FAMILY.md", ".catalog-meta.json"):
            with self.subTest(path=path):
                file = self.root / path
                saved = file.read_bytes()
                file.write_text(
                    saved.decode("utf-8").replace("1.0.0", "0.9.0")
                    .replace('"skill_count": 2', '"skill_count": 3'), encoding="utf-8")
                result = self.run_tool("--full", "--check-current", code=1)
                self.assertIn(path, result.stderr)
                file.write_bytes(saved)
        self.run_tool("--full", "--check-current")

    def test_unchanged_run_leaves_files_alone(self):
        self.write("README.md", FAMILY_MARKERS + MARKERS)
        self.skill("one/alpha")
        self.skill("two/beta")
        self.run_tool("--full")
        # An older release wrote this one. Its version alone is no change.
        family = self.root / "two/FAMILY.md"
        family.write_text(re.sub(r"cataloger v[\d.]+", "cataloger v1.0.0",
                                 family.read_text(encoding="utf-8")), encoding="utf-8")
        paths = ("README.md", "one/FAMILY.md", "two/FAMILY.md", ".catalog-meta.json")
        old = {path: (self.root / path).read_bytes() for path in paths}
        self.run_tool("--full")
        for path in paths:
            self.assertEqual((self.root / path).read_bytes(), old[path], path)
        self.skill("one/alpha", version="2.0.0")
        self.run_tool("--full")
        self.assertNotEqual((self.root / "one/FAMILY.md").read_bytes(), old["one/FAMILY.md"])
        self.assertEqual((self.root / "two/FAMILY.md").read_bytes(), old["two/FAMILY.md"])

    def test_generated_files_carry_no_dates(self):
        self.write("README.md", FAMILY_MARKERS + MARKERS)
        self.write(".agents/skills/README.md", MARKERS)
        self.skill("one/alpha")
        self.skill(".agents/skills/beta")
        self.run_tool("--full")
        self.run_tool()
        for path in ("README.md", "one/FAMILY.md", ".catalog-meta.json",
                     ".agents/skills/README.md", ".agents/skills/.catalog-meta.json"):
            text = (self.root / path).read_text(encoding="utf-8")
            self.assertNotRegex(text, r"\b20\d\d\b|\d\d:\d\d", path)

    def test_dates_from_an_older_release_are_removed_once(self):
        args = ("--skills-dir", "skills", "--mode", "project")
        self.skill("skills/alpha")
        readme = self.write("skills/README.md", MARKERS)
        self.run_tool(*args)
        clean = readme.read_bytes()
        readme.write_text(readme.read_text(encoding="utf-8").replace(
            "***1** skill", "*Catalog last updated: **January 2, 2020** &nbsp;·&nbsp; **1** skill"),
            encoding="utf-8")
        self.assertNotEqual(readme.read_bytes(), clean)
        self.run_tool(*args, "--check-current", code=1)
        self.run_tool(*args)
        self.assertEqual(readme.read_bytes(), clean)

    def test_text_after_the_markers_does_not_grow(self):
        self.skill("skills/alpha")
        self.skill("one/alpha")
        after = "\n\n\nAfter\n\n"
        for args, target in (
            (("--skills-dir", "skills", "--mode", "project"), "skills/README.md"),
            (("--full",), "README.md"),
        ):
            with self.subTest(target=target):
                self.write(target, MARKERS + after + FAMILY_MARKERS + after)
                self.run_tool(*args)
                old = (self.root / target).read_bytes()
                self.run_tool(*args, "--check-current")
                self.run_tool(*args)
                self.assertEqual((self.root / target).read_bytes(), old)

    def test_check_current_sees_changes_outside_the_markers(self):
        args = ("--skills-dir", "skills", "--mode", "project")
        self.skill("skills/alpha")
        readme = self.write("skills/README.md", MARKERS)
        self.run_tool(*args)
        readme.write_text(readme.read_text(encoding="utf-8") + "\n\n", encoding="utf-8")
        self.run_tool(*args, "--check-current", code=1)

    def test_description_that_looks_like_a_date_line_still_updates(self):
        args = ("--skills-dir", "skills", "--mode", "project")
        self.write("skills/README.md", MARKERS)
        for word in ("one", "two"):
            self.skill("skills/alpha", description=f"Shows updated: **{word}** here")
            self.run_tool(*args, "--check-current", code=1)
            self.run_tool(*args)
            self.assertIn(word, (self.root / "skills/README.md").read_text(encoding="utf-8"))

    def test_reversed_markers_are_an_error(self):
        self.skill("skills/alpha")
        self.skill("one/alpha")
        swapped = "".join(reversed(MARKERS.splitlines(keepends=True)))
        swapped_families = "".join(reversed(FAMILY_MARKERS.splitlines(keepends=True)))
        for args, target, text in (
            (("--skills-dir", "skills"), "skills/README.md", swapped),
            (("--full",), "README.md", swapped),
            (("--full",), "README.md", MARKERS + swapped_families),
        ):
            with self.subTest(args=args, text=text):
                file = self.write(target, text)
                for flags in ((), ("--check-current",), ("--dry-run",)):
                    self.assertIn("wrong order", self.run_tool(*args, *flags, code=1).stderr)
                self.assertEqual(file.read_text(encoding="utf-8"), text)
                self.assertFalse((self.root / "one/FAMILY.md").exists())

    def test_a_single_marker_is_an_error_and_keeps_the_text(self):
        self.skill("one/alpha")
        for block in (MARKERS, FAMILY_MARKERS):
            for marker in block.splitlines():
                with self.subTest(marker=marker):
                    text = f"intro\n{marker}\nMY TEXT\n"
                    readme = self.write("README.md", text)
                    result = self.run_tool("--full", code=1)
                    self.assertIn("Only one marker", result.stderr)
                    self.assertEqual(readme.read_text(encoding="utf-8"), text)

    def test_dry_run_names_every_readme_it_would_delete(self):
        self.skill("one/alpha")
        self.run_tool("--full")
        self.write("one/README.md", "# one\n\nA later introduction.\n")
        self.assertIn("absorb and delete", self.run_tool("--full", "--dry-run").stdout)
        self.run_tool("--full")
        self.assertFalse((self.root / "one/README.md").exists())
        self.assertIn("A later introduction.",
                      (self.root / "one/FAMILY.md").read_text(encoding="utf-8"))

    def test_symlinked_package_keeps_its_visible_path(self):
        self.skill("elsewhere/alpha")
        self.write("skills/README.md", MARKERS)
        try:
            (self.root / "skills/alpha").symlink_to(
                self.root / "elsewhere/alpha", target_is_directory=True)
        except OSError:
            self.skipTest("symlinks are not available")
        self.run_tool("--skills-dir", "skills", "--mode", "project")
        self.assertIn("(alpha/SKILL.md)",
                      (self.root / "skills/README.md").read_text(encoding="utf-8"))

    def test_families_table_links_and_rows(self):
        self.skill("my fam/alpha")
        self.write("my fam/README.md", "# x\n\nFirst line of the summary\nand | a second.\n")
        self.write("docs/catalog.md", FAMILY_MARKERS + MARKERS)
        self.run_tool("--full", "--output", "docs/catalog.md")
        text = (self.root / "docs/catalog.md").read_text(encoding="utf-8")
        self.assertIn("](../my%20fam/FAMILY.md)", text)
        self.assertIn("First line of the summary and \\| a second. |", text)
        self.run_tool("--full", "--output", "docs/catalog.md", "--check-current")

    def test_repo_name_updates_metadata_only_when_passed(self):
        args = ("--skills-dir", "skills", "--mode", "project")
        self.skill("skills/alpha")
        self.write("skills/README.md", MARKERS)
        self.run_tool(*args, "--repo-name", "first")
        self.run_tool(*args)
        meta = self.root / "skills/.catalog-meta.json"
        self.assertEqual(json.loads(meta.read_text(encoding="utf-8"))["repo"], "first")
        self.run_tool(*args, "--repo-name", "second")
        self.assertEqual(json.loads(meta.read_text(encoding="utf-8"))["repo"], "second")

    def test_full_mode_refuses_a_categorized_skills_folder(self):
        self.skill("skills/group/alpha")
        result = self.run_tool("--full", code=1)
        self.assertIn("--skills-dir skills --mode library", result.stderr)

    def test_json_cannot_hide_a_check(self):
        self.skill("skills/alpha")
        self.run_tool("--skills-dir", "skills", "--json", "--check-current", code=2)

    def test_dry_run_reports_unchanged_files(self):
        self.skill("one/alpha")
        self.assertIn("Would create", self.run_tool("--full", "--dry-run").stdout)
        self.run_tool("--full")
        result = self.run_tool("--full", "--dry-run").stdout
        self.assertIn("Would leave unchanged: README.md", result)
        self.assertIn("leave 1 FAMILY.md file(s) unchanged", result)

    def test_full_mode_refuses_a_flat_skills_folder(self):
        self.skill("skills/alpha")
        readme = self.write("README.md", MARKERS)
        for flags in ((), ("--check",), ("--dry-run",), ("--check-current",)):
            with self.subTest(flags=flags):
                result = self.run_tool("--full", *flags, code=1)
                self.assertIn("--skills-dir skills --mode project", result.stderr)
        self.assertEqual(readme.read_text(encoding="utf-8"), MARKERS)
        self.assertFalse((self.root / "skills/FAMILY.md").exists())

    def test_full_mode_accepts_a_skills_mirror_beside_families(self):
        self.skill("skills/alpha")
        self.skill("family/alpha")
        self.run_tool("--full")
        self.assertFalse((self.root / "skills/FAMILY.md").exists())

    def test_pipe_in_a_description_stays_in_its_cell(self):
        self.skill("skills/alpha", description="Reads a | b and c.")
        self.write("skills/README.md", MARKERS)
        self.run_tool("--skills-dir", "skills", "--mode", "project")
        text = (self.root / "skills/README.md").read_text(encoding="utf-8")
        row = next(line for line in text.splitlines() if line.startswith("| [alpha]"))
        self.assertEqual(len(re.findall(r"(?<!\\)\|", row)), 5)
        listing = json.loads(self.run_tool("--skills-dir", "skills", "--json").stdout)
        self.assertEqual(listing[0]["description"], "Reads a | b and c.")

    def test_text_outside_the_markers_is_kept(self):
        self.skill("skills/alpha")
        self.write("README.md", "# Title\n\nIntro\n\n" + MARKERS + "\nAfter\n")
        self.run_tool("--skills-dir", "skills", "--mode", "project",
                      "--output", "README.md")
        data = (self.root / "README.md").read_bytes()
        self.assertTrue(data.startswith(b"# Title\n\nIntro\n\n"))
        self.assertTrue(data.endswith(b"\nAfter\n"))
        self.assertNotIn(b"\r\n", data)


if __name__ == "__main__":
    unittest.main()
