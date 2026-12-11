"""Cut the Noto Serif JP 700 slices down to the few kanji the site and film use.
usage: python3 tools/build_jp_font.py <fontsource noto-serif-jp dir> <site dir> "<chars>"
Writes site/fonts/noto-serif-jp-<slice>.woff2 and replaces the Noto rules in site/css/fonts.css."""
import re, sys, os, glob
from fontTools.ttLib import TTFont
from fontTools import subset

src, site, chars = sys.argv[1], sys.argv[2], sys.argv[3]
css_src = open(os.path.join(src, '700.css')).read()
rules = re.findall(r"@font-face\s*{[^}]*?noto-serif-jp-(\d+)-700-normal\.woff2[^}]*?unicode-range:\s*([^;]+);[^}]*}", css_src)
need = {ord(c) for c in chars if not c.isspace()}
out_rules = []
for f in glob.glob(os.path.join(site, 'fonts', 'noto-serif-jp-*.woff2')):
    os.remove(f)
for idx, ur in rules:
    path = os.path.join(src, 'files', f'noto-serif-jp-japanese-{idx}-700-normal.woff2')
    if not os.path.exists(path):
        path = os.path.join(src, 'files', f'noto-serif-jp-{idx}-700-normal.woff2')
    if not os.path.exists(path):
        continue
    cmap = TTFont(path).getBestCmap()
    have = sorted(need & set(cmap))
    if not have:
        continue
    need -= set(have)
    opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['*']
    font = subset.load_font(path, opts)
    s = subset.Subsetter(opts); s.populate(unicodes=have); s.subset(font)
    name = f'noto-serif-jp-{idx}.woff2'
    subset.save_font(font, os.path.join(site, 'fonts', name), opts)
    rng = ','.join(f'U+{c:x}' for c in have)
    out_rules.append("@font-face{font-family:'Noto Serif JP';font-style:normal;font-weight:700;font-display:block;"
                     f"src:url(../fonts/{name}) format('woff2');unicode-range:{rng}}}")
if need:
    print('missing', ''.join(map(chr, need)))
css_path = os.path.join(site, 'css', 'fonts.css')
lines = [l for l in open(css_path).read().splitlines() if 'Noto Serif JP' not in l]
open(css_path, 'w').write('\n'.join(lines + out_rules) + '\n')
print(len(out_rules), 'files')
