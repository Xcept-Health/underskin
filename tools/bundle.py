"""
Post-build packaging (run after `npm run build`):
  1. dist/assets/models.js: every model as base64 plus the manifests, for hosts that do not serve .glb files.
  2. underskin.html: the whole application in a single file that opens with a double click.
Usage: python3 tools/bundle.py [output_html_path]
"""
import base64, glob, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(ROOT, 'dist')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'underskin.html')

models = {f: base64.b64encode(open(f'{D}/models/{f}', 'rb').read()).decode() for f in sorted(os.listdir(f'{D}/models')) if f.endswith('.glb')}
data = ('window.__USK_MODELS=' + json.dumps(models) + ';\n'
        'window.__USK_MANIFEST=' + open(f'{D}/models/manifest.json').read() + ';\n'
        'window.__USK_BODY=' + open(f'{D}/models/body_manifest.json').read() + ';\n')
open(f'{D}/assets/models.js', 'w').write(data)

html = open(f'{D}/index.html').read()
if 'models.js' not in html:
    html = html.replace('<script type="module"', '<script src="./assets/models.js"></script>\n    <script type="module"', 1)
open(f'{D}/index.html', 'w').write(html)

# single-file build
js = open(glob.glob(f'{D}/assets/index-*.js')[0]).read().replace('</script', '<\\/script')
css = open(glob.glob(f'{D}/assets/index-*.css')[0]).read()
lat = glob.glob(f'{D}/assets/inter-latin-wght-normal-*.woff2')
if lat:
    b64 = base64.b64encode(open(lat[0], 'rb').read()).decode()
    css = re.sub(r'url\(\./?(inter-latin-wght-normal-[^)]+\.woff2)\)', f'url(data:font/woff2;base64,{b64})', css)
css = re.sub(r'url\(\./?inter-(?!latin-wght)[^)]+\.woff2\)', 'local("Inter")', css)
single = re.sub(r'<script[^>]*models\.js[^>]*></script>\s*', '', html)
single = re.sub(r'<script type="module"[^>]*src="[^"]+"></script>', '', single)
single = re.sub(r'<link rel="stylesheet"[^>]*>', '', single)
single = single.replace('</head>', f'<style>{css}</style>\n<script>{data}</script>\n</head>')
single = single.replace('</body>', f'<script type="module">{js}</script>\n</body>')
open(OUT, 'w').write(single)
print(f'models.js: {os.path.getsize(f"{D}/assets/models.js") // 1024} KiB, single file: {os.path.getsize(OUT) // 1024} KiB -> {OUT}')
