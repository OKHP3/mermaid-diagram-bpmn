"""Regression checks for YAML block-scalar descriptions in SKILL.md frontmatter."""

import runpy
import tempfile
import unittest
from pathlib import Path


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "gen-skills-readme.py"
parse_frontmatter = runpy.run_path(str(SCRIPT))["parse_frontmatter"]


class BlockScalarTests(unittest.TestCase):
    def test_every_block_scalar_header_reads_the_description(self):
        for header in (">", "|", ">-", "|-", ">+", "|+", ">2", ">-2", ">2-"):
            with self.subTest(header=header), tempfile.TemporaryDirectory() as temp:
                skill = Path(temp) / "SKILL.md"
                skill.write_text(
                    f"---\nname: demo\ndescription: {header}\n"
                    "  First line\n  second line.\nlicense: MIT\n---\n",
                    encoding="utf-8",
                )
                parsed = parse_frontmatter(skill)
                self.assertEqual(parsed["description"], "First line second line.")
                self.assertEqual(parsed["license"], "MIT")

    def test_plain_value_starting_with_a_marker_is_not_a_block(self):
        with tempfile.TemporaryDirectory() as temp:
            skill = Path(temp) / "SKILL.md"
            skill.write_text(
                '---\nname: demo\ndescription: ">- literal"\n---\n', encoding="utf-8"
            )
            self.assertEqual(parse_frontmatter(skill)["description"], ">- literal")


if __name__ == "__main__":
    unittest.main()
