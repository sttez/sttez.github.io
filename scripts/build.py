"""Build the GitHub Pages site from the five Markdown collections."""

import hashlib
import json
import math
import posixpath
import re
import shutil
import subprocess
import sys
from datetime import date, datetime
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urlsplit, urlunsplit

import yaml
from bs4 import BeautifulSoup
from markdown_it import MarkdownIt

ROOT = Path(__file__).resolve().parents[1]
CATEGORIES = {
    "languages": "编程语言",
    "frameworks": "框架与工具",
    "cs-fundamentals": "计算机基础",
    "practices": "开发实践",
    "tools": "工具与资源",
}
PAGES = ("index.html", "knowledge.html", "editor.html", ".nojekyll")
STATIC = ("station", "assets")
IMAGES = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg", ".bmp", ".ico"}
MD = MarkdownIt("commonmark", {"html": True}).enable(["table", "strikethrough"])


def read_source(file):
    body = file.read_text(encoding="utf-8-sig")
    if not re.match(r"^---[ \t]*(?:\n|$)", body):
        return {}, body
    end = re.search(r"(?m)^---[ \t]*(?:\n|$)", body[3:])
    if not end:
        raise ValueError("YAML 头部缺少结束标记 ---")
    header = body[3:3 + end.start()]
    meta = yaml.safe_load(header) if header.strip() else {}
    if not isinstance(meta, dict):
        raise ValueError("YAML 头部应为键值对")
    if not isinstance(meta.get("draft", False), bool):
        raise ValueError("draft 应为 true 或 false")
    for key in ("title", "description", "cover"):
        if key in meta:
            if not isinstance(meta[key], str) or not meta[key].strip():
                raise ValueError(f"{key} 应为非空字符串")
            meta[key] = meta[key].strip()
    for key in ("date", "updated"):
        if key in meta:
            value = str(meta[key])
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
                raise ValueError(f"{key} 格式应为 YYYY-MM-DD")
            try:
                meta[key] = date.fromisoformat(value).isoformat()
            except ValueError:
                raise ValueError(f"{key} 日期无效 {value}") from None
    tags = meta.get("tags", [])
    if not isinstance(tags, list) or any(not isinstance(t, str) or not t.strip() for t in tags):
        raise ValueError("tags 应为字符串列表，如 [Git, Python]")
    return meta, body[3 + end.end():]


def history(root, file):
    """Keep each commit's local calendar date, including across renames."""
    if (root / ".git").exists() and shutil.which("git"):
        log = subprocess.run(
            ["git", "log", "--follow", "--format=%aI", "--", file.relative_to(root).as_posix()],
            cwd=root, capture_output=True, text=True, check=True,
        ).stdout.splitlines()
        if log:
            return log[-1][:10], log[0][:10]
    day = datetime.fromtimestamp(file.stat().st_mtime).date().isoformat()
    return day, day


def article(root, file, meta, body):
    relative = file.relative_to(root)
    category = CATEGORIES[relative.parts[0]]
    tags = meta.get("tags", [category, *relative.parts[1:-1]])
    first, last = history(root, file)
    published = meta.get("date", first)
    updated = meta.get("updated", max(last, published))
    if updated < published:
        raise ValueError("updated 不能早于 date")

    soup = BeautifulSoup(MD.render(body), "html.parser")
    heading = soup.find("h1", recursive=False)
    title = heading.get_text().strip() if heading else ""
    if heading:
        heading.decompose()

    ids = {tag["id"] for tag in soup.find_all(id=True)}
    for tag in soup.find_all(["h2", "h3", "h4", "h5", "h6"]):
        if tag.has_attr("id"):
            continue
        base = "-".join(tag.get_text().split()) or "section"
        anchor = base
        index = 1
        while anchor in ids:
            anchor = f"{base}-{index}"
            index += 1
        tag["id"] = anchor
        ids.add(anchor)

    text = " ".join(soup.get_text(" ").split())
    words = len(re.findall(r"[\u3400-\u9fff]|[a-zA-Z0-9_]+", text))
    summary = next((" ".join(p.get_text().split()) for p in soup.find_all("p")
                    if p.get_text(strip=True)), text)
    return {
        "path": "/" + relative.with_suffix("").as_posix(),
        "title": meta.get("title", title or file.stem),
        "category": category,
        "tags": list(dict.fromkeys(t.strip() for t in tags)),
        "date": published,
        "updated": updated,
        "description": meta.get("description", summary[:120] + ("…" if len(summary) > 120 else "")),
        "cover": meta.get("cover", ""),
        "wordCount": words,
        "readingTime": max(1, math.ceil(words / 300)),
        "text": text,
        "links": [],
    }, soup, ids


