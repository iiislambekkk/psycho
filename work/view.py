import pymupdf as f,glob,sys
from PIL import Image
d=f.open(glob.glob(sys.argv[1]+'*.pdf')[0])
w=210 if len(sys.argv)<3 else 320
h=int(w*d[0].rect.height/d[0].rect.width)+2
im=Image.new('RGB',(w*4,h*((len(d)+3)//4)),'#dddddd')
for i,p in enumerate(d):
 t=p.get_text();print(i+1,len(t),t[:25].strip(),t[-28:].strip(),int(max([b[3] for b in p.get_text('blocks') if b[1]<790] or [0])))
 pix=p.get_pixmap(matrix=f.Matrix((w-2)/p.rect.width,(w-2)/p.rect.width))
 im.paste(Image.frombytes('RGB',(pix.width,pix.height),pix.samples),(i%4*w,i//4*h))
im.save('work/view.jpg',quality=89)
