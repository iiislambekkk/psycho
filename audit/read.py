import docx,glob
for i,f in enumerate([glob.glob('C:/Users/*/Downloads/треб.проекты.docx')[0],'audit/original.docx']):
 d=docx.Document(f)
 s='\n'.join(str(j)+' '+p.text for j,p in enumerate(d.paragraphs) if p.text)+'\n'+'\n'.join('|'.join(c.text for c in r.cells) for t in d.tables for r in t.rows)
 open('audit/'+str(i)+'.txt','w',encoding='utf8').write(s)
 print(len(s),len(d.inline_shapes))
 print(s if not i else s[-1800:])
