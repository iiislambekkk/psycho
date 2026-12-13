from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge',headless=True);p=b.new_page(viewport={'width':1260,'height':880});p.set_default_timeout(24000)
 p.goto('http://127.0.0.1:8736');p.wait_for_selector('#models');print(p.locator('#account').inner_text(),p.input_value('#models'),flush=True)
 p.fill('textarea','Организую школьную выставку. Есть учитель и 40 минут на подготовку. Предложи краткий план и задай один вопрос с вариантами ответа.')
 with p.expect_response('**/chat',timeout=220000) as r:p.press('textarea','Enter')
 z=r.value.json();print(z.get('error'),z.get('model'),len(z.get('tasks',[])),z.get('questions'),flush=True)
 if z.get('id'):
  p.wait_for_selector('.msg');p.on('dialog',lambda x:x.accept())
  with p.expect_response('**/delete'):p.click('#del')
 b.close()
