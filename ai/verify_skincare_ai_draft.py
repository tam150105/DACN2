import json
import zipfile
from collections import Counter
from xml.etree import ElementTree as ET
from ai.prepare_skincare_pilot import ROOT

NS={'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
DIR=ROOT/'outputs/skincare-pilot-20261021'

def read(path):
    with zipfile.ZipFile(path) as z:
        shared=[]
        if 'xl/sharedStrings.xml' in z.namelist():
            tree=ET.fromstring(z.read('xl/sharedStrings.xml'))
            shared=[''.join(x.itertext()) for x in tree]
        tree=ET.fromstring(z.read('xl/worksheets/sheet2.xml'))
        values, formulas={},{}
        for c in tree.findall('.//m:sheetData/m:row/m:c',NS):
            key=c.attrib['r']
            raw=c.find('m:v',NS)
            value=raw.text if raw is not None else None
            if c.attrib.get('t')=='s' and value is not None:
                value=shared[int(value)]
            elif c.attrib.get('t')=='inlineStr':
                value=''.join(c.find('m:is',NS).itertext())
            values[key]=value
            formula=c.find('m:f',NS)
            if formula is not None:
                formulas[key]=formula.text
        validations=[(x.attrib.get('sqref'),x.attrib.get('type'),x.findtext('m:formula1',namespaces=NS)) for x in tree.findall('.//m:dataValidation',NS)]
        panes=[p.attrib for p in tree.findall('.//m:pane',NS)]
        tables=[(x.attrib.get('name'),x.attrib.get('ref')) for name in z.namelist() if name.startswith('xl/tables/table') and name.endswith('.xml') for x in [ET.fromstring(z.read(name))]]
    return values,formulas,validations,panes,tables

def main():
    old=read(DIR/'Skincare_Pilot_300.xlsx')
    new=read(DIR/'Skincare_Pilot_300_AI_Draft.xlsx')
    assert old[1]==new[1], 'Formulas changed'
    assert old[2:]==new[2:], 'Validations/panes/tables changed'
    labels=Counter()
    for row in range(5,305):
        for col in ['A','B','C','D','M']:
            assert old[0].get(f'{col}{row}')==new[0].get(f'{col}{row}')
        for col in 'EFGHIJKL':
            address=f'{col}{row}'
            assert not old[0].get(address), 'Original annotations must remain blank'
            if row<=34:
                assert new[0].get(address)
                labels[new[0][address]]+=1
            else:
                assert not new[0].get(address), 'Unexpected annotation beyond first 30'
        if row<=34:
            assert new[0][f'P{row}']=='AI nháp — chưa duyệt'
        else:
            for col in ['N','O','P','Q']:
                assert old[0].get(f'{col}{row}')==new[0].get(f'{col}{row}')
    assert sum(labels.values())==240
    print(json.dumps({'draft_rows':30,'label_cells':240,'labels':dict(labels),
                      'remaining_blank_rows':270,'formulas_dropdowns_panes_tables_preserved':True,
                      'original_workbook_blank':True},ensure_ascii=False))

if __name__=='__main__':
    main()
