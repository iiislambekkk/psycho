from playwright.sync_api import sync_playwright
import json
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge',headless=True)
 p=b.new_page(viewport={'width':1250,'height':800});p.set_default_timeout(110000)
 p.goto('http://127.0.0.1:8736');p.wait_for_selector('h1')
 p.screenshot(path='work/home.png')
 for t in ['В пятницу выезд на олимпиаду в соседний город, 12 школьников. Помоги организовать.','Перенесли на субботу, есть автобус и два сопровождающих. Учитель тратит 25 минут на сверку и 25 на сообщения, доступно 40 минут. Сохрани обе задачи в плане, оцени нагрузку.']:
  p.fill('textarea',t)
  with p.expect_response('**/chat') as r:p.press('textarea','Enter')
  z=r.value.json();print(z['id'],z['memory'],z['limits'],[(x['role'],x['minutes']) for x in z['tasks']],flush=True)
 p.reload();p.locator('#list button').first.click();p.click('#plan');print(p.locator('article').inner_text()[:700]);p.screenshot(path='work/plan.png')
 p.set_viewport_size({'width':390,'height':840});print(p.evaluate('document.documentElement.scrollWidth'))
 b.close()
