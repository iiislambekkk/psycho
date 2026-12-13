from playwright.sync_api import sync_playwright
from pathlib import Path
import pymupdf
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge',headless=True)
 p=b.new_page();p.set_default_timeout(3500);p.on("dialog",lambda d:d.accept());p.on("pageerror",lambda e:print('ERROR',e))
 p.goto(Path('Обновлённый проект/Карта.html').resolve().as_uri())
 def check(selector,needle):
  t=p.locator(selector).inner_text();assert needle in t,t;print(t[:70])
 check('output','перегрузкой — 1');p.locator('#hideA').click();assert not p.locator('#one').is_visible()
 p.get_by_text('После перераспределения').click();check('output','Перегрузки нет')
 p.locator('#rows input').nth(3).fill('95');check('output','перегрузкой — 1')
 p.locator('#rows input').nth(3).fill('90');check('output','Перегрузки нет')
 p.get_by_text('После перераспределения').click()
 for i,v in enumerate('КЭЗ'*4):p.locator('#quiz select').nth(i).select_option(v)
 check('#mark','12 из 12');p.click('#demo');check('#mark','10 из 12');check('#mark','1 из 3')
 p.click('#real');check('#mark','12 из 12')
 for i,v in enumerate('12345—'):p.locator('#survey select').nth(i).select_option(v)
 check('#tally','прочерки: 5');p.click('#clearSurvey');check('#tally','прочерки: 10')
 p.click('#demo');p.pdf(path='work/v2/check.pdf',format='A4')
 p.get_by_text("Очистить все поля",exact=True).click();check('output','Введите время');check('#mark','0 из 12')
 p.set_viewport_size({'width':375,'height':760});print(p.evaluate('document.documentElement.scrollWidth'))
 b.close()
for page in pymupdf.open('work/v2/check.pdf'):print(page.number,page.get_text()[:45],page.get_text()[-40:])
