import sys, json, base64, pathlib
html_p, assets_p, icon_p, out_p = map(pathlib.Path, sys.argv[1:5])
h = html_p.read_text(encoding="utf-8")
assets = json.loads(assets_p.read_text(encoding="utf-8"))
icon = "data:image/svg+xml;base64," + base64.b64encode(icon_p.read_bytes()).decode()

def rep(old, new):
    global h
    assert h.count(old) == 1, old
    h = h.replace(old, new)

rep('<link rel="manifest" href="manifest.json">\n', '')
rep('<link rel="icon" href="icon.svg" type="image/svg+xml">', f'<link rel="icon" href="{icon}" type="image/svg+xml">')
rep('<link rel="apple-touch-icon" href="icon.svg">', f'<link rel="apple-touch-icon" href="{icon}">')
rep("fetch('assets.json').then(r=>r.ok?r.json():null).then(p=>{if(p)applyPack(p)}).catch(()=>{})",
    "applyPack(window.__ANTSIM_ASSETS)")
rep("if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});\n", '')
data = json.dumps(assets, separators=(",", ":")).replace("</", "<\\/")
rep("<script>\n{\n'use strict';", f"<script>window.__ANTSIM_ASSETS={data};</script>\n<script>\n{{\n'use strict';")
out_p.write_text(h, encoding="utf-8")
print(out_p, out_p.stat().st_size)
