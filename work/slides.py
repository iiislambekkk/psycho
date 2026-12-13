from pptx import Presentation
from pptx.util import Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import MSO_ANCHOR,MSO_AUTO_SIZE
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE,XL_LEGEND_POSITION,XL_LABEL_POSITION
from pathlib import Path
import re
r=Presentation();r.slide_width=Pt(960);r.slide_height=Pt(540)
dark='113739';bg='F6F5EF';accent='096E65';light='ACEDCF';red='AD402D'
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
   c=t.cell(i,j);fill(c,accent if not i else ('E3EDE9' if i%2 else 'EDF2EE'));c.vertical_anchor=MSO_ANCHOR.MIDDLE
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
slide('Казахстан    /    TALIS 2024','Как учителя основной школы работают вместе?','Источник данных — ОЭСР, TALIS 2024, обзор по Казахстану (2025), раздел о сотрудничестве педагогов.')
tx('Доля опрошенных учителей, %',50,157,800,34,18,accent,True)
chart(['Обмениваются материалами','Согласуют подходы к оцениванию'],[('Доля учителей, %',[61,54])],45,202,855,159,85)
tx('Как передать учителю задачу, чтобы он знал, какие решения может принять сам?',50,383,850,83,26,dark,True,'Cambria')
slide('Психология управления    /    Роли','Почему педагог ждёт решения руководителя?','По материалам Rizzo, House, Lirtzman (1970) и Edmondson, Bransby (2023). Реплики из учебного кейса.')
grid([['Что говорит педагог','Возможная причина','Чем помочь'],['«Я могу изменить порядок?»','Неясные полномочия','Уточнить границу самостоятельности'],['«Я обещал обоим классам последнее место».','Конфликт требований','Определить приоритет вместе с педагогом'],['«В прошлый раз меня за это отчитали».','Опасение критики','Обсудить риск наедине и согласовать действие']],[320,232,308],164,75,19)
slide('Психологическая безопасность','Проект ученика не запускается. Что спросить первым?',d=True)
tx('«Кто вчера подтвердил готовность?»',50,174,865,62,30)
tx('Так мы узнаем, кто проводил проверку.',50,238,850,40,21,light)
tx('«Что уже проверили? Есть ли запись?»',50,310,875,62,30)
tx('Так мы узнаем, как сохранить выступление. Причину сбоя можно разобрать после выставки.',50,381,830,80,21,light)
slide('Практическое решение    /    Карта делегирования','Кто принимает решение во время выставки?')
tx('Из 60 минут на выступления уйдут 48, на переходы ещё 10. В запасе 2 минуты.',50,145,870,53,20,accent,True)
grid([['Роль','Действие'],['Координатор','Меняет порядок команд в пределах часа.'],['Эксперт','При сбое включает запись, когда резерв исчерпан.'],['Заместитель директора','Решает, принимать ли седьмую заявку или менять кабинет.'],['Классный руководитель','Сообщает командам об изменениях и проверяет, что они получили сообщение.']],[264,596],213,56,18)
slide('Парная проверка    /    Демонстрация','Программу уже разослали. Можно ли поменять команды местами?')
tx('Заместитель директора',50,190,398,35,20,accent,True);tx('Координатор',515,190,385,35,20,accent,True)
tx('«Координатор сам меняет порядок выступлений».',50,234,414,115,25)
tx('«Я подожду разрешения. Родители уже получили программу».',515,234,388,115,25)
tx('Уточнение в карте',50,379,850,30,18,accent,True)
tx('До начала выставки координатор может изменить порядок даже после рассылки, если общая длительность остаётся прежней.',50,415,865,79,22,dark,True)
slide('Расчёт нагрузки    /    Учебный пример','Как устранить дефицит в 20 минут у координатора','В обоих планах подготовка занимает 235 минут. Время проведения выставки в расчёт не входит.')
grid([['Время, мин','Доступно','План 1','План 2','Запас по плану 2'],['Координатор','90','110','75','15'],['Эксперт','90','60','75','15'],['Классный руководитель','60','30','50','10'],['Заместитель директора','45','35','35','10']],[266,121,115,115,243],161,46,18)
tx('Эксперт берёт на себя проверку форматов файлов (15 минут), а классный руководитель готовит уведомления (20 минут).',50,402,865,72,21,accent,True)
slide('Результат    /    Шесть модельных ситуаций','В скольких случаях ясно, кто решает?','Расчёт по таблице 8 проекта. Карту разрабатывали с учётом этих шести вопросов.')
chart(['Исходное поручение','Карта делегирования'],[('Число решений',[2,6])],40,155,864,190,7)
tx('В исходном поручении были ясны только два решения. Координатор определяет очерёдность, а заместитель директора утверждает смену кабинета.',50,357,855,104,22)
slide('Ограничения и следующий шаг','Если сломался проектор, резервное видео тоже не поможет',d=True)
tx('При отказе общего экрана координатор приостанавливает показ и предлагает заместителю директора согласовать устный разбор.',50,174,855,100,23)
tx('Что проверим в школе',50,311,860,42,23,light,True)
tx('Совпадают ли решения участников? Хватает ли времени каждому? Готовы ли педагоги вовремя сообщать о сбое?',50,366,850,107,27,ink,True,'Cambria')
notes=re.split(r'\*Слайд \d+\. [^\n]+\n',Path('work/speech.txt').read_text(encoding='utf-8-sig'))
for s,n in zip(r.slides,notes[1:]):s.notes_slide.notes_text_frame.text=n.split('@')[0].strip()
r.save('Делегирование.pptx')
