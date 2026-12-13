import tempfile,shutil,urllib.request as u,json,sys,subprocess,time
from pathlib import Path
from playwright.sync_api import sync_playwright
url='http://127.0.0.1:8756'
with tempfile.TemporaryDirectory() as td,sync_playwright() as w:
 root=Path(td)
 for n in ['subscription.py','balance.html','studio.js','studio.css','actions.py']:shutil.copy('better/'+n,root/n)
 (root/'server.py').write_text(Path('better/server.py').read_text(encoding='utf8').replace('8736','8756'),encoding='utf8')
 b=w.chromium.launch(channel='msedge',headless=True);p=b.new_page();p.set_default_timeout(4000)
 for stage in range(2):
  srv=subprocess.Popen([sys.executable,'server.py','--quiet'],cwd=root,stderr=subprocess.DEVNULL)
  try:
   time.sleep(.65);p.goto(url);p.wait_for_selector('h1')
   def submit(**kw):
    for k,v in kw.items():
     if k=='who':p.select_option('[name=who]',v)
     else:p.fill('[name='+k+']',v)
    p.click('form .primary');p.wait_for_selector('dialog',state='hidden')
   if stage==0:
    p.click('[data-a=staff]');submit(name='Тест',role='Учитель',capacity='90')
    p.click('[data-a=event]');submit(name='Мероприятие',place='Школа')
    p.click('[data-a=task]');submit(name='Подготовка',min='50',who='1')
   else:
    assert '50 / 90' in p.locator('main').inner_text()
    print('Persisted OK')
    p.click('[data-a=demo]');p.click('[data-a=advisor]');p.wait_for_selector('h1');p.click('[data-a=see]');p.wait_for_selector('h1');assert '110 / 90' in p.locator('main').inner_text()
    print('Return OK')
  finally:srv.terminate();srv.wait()
 b.close()
