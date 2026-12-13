from pathlib import Path
s=Path('work/prestudio/server.py').read_text(encoding='utf8')
s=s[:s.index('def obj(')]+'import actions\n'+s[s.index('class Handler'):]
s=s.replace("if self.path=='/':return self.send((root/'balance.html').read_bytes())","""if self.path in ('/','/advisor'):
   html=(root/'balance.html').read_text(encoding='utf-8-sig')
   for file in ['studio.css','studio.js']:html=html.replace('@@'+file,(root/file).read_text(encoding='utf-8-sig'))
   return self.send(html.encode())""").replace("  if self.path=='/advisor':return self.send((root/'index.html').read_bytes())","")
s=s.replace("3000000 if self.path=='/planner' else 40000","3000000 if self.path=='/planner' else 350000 if self.path=='/command' else 40000").replace("   if self.path=='/account':","   if self.path=='/command':return self.send(actions.command(j))\n   if self.path=='/account':")
s=s.replace("data=json.dumps(dict(tasks=j['tasks'],events=j['events']),ensure_ascii=False)","""data=json.dumps(dict(tasks=j['tasks'],events=j['events'],log=j.get('log',[])[:80]),ensure_ascii=False)""")
s=s[:s.index("    if self.path=='/delete'")]+"    return self.send({},404)\n"+s[s.index('  except subscription.SubscriptionError'):]
s=s.replace("  if self.path!='/events':return self.send({},404)","  return self.send({},404)")
s='\n'.join(l for l in s.splitlines() if 'SELECT * FROM events' not in l)
Path('better/server.py').write_text(s,encoding='utf8')
