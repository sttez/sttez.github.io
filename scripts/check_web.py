"""Report unreachable public references without blocking publication on network errors."""
import json
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlsplit
from bs4 import BeautifulSoup


def check(url):
    result = subprocess.run(
        ['curl', '--proto', '=https,http', '--location', '--max-redirs', '4',
         '--head', '--max-time', '8', '--silent', '--output', os.devnull,
         '--write-out', '%{http_code}', '--', url],
        capture_output=True, text=True,
    )
    if result.returncode or not result.stdout.startswith('2'):
        # Some hosts reject HEAD or require a browser. Keep these warnings advisory.
        print(f'::warning::HTTP {result.stdout} · 请复核 {url}')


if __name__ == '__main__':
    links = set()
    for file in Path('_site/data/notes').glob('*.json'):
        item = json.loads(file.read_text(encoding='utf-8'))
        for tag in BeautifulSoup(item['html'], 'html.parser').select('a[href], img[src], video[src], source[src], audio[src]'):
            url = tag.get('href') or tag.get('src')
            if url and urlsplit(url).scheme in ('https', 'http'):
                links.add(url)
    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(check, sorted(links)))
