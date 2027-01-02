
from pathlib import Path
from datetime import datetime, timezone
import subprocess
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
SITEMAP_FILE = ROOT / "sitemap.xml"
BASE_URL = "https://joynonline.com"

# Pages that should never appear in the sitemap
EXCLUDED_FILES = {
    "app.html",
    "careers-sent.html",
    "deleteaccount.html",
    "formsubmit-test.html",
}

EXCLUDED_DIRS = {
    ".github",
    "error_pages",
    "scripts",
    "gtm-backup-20261206T082834",
}

# Discover existing public HTML pages
pages = []

for file_path in ROOT.rglob("*.html"):
    relative_path = file_path.relative_to(ROOT)

    if any(part in EXCLUDED_DIRS for part in relative_path.parts):
        continue

    if file_path.name in EXCLUDED_FILES:
        continue

    if file_path.name == "index.html":
        url_path = "/"
    else:
        url_path = "/" + relative_path.as_posix()

    pages.append((url_path, file_path))

# Use Git's latest commit date for each page.
# Fall back to file modification date if Git history is unavailable.
def get_lastmod(file_path):
    relative_path = file_path.relative_to(ROOT).as_posix()

    try:
        result = subprocess.run(
            ["git", "log", "-1", "--format=%cI", "--", relative_path],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=True,
        )

        if result.stdout.strip():
            return result.stdout.strip()[:10]

    except (subprocess.CalledProcessError, FileNotFoundError):
        pass

    timestamp = file_path.stat().st_mtime
    return datetime.fromtimestamp(
        timestamp, timezone.utc
    ).date().isoformat()


urlset = ET.Element(
    "urlset",
    xmlns="http://www.sitemaps.org/schemas/sitemap/0.9",
)

for url_path, file_path in sorted(pages):
    url = ET.SubElement(urlset, "url")

    ET.SubElement(url, "loc").text = BASE_URL + url_path
    ET.SubElement(url, "lastmod").text = get_lastmod(file_path)

tree = ET.ElementTree(urlset)
ET.indent(tree, space="  ")
tree.write(SITEMAP_FILE, encoding="UTF-8", xml_declaration=True)

# Validate generated XML
ET.parse(SITEMAP_FILE)

print(f"Sitemap generated successfully: {len(pages)} public pages")

for url_path, _ in sorted(pages):
    print(f"{BASE_URL}{url_path}")
