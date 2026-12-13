from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
wd=Path(__file__).parent
navy='#102C56';blue='#1755EF';turq='#008675';gold='#F6A614';red='#D63B35';pale='#EBF1FF';dark='#1B334F';grey='#DDE6F5';white='#FFFFFF'
W=2160
def start(h):
 global im,d
 im=Image.new('RGB',(W,h),white);d=ImageDraw.Draw(im)
def box(x,y,w,h,c,r=0):d.rounded_rectangle((x,y,x+w,y+h),r,fill=c)
def label(x,y,s,size=62,col=navy,b=False,anchor='lm'):
 f=ImageFont.truetype('timesbd.ttf' if b else 'times.ttf',size)
 if '\n' in s:
  for i,t in enumerate(s.split('\n')):label(x,y+(i-(len(s.split('\n'))-1)/2)*size*1.08,t,size,col,b,anchor)
  return
 a=d.textbbox((x,y),s,font=f,anchor=anchor)
 assert a[0]>=0 and a[2]<=W and a[1]>0 and a[3]<im.height,(s,a)
 d.text((x,y),s,font=f,fill=col,anchor=anchor)
def line(x,y,X,Y,c=grey,t=5):d.line((x,y,X,Y),fill=c,width=t)
def save(n):im.save(wd/f'f{n}.png',dpi=(340,340))
def dot(x,y,r,c):d.ellipse((x-r,y-r,x+r,y+r),fill=c)
def arrow(x,y,X,Y,c=blue):
 line(x,y,X,Y,c,9)
 if x==X:d.polygon([(X-22,Y-32),(X+22,Y-32),(X,Y)],fill=c)
 else:d.polygon([(X-32,Y-22),(X-32,Y+22),(X,Y)],fill=c)
start(760)
for i,(name,v,c) in enumerate([('Обсуждают успехи учеников',67,blue),('Делятся материалами',61,turq),('Согласуют оценивание',54,'#7142CA')]):
 y=132+192*i;label(12,y,name);box(890,y-41,1215,82,pale,12);box(890,y-41,v*12.15,82,c,12);label(930+v*12.15,y,str(v)+' %',69,c,True)
line(890,635,2105,635)
for i in range(5):label(890+i*303.75,702,str(i*25),58,navy,False,'mm')
save(1)
start(930)
for i,(l,v) in enumerate([('Совместное обучение педагогов',6),('Совместное преподавание',-3),('Занятия с разными классами',-4),('Отзывы после посещения уроков',-8)]):
 y=154+192*i
 label(10,y,l,58)
 x=1630;w=v*60;c=turq if v>0 else red
 box(x+min(0,w),y-39,abs(w),78,c,8)
 label(x+w+(26 if v>0 else -26),y,('+' if v>0 else '−')+str(abs(v)),68,c,True,'lm' if v>0 else 'rm')
line(1630,37,1630,820,navy,5)
label(1630,874,'0 п. п.',56,navy,True,'mm')
save(2)
start(1390)
def step(y,text):
 box(16,y,2128,142,navy,25);label(1080,y+70,text,66,white,True,'mm')
step(12,'Что должно быть готово и к какому сроку?')
arrow(1080,154,1080,244)
box(220,244,1720,158,pale,26);label(1080,322,'Хватает времени и полномочий?',70,navy,True,'mm')
for x,c,a,b,t in [(530,turq,'Да','Педагог выбирает способ','и называет срок отчёта'),(1630,blue,'Нет','Руководитель уточняет','условия или меняет план')]:
 arrow(x,402,x,577,c);label(x+42,483,a,65,c,True)
 box(x-510,577,1020,220,c,25);label(x,687,b+'\n'+t,66,white,True,'mm')
 line(x,797,x,872,c,9);line(x,872,1080,872,c,9)
arrow(1080,868,1080,939)
step(939,'Педагог и руководитель отдельно разбирают один случай')
arrow(1080,1081,1080,1165)
box(16,1165,2128,207,'#FFF1CC',25);label(1080,1262,'Ответы совпали — действуем по плану.\nЕсть расхождение — уточняем правило и проверяем снова.',65,navy,True,'mm')
save(3)
start(440)
x=20
for i,(v,c) in enumerate([(48,blue),(10,turq),(2,gold)]):
 w=v*35;box(x,28,w,107,c)
 if i<2: label(x+w/2,81,str(v)+' мин',63,white,True,'mm')
 x+=w
for i,(l,c) in enumerate([('6 выступлений по 8 мин',blue),('5 переходов по 2 мин',turq),('Запас 2 мин',gold)]):
 x=[28,903,1666][i];box(x,207,46,46,c,8);label(x+69,230,l,61,navy,True)
label(1080,366,'14:00                                                                                                             15:00',60,navy,False,'mm')
save(4)
start(980)
for x,c,a in [(675,blue,'Первый план'),(1400,turq,'Второй план')]:dot(x,60,23,c);label(x+53,60,a,62,c,True)
for i in [0,30,60,90,120]:
 x=730+i*11;line(x,154,x,846);label(x,916,str(i),59,navy,False,'mm')
for i,(name,a,b) in enumerate([('Координатор',110,75),('Эксперт',60,75),('Классный руководитель',30,50),('Заместитель директора',35,35)]):
 y=234+i*174;label(10,y,name,59)
 xa=730+a*11;xb=730+b*11
 line(xa,y,xb,y,navy,12);dot(xa,y,32,blue);dot(xb,y,32 if a!=b else 19,turq)
 for x,v,c,sign in [(xa,a,blue,1 if a>b else -1),(xb,b,turq,-1 if a>b else 1)]:
  if v==a==b and c==blue:continue
  label(x+sign*54,y,str(v),62,c,True,'lm' if sign>0 else 'rm')
save(5)
start(820)
for i,(l,v) in enumerate([('Обычная проверка',0),('Ещё 10 минут',10),('Ещё 15 минут',15),('Ещё 20 минут',20)]):
 y=187+i*162;label(20,y,l,64)
 box(653,y-36,75*13,72,blue,8)
 if v:box(653+75*13,y-36,min(v,15)*13,72,turq)
 if v>15:box(653+90*13,y-36,(v-15)*13,72,red)
 label(1940,y,str(v+75),67,red if v>15 else navy,True)
x=653+90*13;line(x,94,x,766,navy,5);label(x,52,'Лимит 90 мин',60,navy,True,'mm')
save(6)
start(516)
for i,(l,n,c) in enumerate([('Исходное поручение',2,blue),('Уточнённая карта',6,turq)]):
 y=112+i*184;label(10,y,l,64)
 for j in range(6):
  x=832+155*j;dot(x,y,54,c if j<n else grey)
  if j<n:line(x-23,y,x-6,y+19,white,11);line(x-6,y+19,x+26,y-21,white,11)
 label(1782,y,str(n)+' из 6',74,c,True)
label(1080,450,'Один круг обозначает одно решение. Галочка означает, что роль указана.',60,navy,False,'mm')
save(7)
