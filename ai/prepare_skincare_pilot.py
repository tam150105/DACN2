"""Prepare development-only, unlabeled pilot; preserve original CSVs."""
import csv
import hashlib
import json
import random
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from ai.audit_skincare import ROOT, DATA, fingerprint

OUT = ROOT/'data/processed/skincare_pilot_v1'
ASPECTS = ['skincare_texture','skincare_effectiveness','skin_suitability','skin_reaction',
           'smell','price','packing','shipping']
GROUPS = ['moisturizer','serum','sunscreen']

def ascii_text(value):
    return ''.join(c for c in unicodedata.normalize('NFD',value.casefold().replace('đ','d')) if not unicodedata.combining(c))

def category(name):
    name = ascii_text(name)
    if re.search(r'\b(co the|body|duong the|duong toc|dau goi|dau xa|xa toc|cho toc|long mi|duong mi|kem danh rang|tay chan|duong moi|rua tay|duong tay)\b',name):
        return 'outside_facial_scope'
    if re.search(r'\b(rua mat|cleanser|tay trang|toner|nuoc hoa hong|mat na|mask|tay da chet)\b',name):
        return 'other_or_mixed_skincare'
    sun = bool(re.search(r'\b(chong nang|sunscreen|sunblock|uv milk|uv gel)\b',name))
    serum = bool(re.search(r'\b(serum|tinh chat|duong chat|ampoule)\b',name))
    cream = bool(re.search(r'\b(kem duong|kem dem|sua duong|moisturizer|moisturiser|gel duong)\b',name))
    if re.search(r'\b(combo|bo doi|bo serum|bo [234])\b',name) and sum([sun,serum,cream])>1:
        return 'other_or_mixed_skincare'
    if sun:
        return 'sunscreen'
    if serum and cream:
        return 'other_or_mixed_skincare'
    if serum:
        return 'serum'
    if cream:
        return 'moisturizer'
    return 'unclassified'

def band(rating):
    return 'low' if rating in {'1','2'} else ('middle' if rating=='3' else ('high' if rating in {'4','5'} else 'unknown'))

def tokens(text):
    return set(re.findall(r'\w+',ascii_text(text)))

