"""Render the lookbook illustrations headless.
Usage: python3 -m http.server 8765 (at the repo root), then
       python3 tools/render/render-looks.py [look-id ...]
Writes assets/looks/<id>.webp. Needs playwright (pip install playwright; playwright install chromium)."""
import asyncio, base64, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
async def main(only):
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 600, 'height': 800})
        pg.on('pageerror', lambda e: print('pageerror', e))
        await pg.goto('http://localhost:8765/tools/render/looks.html')
        await pg.wait_for_function('window.rendererReady === true', timeout=60000)
        ids = await pg.evaluate('lookIds')
        for n, i in enumerate(ids, 1):
            if only and i not in only: continue
            url = await pg.evaluate('([i, n, t]) => renderLook(i, n, t)', [i, n, len(ids)])
            open(os.path.join(ROOT, 'assets/looks', i + '.webp'), 'wb').write(base64.b64decode(url.split(',', 1)[1]))
            print('rendered', i)
        await b.close()
asyncio.run(main(set(sys.argv[1:])))
