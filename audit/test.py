import subprocess,time
s=subprocess.Popen(['python','audit/server.py','--quiet'])
time.sleep(1)
try:
 code=open('work/studiotest.py',encoding='utf8').read().replace('8736','18736').replace('work/','audit/').replace('new_page(','new_page(device_scale_factor=2,')
 exec(code.split(' p.drag_and_drop')[0]+"""
 click('nav','chart');p.select_option('#chooseTask','t2');shot('compare')
 click('assign','2');click('nav','chart');p.select_option('#chooseTask','t3');click('assign','3');click('nav','overview');print(p.locator('main').inner_text()[380:900])
 """)
finally:s.terminate()

