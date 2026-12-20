from pathlib import Path
import sys
import unittest
import zipfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import excel_reader


class ExcelTests(unittest.TestCase):
    def test_downloadable_workbook(self):
        path = ROOT/'app/example.xlsx'
        sheets = excel_reader.extract(path.read_bytes())
        self.assertEqual(len(sheets), 1)
        sheet = sheets[0]
        self.assertEqual(sheet['name'], 'Уроки')
        self.assertEqual(len(sheet['rows']), 17)
        self.assertEqual(sheet['rows'][0][1][:4], ['Учитель', 'День недели', 'Начало', 'Окончание'])
        self.assertEqual(len(set(r[1][0] for r in sheet['rows'][1:])), 4)
        for n, row in sheet['rows'][1:]:
            self.assertEqual(round((float(row[3])-float(row[2]))*1440), 45, n)
        with zipfile.ZipFile(path) as archive:
            self.assertIsNone(archive.testzip())
            data = ET.fromstring(archive.read('xl/worksheets/sheet1.xml'))
            self.assertFalse(data.findall(".//{*}c[@t='e']"))
            tags = [child.tag.split('}')[-1] for child in data]
            self.assertLess(tags.index('sheetData'),tags.index('tableParts'))
            for name in ['hyperlinks','printOptions','pageMargins','pageSetup']:
                self.assertLessEqual(tags.count(name),1)
            for view in data.findall('.//{*}sheetView'):
                self.assertLessEqual(len(view.findall('{*}pane')),1)

    def test_rejected_input(self):
        for data in [b'',b'PKinvalid', b'not an XML workbook', b'x'*(excel_reader.MAX_FILE+1)]:
            with self.assertRaises(ValueError):
                excel_reader.extract(data)

    def test_coordinates(self):
        self.assertEqual(excel_reader.address('AAA104'),(104,702))
        with self.assertRaises(ValueError):
            excel_reader.address('A0')


if __name__ == '__main__':
    unittest.main()

