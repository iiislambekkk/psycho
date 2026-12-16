import docx
from docx.shared import Pt
from docx.oxml import OxmlElement
d=docx.Document('better/Balance_16_updated.docx')
for i,p in enumerate(d.paragraphs):
 if i<17:continue
 if 165<=i<=168:p.paragraph_format.keep_with_next=True
 f=p.paragraph_format
 if f.page_break_before and i not in (17,25,76,160,170):
  f.page_break_before=None
  f.space_before=Pt(6)
 if 'w:outlineLvl' in p._p.xml or 'w:drawing' in p._p.xml or p.text.startswith('Таблица ') or i in [17,25,26,76,160,165,170]:f.keep_with_next=True
 f.widow_control=True
for t in d.tables:
 for i,r in enumerate(t.rows):
  pr=r._tr.get_or_add_trPr()
  pr.append(OxmlElement('w:cantSplit'))
  if not i:pr.append(OxmlElement('w:tblHeader'))
  for c in r.cells:
   for p in c.paragraphs:p.paragraph_format.keep_with_next=i==0
d.save('better/Balance_sections.docx')


