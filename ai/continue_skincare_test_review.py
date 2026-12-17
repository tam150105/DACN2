"""Select only replacement proposals; annotations must be authored after reading."""
import json
from ai.prepare_skincare_test_replacements import OUT, protected_records
from ai.prepare_skincare_evaluation import PrefixNearIndex, jsonlines
from ai.prepare_skincare_pilot import tokens

def main():
    files=[OUT/'replacement_proposals.jsonl']+sorted(OUT.glob('replacement_round*.jsonl'))
    attempts=[r for p in files for r in jsonlines(p)]
    decisions={x.split()[0]:x.split()[1] for x in (OUT/'replacement_review.tsv').read_text(encoding='utf-8').splitlines()}
    assert set(decisions)=={r['candidate_id'] for r in attempts}
    accepted={r['replaces_id'] for r in attempts if decisions[r['candidate_id']]!='DROP'}
    pending={r['replaces_id']:r for r in attempts if r['replaces_id'] not in accepted}
    pool=list(jsonlines(OUT/'replacement_candidate_pool.jsonl'))
    used={r['candidate_id'] for r in attempts}
    wordsets=[tokens(r['content']) for r in attempts]
    index=PrefixNearIndex(protected_records())
    chosen=[]
    for key,old in pending.items():
        for r in sorted((r for r in pool if r['group']==old['group']),key=lambda r:(r['item_id']!=old['item_id'],r['candidate_id'])):
            w=tokens(r['content'])
            if r['candidate_id'] in used or index.find(w) or any(10*len(w&v)>=9*len(w|v) for v in wordsets):
                continue
            chosen.append({**r,'replaces_id':key});used.add(r['candidate_id']);wordsets.append(w);break
        else:
            raise ValueError('No candidate for '+key)
    if not chosen:
        print('All replacement slots annotated.');return
    path=OUT/f'replacement_round{len(files)+1}.jsonl'
    assert not path.exists()
    path.write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in chosen),encoding='utf-8')
    for r in chosen:
        print(r['candidate_id'],r['content'])

if __name__=='__main__':main()