def rewrite_links(record, soup, anchors, files, root):
    """Resolve URLs from the Markdown file before embedding HTML in knowledge.html."""
    current = record["path"]

    def resolve(url, image=False):
        url = url.strip()
        parts = urlsplit(url)
        if parts.scheme or parts.netloc:
            if parts.scheme not in ("", "http", "https", "mailto", "tel"):
                raise ValueError(f"不支持的链接协议 {url}")
            return url
        is_route = url.startswith(("#/", "/knowledge.html#/", "knowledge.html#/"))
        if is_route:
            parts = urlsplit(parts.fragment)

        path = unquote(parts.path)
        if "\\" in path or "\0" in path or ":" in path:
            raise ValueError(f"本地路径无效 {url}")
        parent = posixpath.dirname(current).lstrip("/")
        target = posixpath.normpath(posixpath.join(parent, path)).lstrip("/")
        if target == ".." or target.startswith("../"):
            raise ValueError(f"路径超出站点 {url}")
        if not path:
            target = current.lstrip("/")
        route = "/" + target.removesuffix(".md")
        if not image:
            if is_route and (route in {"/timeline", "/search", "/favorites", "/graph"}
                             or route.startswith("/tag/")):
                return "#" + quote(route)
            if route in anchors and not path.endswith("/"):
                fragment = unquote(parts.fragment) or parse_qs(parts.query).get("id", [""])[0]
                if fragment and fragment not in anchors[route]:
                    raise ValueError(f"找不到文章锚点 {url}")
                if route != current and route not in record["links"]:
                    record["links"].append(route)
                return "#" + quote(route) + ("?id=" + quote(fragment, safe="") if fragment else "")
            folder = target.removesuffix("/README.md")
            prefix = "/" + folder + "/"
            if folder in CATEGORIES or any(note.startswith(prefix) for note in anchors):
                return "#" + quote(prefix)
            if target in ("", ".", "README.md"):
                return "#/"

        source = root / target
        suffix = source.suffix.lower()
        if image and suffix not in IMAGES:
            raise ValueError(f"图片路径无效 {url}")
        if target not in files:
            # Publish only referenced sidecar images, never an entire note directory.
            if (source.relative_to(root).parts[0] not in CATEGORIES or suffix not in IMAGES
                    or not source.is_file() or source.resolve() != source):
                raise ValueError(f"找不到可发布的本地文件 {url}")
            files.add(target)
        return urlunsplit(("", "", quote(target), parts.query, parts.fragment))

    if record["cover"]:
        record["cover"] = resolve(record["cover"], image=True)
    for tag in soup.find_all("img", src=True):
        tag["src"] = resolve(tag["src"], image=True)
    for tag in soup.find_all(["audio", "video", "source", "track"], src=True):
        tag["src"] = resolve(tag["src"])
    for tag in soup.find_all("video", poster=True):
        tag["poster"] = resolve(tag["poster"], image=True)
    for tag in soup.find_all("a", href=True):
        tag["href"] = resolve(tag["href"])
    record["html"] = str(soup)


def write_data(site, records):
    """Keep the first request small. Only the reader needs rendered article bodies."""
    def dump(path, value):
        data = json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        (site / path).write_bytes(data)
        return hashlib.sha256(data).hexdigest()[:16]

    (site / "data/notes").mkdir()
    search, graph = {}, {}
    for note in records:
        path = note["path"]
        search[path] = note.pop("text")
        graph[path] = note.pop("links")
        key = hashlib.sha256(path.encode("utf-8")).hexdigest()[:24]
        target = f"data/notes/{key}.json"
        revision = dump(target, {"html": note.pop("html")})
        note["bodyUrl"] = f"{target}?v={revision}"
    dump("data/articles.json", records)
    dump("data/search.json", search)
    dump("data/graph.json", graph)


def version_assets(site):
    """Give changed assets new cache keys, including nested module imports."""
    def version(path):
        return hashlib.sha256((site / path).read_bytes()).hexdigest()[:16]

    library = site / "station/library.js"
    if library.exists():
        script = library.read_text(encoding="utf-8")
        for ref in ("./graph.js", "data/articles.json", "data/search.json", "data/graph.json"):
            path = "station/graph.js" if ref == "./graph.js" else ref
            script = script.replace(f"'{ref}'", f"'{ref}?v={version(path)}'")
        library.write_text(script, encoding="utf-8", newline="\n")

    def asset(match):
        return f'{match[1]}"{match[2]}?v={version(match[2])}"'

    for page in ("editor.html", "knowledge.html", "index.html"):
        html = (site / page).read_text(encoding="utf-8")
        html = re.sub(r'(href=|src=)"(station/(?:vendor/)?[\w.-]+\.(?:css|js))"', asset, html)
        if page == "knowledge.html":
            html = html.replace('href="editor.html"', f'href="editor.html?v={version("editor.html")}"')
        if page == "index.html":
            html = html.replace("knowledge.html#", f"knowledge.html?v={version('knowledge.html')}#")
        (site / page).write_text(html, encoding="utf-8", newline="\n")


def build(root=ROOT):
    root = root.resolve()
    files = set(PAGES)
    for page in PAGES:
        source = root / page
        if not source.is_file() or source.resolve() != source:
            raise ValueError(f"缺少站点文件 {page}")
    for folder in STATIC:
        for file in (root / folder).rglob("*"):
            if file.is_file() and file.resolve() == file:
                files.add(file.relative_to(root).as_posix())

    articles = []
    anchors = {}
    for folder in CATEGORIES:
        for file in sorted((root / folder).rglob("*.md")):
            relative = file.relative_to(root)
            if (file.name.lower() == "readme.md" or file.resolve() != file or
                    any(part.startswith(("_", ".")) for part in relative.parts)):
                continue
            try:
                meta, body = read_source(file)
                if meta.get("draft"):
                    continue
                record, soup, ids = article(root, file, meta, body)
                anchors[record["path"]] = ids
                articles.append((relative, record, soup))
            except (ValueError, yaml.YAMLError) as error:
                raise ValueError(f"{relative.as_posix()} — {error}") from error

    # Validate all forward references before replacing the previous build.
    for relative, record, soup in articles:
        try:
            rewrite_links(record, soup, anchors, files, root)
        except ValueError as error:
            raise ValueError(f"{relative.as_posix()} — {error}") from error

    site = root / "_site"
    if site.exists():
        shutil.rmtree(site)
    (site / "data").mkdir(parents=True)
    for path in files:
        (site / path).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(root / path, site / path)
    records = [record for _, record, _ in articles]
    records.sort(key=lambda item: item["date"], reverse=True)
    write_data(site, records)
    version_assets(site)
    return len(records)


if __name__ == "__main__":
    try:
        print(f"已生成 _site/，共 {build()} 篇文章。")
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(f"构建失败：{error}")