def main():
    csv.field_size_limit(10_000_000)
    OUT.mkdir(parents=True,exist_ok=True)
    if (OUT/'pilot_300.json').exists():
        previous=json.loads((OUT/'pilot_300.json').read_text(encoding='utf-8'))
        if '--refresh-unannotated' not in sys.argv or any(set(row)&set(ASPECTS) for row in previous):
            raise FileExistsError('Pilot already exists; do not overwrite completed annotations.')
    holdout=set()
    for filename in ['absa/val_3class_balanced.csv','tests/absa/test_3class_balanced.csv']:
        with (DATA/filename).open(encoding='utf-8-sig',newline='') as stream:
            holdout.update(fingerprint(row['content']) for row in csv.DictReader(stream))
    for filename in ['validation.jsonl','test.jsonl']:
        path=ROOT/'data/processed/combined'/filename
        if path.exists():
            with path.open(encoding='utf-8') as stream:
                for line in stream:
                    row=json.loads(line)
                    holdout.add(fingerprint(row['text']))
    counts=Counter()
    inventory=defaultdict(Counter)
    names=defaultdict(Counter)
    reservoir=defaultdict(list)
    bucket_seen=Counter()
    rng=random.Random(42)
    seen=set()
    products=defaultdict(set)
    source=DATA/'raw_source/reviews_final_cleaned.csv'
    with source.open(encoding='utf-8-sig',newline='') as stream, (OUT/'candidate_pool.jsonl').open('w',encoding='utf-8') as pool:
        for line,row in enumerate(csv.DictReader(stream),start=2):
            counts['raw_rows']+=1
            item=row['item_id']
            group=category(row['product_name'])
            names[item][row['product_name']]+=1
            inventory[item][group]+=1
            if group not in GROUPS:
                counts[group]+=1
                continue
            text=row['comment'] or ''
            key=fingerprint(text)
            if key in holdout:
                counts['excluded_exact_holdout_text']+=1
                continue
            if key in seen:
                counts['excluded_duplicate_text']+=1
                continue
            seen.add(key)
            if '\ufffd' in text or not text.strip() or len(re.findall(r'\w+',text))<4:
                counts['quarantine_short_or_encoding']+=1
                continue
            if re.search(r'https?://|\b(zalo|telegram|inbox)\b',text,re.I):
                counts['quarantine_promotion_or_contact_hint']+=1
                continue
            rating_band=band(row['rating_star'])
            if rating_band=='unknown' or not item:
                counts['quarantine_missing_sampling_metadata']+=1
                continue
            record={'raw_row':line,'review_id':row['review_id'],'item_id':item,
                    'product_name':row['product_name'],'group':group,'content':text,
                    'text_hash':key.hex(),'sampling_rating':row['rating_star'],
                    'sampling_band':rating_band,'group_status':'name_rule_requires_review',
                    'purpose':'development_pilot_pool_not_gold_test'}
            pool.write(json.dumps(record,ensure_ascii=False)+'\n')
            counts['candidate_'+group]+=1
            products[group].add(item)
            bucket=(group,rating_band,item)
            bucket_seen[bucket]+=1
            entries=reservoir[bucket]
            if len(entries)<15:
                entries.append(record)
            else:
                index=rng.randrange(bucket_seen[bucket])
                if index<15:
                    entries[index]=record
    selected=[]
    used_items=Counter()
    selected_tokens=[]
    rejected_near=0
    for group in GROUPS:
        for rating_band,quota in [('low',30),('middle',20),('high',50)]:
            candidates=[r for (g,b,item),rows in reservoir.items() if (g,b)==(group,rating_band) for r in rows]
            rng.shuffle(candidates)
            chosen=0
            while chosen<quota:
                eligible=[r for r in candidates if used_items[r['item_id']]<8]
                if not eligible:
                    raise ValueError(f'Insufficient diverse candidates: {group}/{rating_band}: {chosen}/{quota}')
                record=min(eligible,key=lambda r: used_items[r['item_id']])
                candidates.remove(record)
                wordset=tokens(record['content'])
                if any(len(wordset & old)/max(1,len(wordset|old))>=0.9 for old in selected_tokens):
                    rejected_near+=1
                    continue
                selected_tokens.append(wordset)
                used_items[record['item_id']]+=1
                record=dict(record,pilot_id=f'SKIN-P{len(selected)+1:04d}')
                selected.append(record)
                chosen+=1
    # Do not present sampling stars or inherited labels to annotators.
    rng.shuffle(selected)
    for i,row in enumerate(selected,1):
        row['pilot_id']=f'SKIN-P{i:04d}'
    assert len(selected)==300 and len({r['text_hash'] for r in selected})==300
    assert all(bytes.fromhex(r['text_hash']) not in holdout for r in selected)
    report={'seed':42,'counts':dict(counts),'candidate_products':{g:len(v) for g,v in products.items()},
            'pilot_reviews':len(selected),'pilot_products':len(used_items),
            'pilot_groups':dict(Counter(r['group'] for r in selected)),
            'pilot_group_bands':dict(Counter(f"{r['group']}/{r['sampling_band']}" for r in selected)),
            'max_reviews_per_item':max(used_items.values()),'near_duplicate_pilot_candidates_skipped':rejected_near,
            'limitations':['Product grouping is provisional name-based, not manual verification.',
                'Only exact text exclusion against published and cached legacy holdouts; near-duplicate holdout protection pending.',
                'Token-set Jaccard >=0.9 checked within pilot only, not full corpus deduplication.',
                'Length/contact filters quarantine candidates; they do not prove spam.',
                'Pilot is for guideline development, never a fresh final test set.'],
            'label_status':'all 8 annotation fields blank; no auto labels',
            'source_sha256':hashlib.file_digest(source.open('rb'),'sha256').hexdigest()}
    inventory_rows=[{'item_id':item,'raw_reviews':sum(c.values()),'group_counts':dict(c),
                     'product_name':names[item].most_common(1)[0][0]} for item,c in inventory.items()]
    (OUT/'product_inventory.json').write_text(json.dumps(inventory_rows,ensure_ascii=False,indent=2),encoding='utf-8')
    (OUT/'pilot_300.json').write_text(json.dumps(selected,ensure_ascii=False,indent=2),encoding='utf-8')
    (OUT/'preparation_report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=='__main__':
    main()
