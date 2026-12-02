import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import SearchMix from "../index.js";
import { scanDirectorySync } from "../lib/scanner.js";

describe("scanDirectorySync", () => {
  let root;
  let outside;

  const scan = (options) => scanDirectorySync(root, options)
    .map(file => path.relative(root, file).split(path.sep).join("/"))
    .sort();

  before(() => {
    const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "searchmix-scanner-")));
    root = path.join(base, "root");
    outside = path.join(base, "outside");

    for (const file of [
      "a.md",
      "b.txt",
      "ignored.js",
      "sub/c.markdown",
      "sub/deep/d.pdf",
      "sub/talk.srt",
      "sub/node_modules/pkg/nested.md",
      "node_modules/pkg/readme.md",
      "drafts/e.md",
      "folder.md/f.md",
      ".hidden/g.md",
      ".dot.md",
    ]) {
      const target = path.join(root, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, "# Title\n");
    }
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, "linked.md"), "# Linked\n");
    fs.symlinkSync(outside, path.join(root, "sub", "link"));
    fs.symlinkSync(root, path.join(root, "sub", "loop"));
    fs.symlinkSync(path.join(base, "missing.md"), path.join(root, "broken.md"));
  });

  after(() => {
    fs.rmSync(path.dirname(root), { recursive: true, force: true });
  });

  it("finds supported files, follows symlinked directories and skips excluded ones", () => {
    assert.deepStrictEqual(scan(), [
      "a.md",
      "b.txt",
      "drafts/e.md",
      "folder.md/f.md",
      "sub/c.markdown",
      "sub/deep/d.pdf",
      "sub/link/linked.md",
      "sub/talk.srt",
    ]);
  });

  it("excludes by glob pattern and by absolute path", () => {
    assert.deepStrictEqual(scan({ exclude: ["sub/**", path.join(root, "drafts"), "node_modules"] }), [
      "a.md",
      "b.txt",
      "folder.md/f.md",
    ]);
  });

  it("stays in the top directory when not recursive", () => {
    assert.deepStrictEqual(scan({ recursive: false }), ["a.md", "b.txt"]);
  });
});

describe("getMultiple", () => {
  let base;
  let searcher;

  before(async () => {
    base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "searchmix-multiple-")));
    for (const file of ["journals/2025-05-01.md", "journals/2025-06-01.md", "notes/idea.md"]) {
      const target = path.join(base, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, `# ${file}\n\nBody of ${file}.\n`);
    }
    searcher = new SearchMix({ dbPath: path.join(base, "test.db") });
    await searcher.addDocument(base);
  });

  after(() => {
    searcher.close();
    fs.rmSync(base, { recursive: true, force: true });
  });

  it("returns the indexed documents whose path matches the pattern", () => {
    const paths = (pattern) => searcher.getMultiple(pattern).map(doc => path.relative(base, doc.path)).sort();

    assert.deepStrictEqual(paths(path.join(base, "journals/2025-05*.md")), ["journals/2025-05-01.md"]);
    assert.deepStrictEqual(paths(path.join(base, "**/*.md")), [
      "journals/2025-05-01.md",
      "journals/2025-06-01.md",
      "notes/idea.md",
    ]);
    assert.deepStrictEqual(paths(path.join(base, "missing/*.md")), []);
  });
});
