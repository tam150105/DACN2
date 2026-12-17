"""Adapters for three ABSA sources, masked labels, and holdout protection."""
import csv
import io
import json
import zipfile
from collections import Counter, defaultdict
from pathlib import Path
from urllib.request import urlopen

from ai.prepare_fashion import fingerprint, download

ASPECT_NAMES = ['fabric', 'fashion_style', 'fashion_design', 'size_fit', 'price',
                'service_combined', 'general_product', 'lipstick_colour',
                'lipstick_texture', 'smell', 'staying_power', 'shipping', 'packing']
CLASSES = ['not_mentioned', 'negative', 'neutral', 'positive']
EXPANDED_ASPECT_NAMES = ASPECT_NAMES + ['skincare_texture', 'skincare_effectiveness', 'skin_suitability', 'skin_reaction']
IGNORE = -100


def smoke_subset(records, sources, per_source=16):
    """Keep every requested source represented in a small technical run."""
    counts = Counter()
    selected = []
    for item in records:
        source = item['source']
        if source in sources and counts[source] < per_source:
            selected.append(item)
            counts[source] += 1
    missing = set(sources) - set(counts)
    if missing:
        raise ValueError(f'Missing smoke-test sources: {sorted(missing)}')
    return selected
FASHION_MAP = {'Chất liệu': 'fabric', 'Kiểu dáng': 'fashion_style',
               'Kích cỡ': 'size_fit', 'Giá cả': 'price', 'Dịch vụ': 'service_combined'}
VICLO_MAP = {'Material': 'fabric', 'Design': 'fashion_design', 'Price': 'price',
             'Service': 'service_combined', 'General': 'general_product'}
LIP_MAP = {'colour': 'lipstick_colour', 'texture': 'lipstick_texture', 'smell': 'smell',
           'stayingpower': 'staying_power', 'price': 'price', 'shipping': 'shipping', 'packing': 'packing'}


def fetch_originals(raw):
    raw = Path(raw)
    download(raw / 'fashionreviews')
    urls = {'vicloabsa/ViCloABSA.zip': 'https://raw.githubusercontent.com/quochungvnu24/ViCloABSA/main/ViCloABSA.zip'}
    repo = 'https://raw.githubusercontent.com/linh222/Aspect-based-Sentiment-Analysis-for-Vietnamese-Reviews-about-Beauty-Product-on-E-commerce-Websites/main/data/'
    for name in ('data_train.csv', 'data_val.csv', 'data_test.csv'):
        urls['lipstick/' + name] = repo + name
    for name, url in urls.items():
        target = raw / name
        target.parent.mkdir(parents=True, exist_ok=True)
        if not target.exists():
            temporary = target.with_suffix('.part')
            with urlopen(url, timeout=120) as response:
                temporary.write_bytes(response.read())
            temporary.replace(target)


def record(text, source, industry, split, labels, identifier, original):
    if not text.strip():
        raise ValueError('empty text')
    return {'id': identifier, 'text': text.strip(), 'text_hash': fingerprint(text),
            'source': source, 'industry': industry, 'split': split,
            'labels': [labels.get(aspect, IGNORE) for aspect in ASPECT_NAMES],
            'original_labels': original, 'gold': False}


def fashion_record(row, identifier):
    labels = {}
    for column, aspect in FASHION_MAP.items():
        number = float(row[column])
        if not number.is_integer() or int(number) not in range(4):
            raise ValueError(f'invalid label {column}')
        labels[aspect] = int(number)
    return record(row['Nội dung review'], 'fashionreviews', 'fashion', 'train', labels, identifier, row)


def viclo_record(row, split, identifier):
    polarities = defaultdict(set)
    for start, end, annotation in row['aspect-sentiment']:
        category, sentiment = annotation.split('#')
        if category not in VICLO_MAP or sentiment not in CLASSES[1:]:
            raise ValueError('unknown span label')
        polarities[VICLO_MAP[category]].add(CLASSES.index(sentiment))
    labels = {}
    for aspect in VICLO_MAP.values():
        values = polarities[aspect]
        labels[aspect] = next(iter(values)) if len(values) == 1 else (IGNORE if values else 0)
    return record(row['comment'], 'vicloabsa', 'fashion', split, labels, identifier, row['aspect-sentiment'])


def lipstick_record(row, split, identifier):
    labels = {}
    for column, aspect in LIP_MAP.items():
        value = row[column].strip().lower()
        if value and value not in CLASSES[1:]:
            raise ValueError(f'unknown sentiment: {value}')
        labels[aspect] = CLASSES.index(value) if value else 0
    result = record(row['data'], 'lipstick', 'beauty', split, labels, identifier, row)
    result['source_others'] = row.get('others', '')
    return result


