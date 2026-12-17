"""Versioned internal FashionReviews holdout with conservative lexical groups.

No inference of synthetic provenance: lexical grouping cannot find every paraphrase.
Original public benchmark splits remain fixed; their existing near overlaps are reported.
"""
import hashlib
import json
import random
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

from ai.combined_data import ASPECT_NAMES, IGNORE


def shingles(text):
    words = unicodedata.normalize('NFKC', text).casefold().split()
    if len(words) < 2:
        return {tuple(words)}
    return set(zip(words, words[1:]))


def grouped_fashion_split(parts, seed=42, max_candidates=50000, progress=None):
    """80/10/10 by whole group; anchors to fixed benchmark splits take precedence.

    Prefix filtering enumerates candidate pairs for bigram-set Jaccard >= .85.
    Candidate cap fails closed, never silently truncates the overlap check.
    Source lineage/product IDs, if unavailable, cannot be reconstructed here.
    """
    records = sorted((dict(r) for rows in parts.values() for r in rows),
                     key=lambda r: (r['source'], r['id']))
    if not records or not any(r['source']=='fashionreviews' for r in records):
        raise ValueError('FashionReviews rows required.')
    parent = list(range(len(records)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    def union(a, b):
        a, b = find(a), find(b)
        if a != b:
            parent[max(a, b)] = min(a, b)

    sets = [shingles(r['text']) for r in records]
    frequency = Counter(token for tokens in sets for token in tokens)
    index = defaultdict(list)
    exact, near_pairs, comparisons = {}, 0, 0
    for i, tokens in enumerate(sets):
        if records[i]['text_hash'] in exact:
            union(i, exact[records[i]['text_hash']])
        else:
            exact[records[i]['text_hash']] = i
        ordered = sorted(tokens, key=lambda t: (frequency[t], t))
        prefix = ordered[:len(tokens) - (17*len(tokens)+19)//20 + 1]
        candidates = set()
        for token in prefix:
            for j in index[token]:
                if 20*min(len(tokens),len(sets[j])) >= 17*max(len(tokens),len(sets[j])):
                    candidates.add(j)
                    if len(candidates) > max_candidates:
                        raise ValueError('Candidate cap exceeded; inspect repetitive text before splitting. No snapshot written.')
        for j in candidates:
            intersection = len(tokens & sets[j])
            comparisons += 1
            if 20*intersection >= 17*(len(tokens)+len(sets[j])-intersection):
                union(i, j)
                near_pairs += 1
        for token in prefix:
            index[token].append(i)
        if progress and (i+1)%10000==0:
            progress(f'Grouped {i+1}/{len(records)} rows; candidate comparisons={comparisons}')
    del sets, index, frequency
    groups = defaultdict(list)
    for i in range(len(records)):
        groups[find(i)].append(i)
    output = {s: [] for s in ('train','validation','test')}
    # Leave all non-FashionReviews benchmark rows exactly in their original split.
    for r in records:
        if r['source'] != 'fashionreviews':
            output[r['split']].append(r)
    movable, memberships, exclusions = [], [], []
    pinned, preexisting = Counter(), 0
    for members in groups.values():
        fashion = [records[i] for i in members if records[i]['source']=='fashionreviews']
        anchors = {records[i]['split'] for i in members if records[i]['source']!='fashionreviews'}
        if len(anchors)>1:
            preexisting += 1
        if not fashion:
            continue
        # Stable group identity does not use labels, seed or split membership.
        gid = hashlib.sha256('\n'.join(sorted({records[i]['text_hash'] for i in members})).encode()).hexdigest()
        if len(anchors)>1:
            exclusions.extend({'id':r['id'],'reason':'group touches multiple fixed benchmark splits',
                               'group_id':gid} for r in fashion)
            continue
        if anchors:
            split = next(iter(anchors))
            pinned[split] += len(fashion)
            for r in fashion:
                output[split].append(dict(r, split=split, split_group=gid,
                                          evaluation_status='internal_public_provenance_unverified'))
                memberships.append({'id':r['id'],'group_id':gid,'split':split,'anchored':True})
        else:
            movable.append((gid, fashion))
    random.Random(seed).shuffle(movable)
    total = sum(len(rows) for _,rows in movable) + sum(pinned.values())
    targets = {'train':.8*total, 'validation':.1*total, 'test':.1*total}
    assigned = Counter(pinned)
    # Greedy deficits, using groups rather than individual rows; ratios are approximate.
    for gid, rows in movable:
        split = max(targets, key=lambda s: targets[s]-assigned[s])
        assigned[split] += len(rows)
        for r in rows:
            output[split].append(dict(r,split=split,split_group=gid,
                                     evaluation_status='internal_public_provenance_unverified'))
            memberships.append({'id':r['id'],'group_id':gid,'split':split,'anchored':False})
    fashion_groups = defaultdict(set)
    hashes = {}
    for split, rows in output.items():
        hashes[split] = {r['text_hash'] for r in rows}
        for r in rows:
            if r['source']=='fashionreviews':
                fashion_groups[r['split_group']].add(split)
    if any(len(splits)>1 for splits in fashion_groups.values()):
        raise AssertionError('Fashion group crosses splits.')
    for a,b in [('train','validation'),('train','test'),('validation','test')]:
        if hashes[a]&hashes[b]:
            raise ValueError('Input benchmark contains cross-split exact duplicates; resolve before splitting.')
    if any(not any(r['source']=='fashionreviews' for r in rows) for rows in output.values()):
        raise ValueError('Too few independent FashionReviews groups for three splits.')
    report = {'seed':seed, 'requested_ratio':[.8,.1,.1], 'fashion_counts':dict(assigned),
        'pinned_to_fixed_benchmarks':dict(pinned), 'excluded_fashion_rows':len(exclusions),
        'lexical_jaccard_threshold':.85, 'candidate_comparisons':comparisons,
        'lexical_pair_edges':near_pairs, 'fashion_group_count':len(fashion_groups),
        'largest_fashion_group':max(Counter(r['group_id'] for r in memberships).values()),
        'preexisting_fixed_benchmark_groups_crossing_splits':preexisting,
        'limits':['Unknown augmentation lineage; semantic paraphrases may cross lexical groups',
                  'Internal public holdout, not independently human-annotated real-world gold',
                  'Prior checkpoint already exposed to new FashionReviews holdouts; train from base',
                  'Original non-FashionReviews splits unchanged; existing near overlaps reported'],
        'class_counts':{s:{a:dict(Counter(r['labels'][i] for r in rows if r['source']=='fashionreviews'))
                         for i,a in enumerate(ASPECT_NAMES)} for s,rows in output.items()}}
    return output, report, memberships, exclusions


def save_candidate(parts, destination, seed=42, progress=None):
    destination = Path(destination)
    if destination.exists():
        raise FileExistsError('Use a new candidate directory; old splits are never overwritten.')
    output, report, memberships, exclusions = grouped_fashion_split(parts,seed=seed,progress=progress)
    destination.mkdir(parents=True)
    for split,rows in output.items():
        (destination/f'{split}.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows),encoding='utf-8')
    for filename,rows in [('group_membership.jsonl',memberships),('excluded_fashion.jsonl',exclusions)]:
        (destination/filename).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows),encoding='utf-8')
    (destination/'split_report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    return report
