"""Verify the eight public input trees without checking them out or running their code."""
import csv
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import zipfile

DATA = Path(__file__).resolve().parents[1] / "docs" / "mermaid-source-coverage.json"
BASE = "afe09162005531a88b85c901b26b3184ca15b9cf:docs/mermaid-repository-review/"


def git(root, *args):
    return subprocess.check_output(["git", "-C", str(root), *args])


def check(condition, message):
    if not condition:
        raise ValueError(message)


def verify(root, source, rows):
    name = source["repository"]
    commit = source["commit"]
    tree = git(root, "rev-parse", commit + "^{tree}").decode().strip()
    check(tree == source["tree"], name + " tree changed")
    expected = {r["path"]: r for r in csv.DictReader(io.StringIO(rows.decode()), delimiter="\t")}
    check(len(expected) == source["unchanged"] + sum(d["status"] == "modified" for d in source["delta"]), name)
    for row in source["delta"]:
        path = row["path"]
        check(row["status"] == ("modified" if path in expected else "added"), path)
        expected[path] = row
    index = hashlib.sha256()
    total = 0
    entries = git(root, "ls-tree", "-r", "-z", commit).split(b"\0")[:-1]
    check(len(entries) == len(expected) == source["paths"], name + " path count")
    with subprocess.Popen(["git", "-C", str(root), "cat-file", "--batch"],
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE) as reader:
        for entry in entries:
            metadata, path = entry.decode().split("\t", 1)
            row = expected.pop(path)
            oid = row["object"]
            check(metadata == row["mode"] + " blob " + oid, path)
            reader.stdin.write((oid + "\n").encode())
            reader.stdin.flush()
            size = int(row["bytes"])
            check(reader.stdout.readline() == f"{oid} blob {size}\n".encode(), path)
            payload = reader.stdout.read(size)
            check(reader.stdout.read(1) == b"\n", path)
            digest = hashlib.sha256(payload).hexdigest()
            check(digest == row["sha256"], path)
            index.update(f"{row['mode']}\t{path}\t{digest}\n".encode())
            total += size
        reader.stdin.close()
        check(reader.wait() == 0, name)
    check(not expected and index.hexdigest() == source["contentDigest"], name + " content digest")
    check(total == source["bytes"], name + " byte count")
    print(f"{name}  {len(entries):,} paths  {total:,} bytes", flush=True)
    return len(entries), total


def main():
    sources = json.loads(DATA.read_text(encoding="utf-8"))["sources"]
    roots = dict(arg.split("=", 1) for arg in sys.argv[1:])
    check(len(sources) == 8 and set(roots) == {s["repository"] for s in sources},
          "Supply one owner/repository=local-path argument per source in " + DATA.name)
    reference = roots["OKHP3/first-diagram-is-a-liar"]
    baseline = {s["repository"]: s for s in json.loads(git(reference, "show", BASE + "coverage.json"))}
    paths = size = 0
    with zipfile.ZipFile(io.BytesIO(git(reference, "show", BASE + "coverage-ledgers.zip"))) as archive:
        for source in sources:
            name = source["repository"]
            previous = baseline[name]
            check(source["baseline"] == previous["commit"], name)
            rows = archive.read(previous["ledger"])
            check(hashlib.sha256(rows).hexdigest() == previous["ledgerSha256"], name)
            count, amount = verify(roots[name], source, rows)
            paths += count
            size += amount
    print(f"Verified {paths:,} paths and {size:,} bytes.")


if __name__ == "__main__":
    main()
