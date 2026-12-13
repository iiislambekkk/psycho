from pathlib import Path
import tempfile,threading,sys
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer
import sqlite3
src=Path('better/server.py').resolve()
tmp=tempfile.TemporaryDirectory()
d={'__file__':str(src),'__name__':'test','tmp':tmp}
exec(src.read_text(encoding='utf8').replace("root/'agent.sqlite3'","Path(tmp.name)/'test.db'").replace('8736','8745'),d)
s=ThreadingHTTPServer(('127.0.0.1',8745),d['Handler']);threading.Thread(target=s.serve_forever,daemon=True).start()
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge',headless=True);p=b.new_page(viewport={'width':1220,'height':940});p.on('pageerror',lambda x: print(x));p.set_default_timeout(4000)
 p.goto(d['url']);p.wait_for_selector('h1');p.click('#team')
 for vals in [('Алия','Учитель информатики','Проверка техники, олимпиады','После 14:00','40'),('Арман','Классный руководитель','Регистрация и связь с родителями','С 13:00','30'),('Дана','Методист','Организация олимпиад','В отпуске','0')]:
  p.click('#add')
  for k,v in zip(['nickname','role','skills','schedule','capacity'],vals):p.fill('[name='+k+']',v)
  p.click('#profile button');p.wait_for_selector('#directory')
 p.screenshot(path='work/people.png')
 p.click('#done');p.fill('textarea','Организуем олимпиаду в школе после 15:00. Кому поручить проверку техники на 35 минут и регистрацию на 20 минут? Задай уточняющие вопросы с вариантами.')
 with p.expect_response('**/chat',timeout=110000) as r:p.press('textarea','Enter')
 z=r.value.json();print(z.get('error'),[(t['person'],t['minutes']) for t in z.get('tasks',[])],z.get('questions'))
 p.wait_for_selector('.ask');p.screenshot(path='work/q.png',full_page=True)
 p.click('.ask .row button');p.click('#plan');p.click('#team');p.locator('.person button').first.click();p.fill('[name=capacity]','15');p.click('#profile button');p.wait_for_selector('#directory');p.locator('.person button').last.click();p.on('dialog',lambda dlg:dlg.accept());p.click('#remove');p.wait_for_selector('#directory');print(p.locator('#members').inner_text())
 b.close()
s.shutdown()
