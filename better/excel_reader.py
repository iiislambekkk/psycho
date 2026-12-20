"""Bounded, read-only XLSX input. No filesystem extraction or formula evaluation."""
from io import BytesIO
from posixpath import join, normpath
import re
from xml.etree import ElementTree as ET
from zipfile import ZipFile, BadZipFile

MAX_FILE = 10 * 1024**2
LIMIT = "Книга слишком велика. Оставьте только листы с расписанием."
INVALID = "Не удалось прочитать Excel. Сохраните книгу без пароля в формате .xlsx."
CELL = re.compile(r"([A-Z]{1,3})([1-9]\d{0,6})")


def address(ref):
    matched = CELL.fullmatch(ref)
    if not matched:
        raise ValueError(INVALID)
    letters, row = matched.groups()
    col = 0
    for ch in letters:
        col = col * 26 + ord(ch) - 64
    return int(row), col - 1


def extract(data):
    if len(data) > MAX_FILE:
        raise ValueError(LIMIT)
    if not data.startswith(b'PK'):
        raise ValueError(INVALID)
    try:
        with ZipFile(BytesIO(data)) as book:
            return read_sheets(book)
    except (BadZipFile, KeyError, ET.ParseError, IndexError, RuntimeError,
            OverflowError, OSError, LookupError) as exc:
        raise ValueError(INVALID) from exc


def read_sheets(book):
    if len(book.infolist()) > 2000 or sum(x.file_size for x in book.infolist()) > 48 * 1024**2:
        raise ValueError(LIMIT)
    budget = 40 * 1024**2

    def xml(path):
        nonlocal budget
        size = book.getinfo(path).file_size
        budget -= size
        if budget < 0 or size > 22 * 1024**2:
            raise ValueError(LIMIT)
        raw = book.read(path)
        if b'\x00' in raw or b'<!DOCTYPE' in raw or b'<!ENTITY' in raw:
            raise ValueError(INVALID)
        return ET.fromstring(raw)

    def string(node):
        return ''.join(x.text or '' for x in node.iterfind('.//{*}t')).strip()

    shared = []
    if 'xl/sharedStrings.xml' in book.namelist():
        shared = [string(x) for x in xml('xl/sharedStrings.xml').findall('{*}si')]
    rels = {rel.get('Id'): normpath(join('xl', rel.get('Target',''))).lstrip('/')
            for rel in xml('xl/_rels/workbook.xml.rels')
            if rel.get('Type','').endswith('/worksheet') and rel.get('TargetMode') != 'External'}
    workbook = xml('xl/workbook.xml')
    props = workbook.find('{*}workbookPr')
    mac = props is not None and props.get('date1904') in ('true','1')
    sheets, cells, widths, chars = [], 0, 0, 0
    for sheet in workbook.findall('./{*}sheets/{*}sheet'):
        ref = next((v for k,v in sheet.attrib.items() if k.endswith('}id')), None)
        if ref not in rels or sheet.get('state','visible') != 'visible':
            continue
        if len(sheets) >= 50:
            raise ValueError(LIMIT)
        root = xml(rels[ref])
        rows = {}
        for cell in root.iterfind('./{*}sheetData/{*}row/{*}c'):
            kind = cell.get('t','n')
            val = cell.findtext('{*}v','')
            if kind == 'inlineStr':
                val = string(cell)
            elif kind == 's' and val:
                if not val.isdecimal():
                    raise ValueError(INVALID)
                val = shared[int(val)]
            elif kind == 'e' or (not val and cell.find('{*}f') is not None):
                val = '#ERROR!'
            if not val:
                continue
            row,col = address(cell.get('r',''))
            cells += 1
            chars += len(val)
            if cells > 180000 or chars > 3500000 or col >= 350 or len(val) > 2000:
                raise ValueError(LIMIT)
            rows.setdefault(row,{})[col] = val
        # Repeat merged day/teacher labels and multi-level headings.
        for merged in root.iterfind('./{*}mergeCells/{*}mergeCell'):
            start, end = merged.get('ref','').split(':')
            a,b = address(start)
            c,d = address(end)
            val = rows.get(a,{}).get(b)
            if not val:
                continue
            size = (c-a+1)*(d-b+1)
            cells += size
            chars += size*len(val)
            if c<a or d<b or d>=350 or cells>180000 or chars>3500000:
                raise ValueError(LIMIT)
            for n in range(a,c+1):
                for j in range(b,d+1):
                    rows.setdefault(n,{}).setdefault(j,val)
        widths += sum(max(r)+1 for r in rows.values())
        if widths > 600000:
            raise ValueError(LIMIT)
        if rows:
            sheets.append(dict(name=sheet.get('name'), mac=mac, rows=[
                [i,[r.get(j,'') for j in range(max(r)+1)]] for i,r in sorted(rows.items())]))
    if not sheets:
        raise ValueError('Нет видимых листов с данными.')
    return sheets

