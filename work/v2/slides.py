from pptx import Presentation
from pptx.util import Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import MSO_ANCHOR,MSO_AUTO_SIZE
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE,XL_LEGEND_POSITION,XL_LABEL_POSITION
from pathlib import Path
import re
r=Presentation();r.slide_width=Pt(960);r.slide_height=Pt(540)
dark='102C56';bg='FFFFFF';accent='1755EF';light='74ECD3';red='AD402D'
def col(c):return RGBColor.from_string(c)
def fill(z,c):z.fill.solid();z.fill.fore_color.rgb=col(c)
def font(f,size,color,b=False,face='Calibri'):
 f.name=face;f.size=Pt(size);f.bold=b;f.color.rgb=col(color)
def tx(t,x,y,w,h,size,c=None,b=False,face='Calibri'):
 o=s.shapes.add_textbox(Pt(x),Pt(y),Pt(w),Pt(h));tf=o.text_frame;tf.word_wrap=True;tf.auto_size=MSO_AUTO_SIZE.NONE
 tf.margin_left=tf.margin_right=tf.margin_top=tf.margin_bottom=0
 tf.vertical_anchor=MSO_ANCHOR.MIDDLE
 p=tf.paragraphs[0];p.text=t;p.line_spacing=1.;font(p.font,size,c or ink,b,face)
def slide(tag,title='',src='',d=False):
 global s,ink,ac
 s=r.slides.add_slide(r.slide_layouts[6]);fill(s.background,dark if d else bg)
 ink='FFFFFF' if d else dark;ac=light if d else accent
 tx(tag.upper(),50,26,825,24,14,ac,True);tx('%02d'%len(r.slides),874,26,50,24,14,ac,True)
 if title:tx(title,48,63,880,87,32,ink,True,'Cambria')
 if src:tx(src,50,490,865,30,13,ac)
def grid(data,widths,y,h,sz=20):
 t=s.shapes.add_table(len(data),len(widths),Pt(50),Pt(y),Pt(sum(widths)),Pt(h*len(data))).table
 for j,w in enumerate(widths): t.columns[j].width=Pt(w)
 for i,row in enumerate(data):
  for j,v in enumerate(row):
   c=t.cell(i,j);fill(c,accent if not i else ('E6EFFF' if i%2 else 'F6F8FE'));c.vertical_anchor=MSO_ANCHOR.MIDDLE
   c.margin_left=Pt(12);c.margin_top=c.margin_bottom=Pt(4)
   p=c.text_frame.paragraphs[0];p.text=v;font(p.font,sz,'FFFFFF' if not i else red if v=='110' else dark,not i or not j)
def chart(labels,series,x,y,w,h,lim):
 data=CategoryChartData();data.categories=labels
 for title,vals in series:data.add_series(title,vals)
 c=s.shapes.add_chart(XL_CHART_TYPE.BAR_CLUSTERED,Pt(x),Pt(y),Pt(w),Pt(h),data).chart
 c.has_legend=len(series)>1
 if c.has_legend:c.legend.position=XL_LEGEND_POSITION.BOTTOM;c.legend.include_in_layout=False;font(c.legend.font,16,dark)
 a=c.value_axis;a.minimum_scale=0;a.maximum_scale=lim;a.visible=False;a.has_major_gridlines=False
 font(c.category_axis.tick_labels.font,17,dark);c.category_axis.reverse_order=True
 pl=c.plots[0];pl.gap_width=65;pl.has_data_labels=True;dl=pl.data_labels;dl.position=XL_LABEL_POSITION.OUTSIDE_END;font(dl.font,17,dark,True)
 for i,v in enumerate(c.series):fill(v.format,accent if len(series)==1 or i else 'BE7552')
slide('АРУ им. К. Жубанова     /     Психология управления     /     Проект № 16',d=True)
tx('Психологические аспекты делегирования полномочий и распределения ответственности в педагогическом коллективе',48,95,875,235,38,ink,True,'Cambria')
tx('Кто вправе изменить программу школьной выставки?',50,348,860,50,25,light)
tx('Метрше Ерасыл, Жайбосынов Әлижан, Газизов Исламбек, Қыздарбеков Нағашбек',50,435,880,44,17)
tx('7М01503 – Информатика     /     Актобе, 2026',50,480,860,26,14,light)
def fig(n,x,y,w):
 s.shapes.add_picture('work/v2/f'+str(n)+'.png',Pt(x),Pt(y),width=Pt(w))
