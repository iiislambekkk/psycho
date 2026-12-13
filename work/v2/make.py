from docx import Document
from docx.shared import Pt,Cm,RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pathlib import Path
import sys
speech=len(sys.argv)>1
d=Document()
s=d.sections[0]
s.page_height=Cm(29.7);s.page_width=Cm(21)
s.left_margin=Cm(3);s.right_margin=Cm(1.5);s.top_margin=s.bottom_margin=Cm(2)
s.footer_distance=Cm(1);s.different_first_page_header_footer=not speech
f=s.footer.paragraphs[0];f.alignment=1
def el(key,**vals):
 o=OxmlElement('w:'+key)
 for k,v in vals.items():o.set(qn('w:'+k),v)
 return o
f._p.append(el('fldSimple',instr='PAGE'))
n=d.styles['Normal'];n.font.name='Times New Roman';n.font.size=Pt(14)
n.paragraph_format.line_spacing=1.;n.paragraph_format.space_after=Pt(0)
def p(t,a=3,b=False,indent=0,pre=0,post=0,cell=None,br=False):
 q=d.add_paragraph() if cell is None else cell.paragraphs[0]
 q.alignment=a;z=q.paragraph_format;z.first_line_indent=Cm(indent);z.space_before=Pt(pre);z.space_after=Pt(post);z.page_break_before=br
 r=q.add_run(t);r.bold=b;r.font.size=Pt(14);r.font.name='Times New Roman'
 return q
topic='Психологические аспекты делегирования полномочий и распределения ответственности в педагогическом коллективе'
names=['Метрше Ерасыл','Жайбосынов Әлижан','Газизов Исламбек','Қыздарбеков Нағашбек']
d.core_properties.author=', '.join(names);d.core_properties.title=topic
if not speech:
 for a in ['МИНИСТЕРСТВО НАУКИ И ВЫСШЕГО ОБРАЗОВАНИЯ РЕСПУБЛИКИ КАЗАХСТАН','АКТЮБИНСКИЙ РЕГИОНАЛЬНЫЙ УНИВЕРСИТЕТ ИМ. К. ЖУБАНОВА','ФИЗИКО-МАТЕМАТИЧЕСКИЙ ФАКУЛЬТЕТ','КАФЕДРА ИНФОРМАТИКИ И ИНФОРМАЦИОННЫХ ТЕХНОЛОГИЙ','Образовательная программа: 7М01503 – Информатика']:p(a,1)
 p('ПРОЕКТ',1,True,pre=88)
 p('на тему: «'+topic+'»',1)
 p('по дисциплине «Психология управления»',1,post=82)
 for i,x in enumerate(names):
  q=p(('Выполнили:' if not i else '')+'\t____________  '+x,0,post=5);q.paragraph_format.tab_stops.add_tab_stop(Cm(7))
 p('Проверила:',0,pre=35);p('кандидат психологических наук,',0)
 q=p('доцент\t____________  Саутенкова М. Ю.',0);q.paragraph_format.tab_stops.add_tab_stop(Cm(7))
 p('Актобе 2026',1,pre=96)
src=Path('work/v2/'+('speech' if speech else 'text')+'.txt').read_text(encoding='utf-8-sig')
num=idx=0
for page,block in enumerate(src.split('@')):
 tab=None
 for j,line in enumerate(block.strip().splitlines()):
  if not line:continue
  h=line[0];t=line[1:]
  if h in '#+*':
   q=p(t,1 if h!='*' else 0,True,pre=6 if j else 0,post=6,br=not j and (page>0 or not speech))
   q._p.get_or_add_pPr().append(el('outlineLvl',val=str('#+*'.index(h))))
  elif h=='~':
   p('Таблица '+t,0,False,pre=5,post=4);tab=None;idx+=1
  elif h=='|':
   cols=t.split('|')
   if tab is None:
    widths=[[4.6,11.9],[4,6,6.5],[5.4,11.1],[7,9.5],[4.4,12.1],[5.3,11.2],[5.4,2.6,2.3,2.3,3.9],[7,1.8,1.9,5.8],[4.3,5.4,6.8],[1.25,12.55,2.7],[3.8,2.9,2.9,2.9,4],[5,11.5]][idx-1]
    tab=d.add_table(rows=0,cols=len(cols));tab.autofit=False
    for c,w in zip(tab.columns,widths):c.width=Cm(w)
    bs=el('tblBorders')
    for k in ['top','bottom','left','right','insideH','insideV']:bs.append(el(k,val='single',sz='5',color='91A8AA'))
    tab._tbl.tblPr.append(bs)
   row=tab.add_row();head=len(tab.rows)==1
   for k,(c,v) in enumerate(zip(row.cells,cols)):
    c.width=Cm(widths[k]);c.vertical_alignment=1
    if head or cols[0] in ['Всего','Итого']:c._tc.get_or_add_tcPr().append(el('shd',fill='153969' if head else 'DCF4EE'))
    q=p(v,1 if v.isnumeric() else 0,head,pre=2,post=2,cell=c)
    if head:q.runs[0].font.color.rgb=RGBColor.from_string('FFFFFF')
    elif len(tab.rows)%2==1 and cols[0] not in ['Всего','Итого']:c._tc.get_or_add_tcPr().append(el('shd',fill='EDF4FF'))
  elif h=='%':
   k,cap=t.split(' ',1)
   q=p('',1,pre=3);pic=q.runs[0].add_picture('work/v2/f'+k+'.png',width=Cm(16.4))
   pic._inline.docPr.set('descr',cap)
   p('Рисунок '+k+' – '+cap,1,post=5)
   tab=None
  elif h=='!':
   num+=1;q=p(str(num)+'. '+t,0,indent=-.75);q.paragraph_format.left_indent=Cm(.75);q.paragraph_format.keep_together=True
  else:p(line,indent=1.25,pre=5 if tab is not None else 0,post=5 if speech else 0);tab=None
d.save('Обновлённый проект/'+('Защита' if speech else 'Проект_16')+'.docx')
