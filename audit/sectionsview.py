import pymupdf as f
from PIL import Image
d=f.open('better/Balance_sections.pdf')
m=Image.new('RGB',(900,214*((len(d)+5)//6)),'grey')
for i,p in enumerate(d):
 a=p.get_pixmap(matrix=f.Matrix(.25,.25));m.paste(Image.frombytes('RGB',(a.width,a.height),a.samples),(150*(i%6),214*(i//6)))
 print(i+1,p.get_text().strip()[:13])
m.save('audit/sections.jpg',quality=92)