slide('Казахстан    /    TALIS 2024','Как сотрудничают учителя основной школы?','Источник данных — ОЭСР, TALIS 2024, обзор по Казахстану (2025). Можно было указать несколько вариантов.')
fig(1,58,145,840)
tx('Доли опрошенных учителей Казахстана, %',54,448,865,34,18,accent,True)
slide('Казахстан    /    2018–2024','Как изменились формы совместной работы?','Источник данных — ОЭСР, TALIS 2024, обзор по Казахстану (2025). Изменение в процентных пунктах.')
fig(2,84,139,790)
slide('Психология управления    /    Роли','Почему педагог ждёт решения руководителя?','По материалам Rizzo, House, Lirtzman (1970) и Edmondson, Bransby (2023). Реплики из учебного кейса.')
grid([['Что говорит педагог','Возможная причина','Чем помочь'],['«Я могу изменить порядок?»','Неясные полномочия','Уточнить границу самостоятельности'],['«Я обещал обоим классам последнее место».','Конфликт требований','Определить приоритет вместе с педагогом'],['«В прошлый раз меня за это отчитали».','Опасение критики','Обсудить риск наедине и согласовать действие']],[320,232,308],164,75,19)
slide('Матрица рисков    /    Анкета','Как узнать, что мешает педагогу сообщить о проблеме?',d=True)
tx('«Я мог без опасений сказать о своей перегрузке».',50,176,860,74,28,light,True,'Cambria')
tx('Педагог оценивает каждое из 10 утверждений по шкале от 1 до 5. Любой пункт можно пропустить.',50,252,850,84,22)
tx('«Какую фразу в поручении вы бы изменили?»',50,353,875,58,28,light,True,'Cambria')
tx('Два открытых вопроса помогают уточнить, что стоит изменить в следующем поручении.',50,419,845,76,22)
slide('Карта делегирования    /    Учебная выставка','Кто решает, если время заканчивается?')
fig(3,35,174,510)
tx('2 минуты',585,176,325,77,48,accent,True,'Cambria')
tx('остаются после шести выступлений и пяти переходов.',587,255,319,100,22)
tx('Если на запуск ушёл весь резерв, эксперт включает готовую запись.',587,380,328,110,20,dark,True)
slide('Парная проверка    /    Демонстрация','Программу уже разослали. Можно ли поменять команды местами?')
tx('Заместитель директора',50,190,398,35,20,accent,True);tx('Координатор',515,190,385,35,20,accent,True)
tx('«Координатор сам меняет порядок выступлений».',50,234,414,115,25)
tx('«Я подожду разрешения. Родители уже получили программу».',515,234,388,115,25)
tx('Уточнение в карте',50,379,850,30,18,accent,True)
tx('До начала выставки координатор может изменить порядок даже после рассылки, если общая длительность остаётся прежней.',50,415,865,79,22,dark,True)
slide('Учебный пример    /    Смоделированные ответы','Все четверо верно определили роль только в одном из трёх случаев','К — координатор, Э — эксперт, З — заместитель директора. В таблице показаны модельные ответы.')
grid([['Участник','Порядок команд','Запись при сбое','Доп. время'],['Первый','К','Э','З'],['Второй','З','Э','З'],['Третий','К','Э','К'],['Четвёртый','К','Э','З'],['Ключ','К','Э','З']],[190,220,230,220],168,42,19)
tab=s.shapes[-1].table
for i,j in [(2,1),(3,3)]:
 c=tab.cell(i,j);fill(c,'FFD8BD');font(c.text_frame.paragraphs[0].font,19,'972817',True)
for c in tab.rows[5].cells:fill(c,'C2F3E9')
tx('Верны 10 из 12 ответов. Обсудить стоит оба спорных решения.',50,433,875,47,21,accent,True)
slide('Нагрузка    /    Подготовка выставки','Координатору не хватало 20 минут при общем запасе в 50 минут','Расчёт по таблице 7. Объём подготовки в обоих планах составляет 235 минут.')
fig(5,39,182,574)
tx('Лимит координатора составляет 90 минут.',650,166,277,96,22,accent,True)
tx('Эксперт берёт на себя проверку файлов (15 минут).',650,266,265,93,19)
tx('Классный руководитель готовит уведомления (20 минут).',650,365,265,105,19)
slide('Сравнение поручений    /    Учебный кейс','В скольких случаях ясно, кто решает?','Сравнение по таблице 8. Все шесть решений были известны при разработке карты.')
fig(7,48,153,865)
tx('Дополнительный случай. Если сломался проектор, резервное видео тоже не поможет. Кто согласует устный разбор?',50,375,861,102,23,dark,True)
slide('Выводы    /    Школьная апробация','Что изменится в работе педагогов?',d=True)
tx('В учебном примере все четверо укладываются в отведённое время. Для каждого из шести решений указана ответственная роль.',50,161,844,114,23)
tx('Вопросы для сравнения двух школьных мероприятий',50,302,865,51,24,light,True)
tx('Совпадают ли ответы участников? Сколько минут занимает подготовка? Как быстро коллеги сообщают о сбое?',50,362,859,116,26,ink,True,'Cambria')
notes=re.split(r'\*Слайд \d+\. [^\n]+\n',Path('work/v2/speech.txt').read_text(encoding='utf-8-sig'))
for s,n in zip(r.slides,notes[1:]):s.notes_slide.notes_text_frame.text=n.split('@')[0].strip()
r.save('Обновлённый проект/Делегирование.pptx')
