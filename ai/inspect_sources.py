"""Read original ABSA files and report schemas without extracting remote archives."""
import csv
import io
import json
import zipfile
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1] / 'data/raw'
ROOT.mkdir(parents=True, exist_ok=True)

def fetch(url, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.exists():
        with urlopen(url, timeout=90) as response:
            target.write_bytes(response.read())
    return target.read_bytes()

archive = fetch('https://raw.githubusercontent.com/quochungvnu24/ViCloABSA/main/ViCloABSA.zip', ROOT / 'vicloabsa/ViCloABSA.zip')
with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
    for entry in bundle.infolist():
        if entry.is_dir() or '__MACOSX' in entry.filename:
            continue
        print('VICLO FILE', entry.filename, entry.file_size)
        if entry.filename.lower().endswith(('.json', '.jsonl', '.csv', '.txt')):
            content = bundle.read(entry).decode('utf-8-sig')
            print(content[:2200])

repo = 'https://raw.githubusercontent.com/linh222/Aspect-based-Sentiment-Analysis-for-Vietnamese-Reviews-about-Beauty-Product-on-E-commerce-Websites/main/data/'
for name in ('data_train.csv', 'data_val.csv', 'data_test.csv'):
    content = fetch(repo + name, ROOT / 'lipstick' / name).decode('utf-8-sig')
    rows = list(csv.DictReader(io.StringIO(content)))
    print('LIPSTICK FILE', name, 'ROWS', len(rows), 'COLUMNS', list(rows[0]))
    print(json.dumps(rows[:2], ensure_ascii=False))
