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
  p.fill('#quick','Сними перегрузку на выставке. Передай проверку форматов эксперту и уведомления классному руководителю. Ничего больше не меняй.')
  with p.expect_response('**/command',timeout=250000) as r: click('quick')
  print(r.value.json(),flush=True);p.wait_for_timeout(600);print(p.locator('#turns').inner_text()[-700:]);shot('studioai');click('see');click('nav','overview');assert '75 / 90' in p.locator('main').inner_text();click('undo');assert '110 / 90' in p.locator('main').inner_text();b.close();sys.exit()
 click('nav','board');shot('studioboard')
 p.drag_and_drop('[data-ticket=t2]','[data-lane=help]',source_position={'x':35,'y':22},target_position={'x':50,'y':55});p.fill('#err >> xpath=../label/input','Нет доступа к кабинету');p.click('form .primary');p.wait_for_timeout(300);print(p.locator('dialog').inner_text(),p.locator('[data-ticket=t2]').inner_text(),p.locator('[data-ticket=t2]').evaluate('t=>t.parentElement.dataset.lane'));assert p.locator('[data-lane=help] [data-ticket=t2]').count()
 click('pair','t2');p.fill('#first','Решает эксперт');click('hideFirst');p.fill('#second','Решает координатор');p.click('.pair button');p.fill('[name=name]','До показа решает эксперт');p.click('form .primary');assert 'Сверено' in p.locator('[data-ticket=t2]').inner_text()
 p.set_viewport_size({'width':1600,'height':2500});click('by','who');p.drag_and_drop('[data-ticket=t2]','[data-lane="2"]',source_position={'x':35,'y':22},target_position={'x':50,'y':55});assert p.locator('[data-lane="2"] [data-ticket=t2]').count()
 click('nav','date');assert p.locator('[data-ticket=t2]').count()
 p.drag_and_drop('[data-ticket=t2]',p.locator('[data-day]').nth(12).evaluate("e=>'[data-day=\"'+e.dataset.day+'\"]'"))
 click('nav','journal');print(p.locator('main').inner_text()[:550])
 p.set_viewport_size({'width':390,'height':830});click('menu');click('nav','board');print('mobile',p.evaluate('document.documentElement.scrollWidth'));shot('studiomob')
 b.close()
