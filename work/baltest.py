from playwright.sync_api import sync_playwright
from pathlib import Path
from PIL import Image
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge',headless=True)
 p=b.new_page(viewport={'width':1350,'height':950});p.set_default_timeout(3000);p.on('pageerror',lambda x:print('ERROR',x));p.on('dialog',lambda d:d.accept());p.goto('http://127.0.0.1:8736')
 def click(a,k=None):p.locator('[data-a="'+a+'"]'+('[data-id="'+k+'"]' if k else '')).first.click()
 def shot(n):
  p.screenshot(path='work/'+n+'.png');i=Image.open('work/'+n+'.png');i.thumbnail((780,650));i.save('work/'+n+'.jpg')
 click('demo');shot('dashboard')
 for i,key in [('t2','2'),('t3','3')]:
  click('nav','chart');p.select_option('#chooseTask',i)
  if key=='2':shot('comparison')
  click('assign',key)
 click('nav','overview');print(p.locator('main').inner_text()[:450]);assert '75 / 90' in p.locator('main').inner_text()
 click('nav','date');shot('calendar')
 click('nav','people');click('staff','2');p.fill('[name=capacity]','65');p.click('form .primary');click('nav','risk');print(p.locator('main').inner_text()[:280])
 click('event');p.fill('[name=name]','Выезд');p.fill('[name=place]','Школа');p.click('form .primary');click('task');p.fill('[name=name]','Собрать материалы');p.fill('[name=min]','10');p.select_option('[name=who]','1');p.click('form .primary');click('nav','overview');print(p.locator('main').inner_text()[:330])
 p.set_viewport_size({'width':390,'height':850});print('width',p.evaluate('document.documentElement.scrollWidth'));shot('mobile');click('menu');click('advisor');p.wait_for_selector('textarea');print(p.url);b.close()