def protect_splits(records):
    """Global text protection: test wins over val, val wins over train.

    Same text+industry+source within a split is deduplicated. Label conflicts
    mask the disputed category, never arbitrarily pick a sentiment.
    """
    priority = {'train': 0, 'validation': 1, 'test': 2}
    preferred = {}
    for item in records:
        key = item['text_hash']
        preferred[key] = max(preferred.get(key, 0), priority[item['split']])
    stats = Counter()
    grouped = {}
    disputed = defaultdict(set)
    for item in records:
        if priority[item['split']] != preferred[item['text_hash']]:
            stats['removed_holdout_overlap'] += 1
            continue
        key = (item['text_hash'], item['industry'], item['source'])
        if key not in grouped:
            grouped[key] = {**item, 'labels': list(item['labels'])}
            continue
        stats['duplicate_rows'] += 1
        previous = grouped[key]
        for index, value in enumerate(item['labels']):
            if index in disputed[key] or value == IGNORE:
                continue
            old = previous['labels'][index]
            if old == IGNORE:
                previous['labels'][index] = value
            elif old != value:
                previous['labels'][index] = IGNORE
                disputed[key].add(index)
                stats['masked_duplicate_conflicts'] += 1
    result = []
    for item in grouped.values():
        if all(value == IGNORE for value in item['labels']):
            stats['removed_no_supervision'] += 1
        else:
            result.append(item)
    # Same wording can remain in a split under multiple sources, retaining their
    # different annotation guidelines. It can never span train/validation/test.
    split_hashes = {split: {item['text_hash'] for item in result if item['split'] == split}
                    for split in priority}
    assert not split_hashes['train'] & (split_hashes['validation'] | split_hashes['test'])
    assert not split_hashes['validation'] & split_hashes['test']
    return result, dict(stats)


def build_combined(raw, destination):
    import hashlib
    raw, destination = Path(raw), Path(destination)
    records, rejected = [], []
    files = sorted((raw / 'fashionreviews').glob('*.csv'))
    if len(files) != 1:
        raise ValueError('Expected exactly one FashionReviews CSV; inspect source version.')
    with files[0].open(encoding='utf-8-sig', newline='') as stream:
        for index, row in enumerate(csv.DictReader(stream), 2):
            try:
                records.append(fashion_record(row, f'fashionreviews:{index}'))
            except (KeyError, ValueError, OverflowError) as error:
                rejected.append({'source': 'fashionreviews', 'row': index, 'error': str(error)})
    with zipfile.ZipFile(raw / 'vicloabsa/ViCloABSA.zip') as archive:
        for split, name in [('train', 'train_data.json'), ('validation', 'dev_data.json'), ('test', 'test_data.json')]:
            for index, row in enumerate(json.loads(archive.read(name).decode('utf-8-sig'))):
                records.append(viclo_record(row, split, f'vicloabsa:{split}:{index}'))
    for split, name in [('train', 'data_train.csv'), ('validation', 'data_val.csv'), ('test', 'data_test.csv')]:
        with (raw / 'lipstick' / name).open(encoding='utf-8-sig', newline='') as stream:
            for index, row in enumerate(csv.DictReader(stream), 2):
                records.append(lipstick_record(row, split, f'lipstick:{split}:{index}'))
    retained, stats = protect_splits(records)
    destination.mkdir(parents=True, exist_ok=True)
    counts = Counter((item['split'] + ':' + item['source']) for item in retained)
    for split in ('train', 'validation', 'test'):
        with (destination / (split + '.jsonl')).open('w', encoding='utf-8') as stream:
            for item in retained:
                if item['split'] == split:
                    stream.write(json.dumps(item, ensure_ascii=False) + '\n')
    with (destination / 'rejected.jsonl').open('w', encoding='utf-8') as stream:
        for item in rejected:
            stream.write(json.dumps(item, ensure_ascii=False) + '\n')
    report = {'valid_input_rows': len(records), 'rejected_rows': len(rejected),
              'split_source_counts': dict(counts), 'cleanup': stats,
              'aspects': ASPECT_NAMES, 'classes': CLASSES, 'ignore_index': IGNORE,
              'evaluation_status': 'cleaned_public_benchmarks_not_manual_domain_gold',
              'near_duplicate_check': 'pending',
              'fashion_style_and_viclo_design': 'separate_heads_pending_annotation_alignment',
              'source_checksums': {str(path.relative_to(raw)): hashlib.sha256(path.read_bytes()).hexdigest()
                                   for path in raw.rglob('*') if path.is_file() and path.suffix in ('.csv', '.zip')}}
    (destination / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    return report
