import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from urllib.parse import quote

from scripts.build import build


class BuildTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.site = self.root / "_site"
        for path in ["index.html", "knowledge.html", "editor.html", ".nojekyll", "station/app.js", "assets/a.jpg"]:
            self.write(path, "public")

    def write(self, path, content):
        file = self.root / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(content, encoding="utf-8")

    def records(self):
        count = build(self.root)
        records = json.loads((self.site / "data/articles.json").read_text(encoding="utf-8"))
        self.assertEqual(count, len(records))
        search = json.loads((self.site / "data/search.json").read_text(encoding="utf-8"))
        graph = json.loads((self.site / "data/graph.json").read_text(encoding="utf-8"))
        for note in records:
            self.assertTrue({"html", "text", "links"}.isdisjoint(note))
            file = self.site / note["bodyUrl"].split("?")[0]
            note.update(json.loads(file.read_text(encoding="utf-8")))
            note["text"] = search[note["path"]]
            note["links"] = graph[note["path"]]
        return records

    def test_publish_only_public_files_and_remove_stale_output(self):
        for path in ["README.md", "tools/README.md", "languages/_sidebar.md",
                     "practices/_private/hidden.md", "scripts/file.py", "secrets.txt"]:
            self.write(path, "private")
        self.write("languages/note.md", "正文")
        self.assertEqual(self.records()[0]["title"], "note")
        self.write("languages/note.md", "---\ndraft: true\n---\n![draft](absent.png)")
        self.assertEqual(self.records(), [])
        output = {f.relative_to(self.site).as_posix() for f in self.site.rglob("*") if f.is_file()}
        self.assertEqual(output, {"index.html", "knowledge.html", "editor.html", ".nojekyll", "station/app.js",
                                  "assets/a.jpg", "data/articles.json", "data/search.json", "data/graph.json"})

    def test_cache_versions_follow_changes(self):
        self.write("index.html", '<a href="knowledge.html#/">Notes</a>')
        self.write("knowledge.html", '<link href="station/notes.css"><script src="station/library.js"></script>')
        self.write("station/notes.css", "body{color:red}")
        self.write("station/library.js", "import './graph.js'; fetch('data/articles.json')")
        self.write("station/graph.js", "export {}")

        def output():
            self.records()
            return tuple((self.site / name).read_text(encoding="utf-8")
                         for name in ["index.html", "knowledge.html", "station/library.js"])

        first = output()
        self.assertIn("knowledge.html?v=", first[0])
        self.assertIn("station/notes.css?v=", first[1])
        self.assertIn("station/library.js?v=", first[1])
        self.assertIn("graph.js?v=", first[2])
        self.assertIn("articles.json?v=", first[2])
        self.assertEqual(first, output())
        self.write("station/notes.css", "body{color:blue}")
        second = output()
        self.assertNotEqual(first[0], second[0])
        self.assertNotEqual(first[1], second[1])
        self.assertEqual(first[2], second[2])
        self.write("tools/new.md", "# New")
        third = output()
        for before, after in zip(second, third):
            self.assertNotEqual(before, after)

    def test_editor_assets_and_cache(self):
        self.write("knowledge.html", '<a href="editor.html">Write</a>')
        self.write("editor.html", '<script src="station/vendor/preview.min.js"></script>')
        self.write("station/vendor/preview.min.js", "first")
        self.records()
        before = (self.site / "knowledge.html").read_text()
        self.assertIn("editor.html?v=", before)
        self.assertIn("preview.min.js?v=", (self.site / "editor.html").read_text())
        self.write("station/vendor/preview.min.js", "second")
        self.records()
        self.assertNotEqual(before, (self.site / "knowledge.html").read_text())

    def test_optional_metadata_and_rendering(self):
        body = "# My **first** note\n\n初次写作 Python\n\n| A |\n| - |\n| B |\n\n~~~py\nprint(1)\n~~~\n"
        self.write("languages/编程/Python/例子.md", body)
        note, = self.records()
        self.assertEqual(note["path"], "/languages/编程/Python/例子")
        self.assertEqual(note["title"], "My first note")
        self.assertEqual(note["tags"], ["编程语言", "编程", "Python"])
        self.assertEqual(note["description"], "初次写作 Python")
        self.assertIn("<table>", note["html"])
        self.assertIn('class="language-py"', note["html"])
        self.assertNotIn("<h1>", note["html"])
        self.assertNotIn("<table>", note["text"])
        self.assertEqual(note["readingTime"], 1)
        self.assertEqual(note["wordCount"], 9)

    def test_front_matter_and_media(self):
        self.write("assets/sample.mp4", "video")
        self.write("tools/图.png", "image")
        body = ('# 旧标题\n\n![图](图.png)\n\n<video src="../assets/sample.mp4" '
                'poster="/assets/a.jpg" controls></video>\n')
        self.write("tools/demo.md", """\ufeff---
title: 新标题
date: 2024-03-01
updated: '2024-04-01'
tags: [Git, 视频, Git]
description: 文章简介
cover: /assets/a.jpg
---
""" + body)
        note, = self.records()
        self.assertEqual(note["title"], "新标题")
        self.assertEqual(note["date"], "2024-03-01")
        self.assertEqual(note["updated"], "2024-04-01")
        self.assertEqual(note["tags"], ["Git", "视频"])
        self.assertEqual(note["description"], "文章简介")
        self.assertEqual(note["cover"], "assets/a.jpg")
        self.assertIn('src="assets/sample.mp4"', note["html"])
        self.assertIn(quote("tools/图.png"), note["html"])
        self.assertTrue((self.site / "tools/图.png").exists())
        self.assertFalse((self.site / "tools/demo.md").exists())

    def test_links_and_anchors(self):
        self.write("tools/目录/工具.md", "## 启动 测试\n\n## 启动 测试\n\n[自引用](#启动-测试)")
        self.write("practices/web/a.md", """[转到](../../tools/目录/工具.md#启动-测试-1)
[重复](/tools/目录/工具)
<a href="#/tools/目录/工具">原生链接</a>
[分类](/tools/README.md)
[子目录](/tools/目录/)
[时间线](#/timeline)
[外链](https://example.org/note.md)""")
        records = {note["path"]: note for note in self.records()}
        note = records["/practices/web/a"]
        self.assertEqual(note["links"], ["/tools/目录/工具"])
        self.assertEqual(records["/tools/目录/工具"]["links"], [])
        self.assertIn("#" + quote("/tools/目录/工具") + "?id=" + quote("启动-测试-1"), note["html"])
        self.assertIn('href="#/tools/"', note["html"])
        self.assertIn('href="#/tools/' + quote("目录") + '/"', note["html"])
        self.assertIn('href="#/timeline"', note["html"])
        self.assertIn('href="https://example.org/note.md"', note["html"])

    def test_invalid_metadata_and_broken_links_report_source_file(self):
        self.write("tools/private.md", "---\ndraft: true\n---\n")
        for body in [
            "---\ntitle: no end marker", "---\ntags: [broken\n---",
            "---\ndate: 2023-02-29\n---", "---\ntags: Python\n---",
            "---\nupdated: 2024-1-1\n---", "---\ndraft: 'false'\n---",
            "---\ncover: /assets/missing.png\n---",
            "[缺失](note.md)", "[草稿](private.md)", "[缺少锚点](#missing)",
            "![图](missing.png)", '<img src="../assets/missing.svg">', "[越界](../../temp.txt)",
        ]:
            with self.subTest(body=body):
                self.write("tools/note1.md", body)
                with self.assertRaisesRegex(ValueError, "tools/note1.md"):
                    self.records()

    @unittest.skipUnless(shutil.which("git"), "Git unavailable")
    def test_git_dates(self):
        def git(*args, **env):
            subprocess.run(["git", *args], cwd=self.root, capture_output=True,
                           check=True, env={**os.environ, **env})

        git("init")
        for day in ("2023-01-02", "2024-02-01"):
            self.write("tools/history.md", day)
            git("add", "--", "tools/history.md")
            git("-c", "user.name=Test", "-c", "user.email=test@example.org",
                "commit", "--no-gpg-sign", "-m", "test", GIT_AUTHOR_DATE=day + "T00:01:00+0800")
        note, = self.records()
        self.assertEqual(note["date"], "2023-01-02")
        self.assertEqual(note["updated"], "2024-02-01")
