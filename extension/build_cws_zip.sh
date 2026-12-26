#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
OUT_DIR="${1:-/tmp}"
mkdir -p "$OUT_DIR"

echo "[1/5] Validating Chrome/Edge & Firefox MV3 manifests, 11 _locales & icons..."
python3 - "$DIR" <<'PY'
import json, sys
from pathlib import Path
from PIL import Image

root = Path(sys.argv[1])
expected_locales = ["en", "ru", "zh_TW", "zh_CN", "es", "pt_BR", "ja", "de", "tr", "vi", "id"]
forbidden_brands = (
    "YouTube", "TikTok", "RedNote", "Xiaohongshu", "LinkedIn", "Amazon",
    "Pinduoduo", "Instagram", "Shopee", "Google", "Threads", "Reddit",
    "GitHub", "Bilibili", "Douyin", "ChatGPT", "Claude", "DeepSeek",
)

for fn in ("manifest.json", "manifest.firefox.json"):
    m = json.loads((root / fn).read_text(encoding="utf-8"))
    assert m["manifest_version"] == 3, f"{fn}: must be MV3"
    assert m.get("default_locale") == "en", f"{fn}: missing default_locale=en"
    assert m["name"] == "__MSG_extName__", f"{fn}: name must use __MSG_extName__"
    assert m["description"] == "__MSG_extDesc__", f"{fn}: description must use __MSG_extDesc__"
    assert set(m["permissions"]) == {"activeTab", "storage", "clipboardWrite"}, m["permissions"]
    if fn == "manifest.firefox.json":
        gecko = m["browser_specific_settings"]["gecko"]
        assert gecko["id"] == "extension@everyinfra.com"
        assert gecko["data_collection_permissions"]["required"] == ["none"]
    for sz, rel in m["icons"].items():
        p = root / rel
        assert p.exists(), f"Missing icon: {p}"
        im = Image.open(p)
        assert im.size == (int(sz), int(sz)), f"Icon {rel} size {im.size} != {(int(sz), int(sz))}"
    print(f"OK {fn} v{m['version']} (i18n default_locale=en) + {len(m['icons'])} icons verified")

locales_dir = root / "_locales"
assert locales_dir.is_dir(), "Missing _locales directory"
for loc in expected_locales:
    msg_file = locales_dir / loc / "messages.json"
    assert msg_file.exists(), f"Missing locale file: {msg_file}"
    data = json.loads(msg_file.read_text(encoding="utf-8"))
    for key in ("extName", "extDesc", "extActionTitle"):
        assert key in data and isinstance(data[key].get("message"), str) and data[key]["message"].strip(), f"{loc}: missing {key}"
    name_len = len(data["extName"]["message"])
    desc_len = len(data["extDesc"]["message"])
    assert name_len <= 45, f"{loc}: extName too long ({name_len} > 45): {data['extName']['message']}"
    assert desc_len <= 132, f"{loc}: extDesc too long ({desc_len} > 132): {data['extDesc']['message']}"
    combined = (data["extName"]["message"] + " " + data["extDesc"]["message"]).lower()
    for brand in forbidden_brands:
        assert brand.lower() not in combined, f"{loc}: Yellow Argon guard failed for '{brand}'"
print(f"OK all {len(expected_locales)} _locales verified (extName<=45, extDesc<=132, 0 brand spam)")
PY

echo "[2/5] Running 22-case 16-platform url_matcher.js unit tests..."
node - "$DIR/url_matcher.js" <<'JS'
const assert = require("assert");
const { matchTabUrl, buildCodeSnippets } = require(process.argv[2]);

