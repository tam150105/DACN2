"""Independent source/provenance and exported XLSX validation."""
import csv
import json
import zipfile
from xml.etree import ElementTree as ET
from ai.prepare_skincare_pilot import OUT, DATA, ROOT, ASPECTS

def main():
    pilot=json.loads((OUT/'pilot_300.json').read_text(encoding='utf-8'))
    wanted={x['raw_row']:x for x in pilot}
    count=0
    with (DATA/'raw_source/reviews_final_cleaned.csv').open(encoding='utf-8-sig',newline='') as stream:
        for i,row in enumerate(csv.DictReader(stream),2):
            if i in wanted:
                assert row['comment']==wanted[i]['content']
                assert row['item_id']==wanted[i]['item_id']
                count+=1
    assert count==300
    report=json.loads((OUT/'preparation_report.json').read_text(encoding='utf-8'))
    counts=report['counts']
    assert sum(v for k,v in counts.items() if k!='raw_rows')==counts['raw_rows']
    assert all(not set(row)&set(ASPECTS) for row in pilot)
    print('Verified 300 original texts and item IDs; labels absent; 834251 dispositions reconcile.')
    ns={'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
    path=ROOT/'outputs/skincare-pilot-20261021/Skincare_Pilot_300.xlsx'
    with zipfile.ZipFile(path) as z:
        sheet=ET.fromstring(z.read('xl/worksheets/sheet2.xml'))
        cells={c.attrib['r']:c for c in sheet.findall('.//m:sheetData/m:row/m:c',ns)}
        for i in range(5,305):
            assert cells[f'D{i}'].find('m:f',ns) is None, f'Review interpreted as formula: D{i}'
            for letter in 'EFGHIJKL':
                cell=cells.get(f'{letter}{i}')
                assert cell is None or (cell.find('m:f',ns) is None and cell.find('m:v',ns) is None and cell.find('m:is',ns) is None)
        validations=sheet.findall('.//m:dataValidation',ns)
        assert len(validations)>=2
        assert len(sheet.findall('.//m:sheetData/m:row',ns))>=302
    print('XLSX has 300 records, 2400 blank label cells, dropdown validations, and no formulas in review cells.')

if __name__=='__main__':
    main()
