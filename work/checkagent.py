from playwright.sync_api import sync_playwright
import urllib.request as u,json
url='http://127.0.0.1:8736'
def delete(i):
 u.urlopen(u.Request(url+'/delete',json.dumps(dict(id=i)).encode(),{'Content-Type':'application/json','Origin':url}))
delete('2f77dc41ce554b998a4dac06c287419d')
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge',headless=True)
 p=b.new_page(viewport={'width':1160,'height':845});p.set_default_timeout(12000)
 p.goto(url);p.locator('#list button').first.click();p.click('#plan');assert 'превышение на 10 мин' in p.locator('article').inner_text()
 delete('0bb5c9d8fa504cdc9c7dfd192f4dde8c')
 p.reload();p.wait_for_selector('h1');p.screenshot(path='work/agent.png')
 p.fill('textarea','В школе проводим олимпиаду для 30 участников. Как распределить обязанности?')
 with p.expect_response('**/chat',timeout=110000) as r:p.press('textarea','Enter')
 z=r.value.json();print(z['answer'],z['id'],[x['minutes'] for x in z['tasks']]);delete(z['id']);b.close()