const cases = [
  ["https://www.youtube.com/watch?v=9bZkp7q19f0", "youtube", "transcript", "url"],
  ["https://www.tiktok.com/@openai/video/7321000000000000000", "tiktok", "transcript", "url"],
  ["https://www.instagram.com/openai/", "instagram", "profile", "username"],
  ["https://www.xiaohongshu.com/explore/65a1b2c3d4e5f60708090a0b", "xiaohongshu", "note", "url"],
  ["https://www.linkedin.com/company/stripe/", "linkedin", "company_profile", "company"],
  ["https://www.linkedin.com/in/satyanadella/", "linkedin", "person_profile", "username"],
  ["https://www.amazon.com/dp/B0D1XD1ZV3", "amazon", "profile", "url"],
  ["https://mobile.yangkeduo.com/goods.html?goods_id=1234567890", "pinduoduo", "subsidy_check", "product_ids"],
  ["https://www.douyin.com/video/7321000000000000000", "douyin", "transcript", "url"],
  ["https://www.bilibili.com/video/BV1GJ411x7h7/", "bilibili", "subtitles", "url"],
  ["https://x.com/OpenAI/status/1865000000000000000", "twitter", "post", "id"],
  ["https://x.com/OpenAI", "twitter", "profile", "username"],
  ["https://www.reddit.com/r/LocalLLaMA/comments/1h9abcd/example_post/", "reddit", "post_detail", "url"],
  ["https://www.reddit.com/r/MachineLearning/", "reddit", "subreddit_posts", "subreddit"],
  ["https://www.threads.net/@zuck/post/C9abcdef123", "threads", "post_detail", "url"],
  ["https://www.threads.net/@zuck", "threads", "profile", "username"],
  ["https://github.com/everyinfra/everyinfra-cli", "github", "repository", "url"],
  ["https://www.zhihu.com/question/123456789/answer/987654321", "zhihu", "content_detail", "url"],
  ["https://shopee.sg/Apple-AirPods-Pro-2-i.123456.987654321", "shopee", "product_specs", "url"],
  ["https://shopee.sg/apple.flagship.store", "shopee", "shop_info", "shop"],
  ["https://www.google.com/maps/place/Marina+Bay+Sands/@1.2834,103.8607,17z", "google_maps_reviews", "profile", "url"],
  ["https://www.google.com/maps/search/coffee+shops+singapore", "google_maps_reviews", "search", "keyword"],
];
for (const [url, plat, act, reqKey] of cases) {
  const m = matchTabUrl(url);
  assert(m && m.platform === plat, `Failed platform match for ${url}`);
  const first = m.actions[0];
  assert.strictEqual(first.action, act, `Expected ${act} for ${url}, got ${first.action}`);
  assert(reqKey in first.params, `Missing ${reqKey} in params for ${url}`);
  const snips = buildCodeSnippets(m.platform, first.action, first.params);
  assert(snips.curl && snips.python && snips.mcp.includes("api.everyinfra.com/mcp/all"));
}
const threadsProf = matchTabUrl("https://www.threads.net/@zuck");
assert(threadsProf.actions.length === 4 && threadsProf.actions.some((a) => a.action === "followers"), "Threads profile must include 4 actions incl. followers");
const pdd = matchTabUrl("https://mobile.yangkeduo.com/goods.html?goods_id=1234567890");
assert(pdd && pdd.platform === "pinduoduo", "Expected pinduoduo platform match");
console.log(`OK ${cases.length} URL matcher & snippet cases passed across 16 platforms`);
JS

echo "[3/5] Brand, hold & JS syntax compliance check..."
node --check "$DIR/popup.js"
node --check "$DIR/url_matcher.js"
if [ -n "${EXTRA_DENYLIST_REGEX:-}" ]; then
  if grep -rniE "$EXTRA_DENYLIST_REGEX" \
    "$DIR/manifest.json" "$DIR/manifest.firefox.json" "$DIR/popup.html" "$DIR/popup.js" "$DIR/url_matcher.js" "$DIR/_locales"; then
    echo "FAIL: Disallowed term detected in extension runtime files!" >&2
    exit 1
  fi
fi
if grep -rniE "\b(138|145|156|157|159|160|171)\s+platforms|1,?(134|142|269|583|595|606|639|640|713|753)\s+(platform\s+)?APIs" \
  "$DIR/manifest.json" "$DIR/manifest.firefox.json" "$DIR/popup.html" "$DIR/popup.js" "$DIR/url_matcher.js" "$DIR/_locales"; then
  echo "FAIL: Stale catalog count detected in extension runtime files!" >&2
  exit 1
fi
echo "OK syntax + zero forbidden terms + zero stale counts across runtime & 11 _locales"

VER="$(python3 -c "import json; print(json.load(open('$DIR/manifest.json'))['version'])")"

build_pkg() {
  local channel="$1"
  local manifest_src="$2"
  local out_zip="$OUT_DIR/everyinfra-json-mcp-${channel}-v${VER}.zip"
  local stage
  stage="$(mktemp -d)"
  cp "$DIR/$manifest_src" "$stage/manifest.json"
  cp "$DIR/popup.css" "$DIR/popup.js" "$DIR/url_matcher.js" "$stage/"
  cp -R "$DIR/icons" "$stage/icons"
  cp -R "$DIR/_locales" "$stage/_locales"
  sed "s/data-store-channel=\"chrome\"/data-store-channel=\"${channel}\"/" "$DIR/popup.html" > "$stage/popup.html"
  rm -f "$out_zip"
  (
    cd "$stage"
    COPYFILE_DISABLE=1 zip -r -q "$out_zip" \
      manifest.json popup.html popup.css popup.js url_matcher.js icons/ _locales/ \
      -x "*.DS_Store" "__MACOSX/*"
  )
  rm -rf "$stage"
  echo "BUILT: $out_zip"
  shasum -a 256 "$out_zip"
}

echo "[4/5] Building Chrome, Edge, and Firefox MV3 packages (v${VER})..."
build_pkg "chrome" "manifest.json"
build_pkg "edge" "manifest.json"
build_pkg "firefox" "manifest.firefox.json"

echo "[5/5] Verifying zip contents (Chrome & Firefox)..."
unzip -l "$OUT_DIR/everyinfra-json-mcp-chrome-v${VER}.zip" | head -n 45
unzip -l "$OUT_DIR/everyinfra-json-mcp-firefox-v${VER}.zip" | head -n 20
