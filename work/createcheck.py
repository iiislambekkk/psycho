from playwright.sync_api import sync_playwright
from PIL import Image
import sys
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge',headless=True)
 p=b.new_page(viewport={'width':1470,'height':1040});p.set_default_timeout(3500);p.on('pageerror',lambda x:print('ERROR',x));p.on('dialog',lambda d:d.accept());p.goto('http://127.0.0.1:8736')
 def click(a,k=None):p.locator('[data-a="'+a+'"]'+('[data-id="'+k+'"]' if k else '')).first.click()
 def shot(n):
  p.screenshot(path='work/'+n+'.png');i=Image.open('work/'+n+'.png');i.thumbnail((840,680));i.save('work/'+n+'.jpg')
 click('demo');shot('studiohome')
 if len(sys.argv)>1:
  p.fill('#quick','Создай на 18 декабря 2026 в 16:00 школьное собрание в библиотеке. Добавь к нему одну задачу на 15 минут без исполнителя — подготовить повестку к 17 декабря.')
  with p.expect_response('**/command',timeout=250000) as r:click('quick')
  print(r.value.json());p.wait_for_timeout(500);click('see');print(p.locator('main').inner_text()[:620]);assert 'повестк' in p.locator('main').inner_text().lower();b.close()
