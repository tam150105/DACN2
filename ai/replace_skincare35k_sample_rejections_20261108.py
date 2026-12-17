"""Replace nine sample-screened exclusions/ambiguous product references."""
import csv
import json
from collections import Counter
from pathlib import Path
from ai.prepare_skincare35k_delta_20261108 import ROOT,OUT,PARENT,RAW,sha,save,dump
from ai.prepare_fashion import fingerprint
from ai.prepare_skincare_pilot import category,GROUPS,tokens
from ai.prepare_skincare_evaluation import PrefixNearIndex,jsonlines,triage
from ai.prepare_skincare_20000 import suggest

def main():
    if (OUT/'replacement_report.json').exists():raise FileExistsError('Replacement already finalized')
    selected=list(jsonlines(OUT/'selection_provenance.jsonl'))
    drafts=list(jsonlines(OUT/'weak_drafts_10650.jsonl'))
    audit=json.loads((OUT/'assistant_target_audit_100.json').read_text(encoding='utf-8'))['records']
    reject={r['id']:r for r in audit if r['content_disposition']!='candidate'}
    assert len(reject)==9
    report=json.loads((OUT/'selection_report.json').read_text(encoding='utf-8'))
    public=[ROOT/p for p in report['protected_files']]
    protected=set(r['text_hash'] for r in selected)
    for split in ('train','validation','test'):
        protected.update(fingerprint(r['text']) for r in jsonlines(PARENT/f'{split}.jsonl'))
    for p in public:
        assert sha(p)==report['protected_files'][str(p.relative_to(ROOT))]
        with p.open(encoding='utf-8-sig',newline='') as f:
            protected.update(fingerprint(r['content']) for r in csv.DictReader(f))
    for p in report['quarantine_files']:
        for r in jsonlines(ROOT/p):
            text=r.get('content',r.get('text',''))
            if text:protected.add(fingerprint(text))
    pool=[];counts=Counter();csv.field_size_limit(10_000_000)
    with RAW.open(encoding='utf-8-sig',newline='') as f:
        for n,r in enumerate(csv.DictReader(f),2):
            text=r['comment'];h=fingerprint(text);g=category(r['product_name'])
            if g not in GROUPS or counts[g]>=300 or h in protected or not 40<=len(text)<=400 or triage(text):continue
            labels,evidence,flags,changes=suggest(text)
            if flags:continue
            protected.add(h);counts[g]+=1
            pool.append({'content':text,'text_hash':h,'group':g,'item_id':r['item_id'],
                'product_name':r['product_name'],'raw_line':n,'previous_draft_id':None})
            if all(counts[g]>=300 for g in GROUPS):break
    idx=PrefixNearIndex(pool);blocked=set();queried=set()
    def block(text):
        words=tokens(text);key=frozenset(words)
        if key in queried:return
        queried.add(key)
        for i in idx.find(words):
            if i not in blocked:
                blocked.add(i)
                for t in idx.prefix(idx.sets[i]):idx.postings[t].discard(i)
    for split in ('train','validation','test'):
        for r in jsonlines(PARENT/f'{split}.jsonl'):block(r['text'])
    for r in selected:block(r['content'])
    for p in public:
        with p.open(encoding='utf-8-sig',newline='') as f:
            for r in csv.DictReader(f):block(r['content'])
    for path in report['quarantine_files']:
        for r in jsonlines(ROOT/path):
            t=r.get('content',r.get('text',''))
            if t:block(t)
    replacements={};product_counts=Counter(r['product_name'] for r in selected if r['pilot_id'] not in reject)
    for r in jsonlines(PARENT/'train.jsonl'):
        if r['source']=='skincare':product_counts[r.get('product_name','')]+=1
    for old in selected:
        if old['pilot_id'] not in reject:continue
        i=next(i for i,r in enumerate(pool) if i not in blocked and r['group']==old['group'] and product_counts[r['product_name']]<700)
        r={**pool[i],'pilot_id':f'SKIN-35D-{10651+len(replacements):05d}',
           'selection_target':old['selection_target'],'replaces_id':old['pilot_id']}
        product_counts[r['product_name']]+=1;replacements[old['pilot_id']]=r;block(r['content']);blocked.add(i)
    save(OUT/'selection_before_sample_replacements.jsonl',selected)
    save(OUT/'drafts_before_sample_replacements.jsonl',drafts)
    new_selected=[];new_drafts=[];by_id={r['pilot_id']:r for r in drafts}
    audit_by_id={r['id']:r for r in audit if r['content_disposition']=='candidate'}
    classes={-100:'uncertain',0:'not_mentioned',1:'negative',2:'neutral',3:'positive'}
    for old in selected:
        if old['pilot_id'] not in replacements:
            draft=by_id[old['pilot_id']]
            if old['pilot_id'] in audit_by_id:
                checked=audit_by_id[old['pilot_id']]
                draft['labels'].update({a:classes[v] for a,v in checked['proposed'].items()})
                draft['assistant_reviewed_aspects']=checked['reviewed_aspects']
                draft['target_audit_origin']='assistant_direct_full_text_sample_20261108'
            new_selected.append(old);new_drafts.append(draft);continue
        r=replacements[old['pilot_id']];labels,evidence,flags,changes=suggest(r['content'])
        new_selected.append(r);new_drafts.append({**r,'labels':labels,'evidence':evidence,
            'content_qc_flags':flags,'reviewed':False,'gold':False,'human_confirmed':False,
            'eligible_for_training':False,'status':'rule_draft_requires_review',
            'label_origin':'weak_rules_not_manual','purpose':'train_only','rule_adjustments':changes})
    assert len(new_selected)==10650==len({r['text_hash'] for r in new_selected})
    assert Counter(r['group'] for r in new_selected)==Counter(r['group'] for r in selected)
    save(OUT/'selection_provenance.jsonl',new_selected);save(OUT/'weak_drafts_10650.jsonl',new_drafts)
    dump(OUT/'replacement_report.json',{'rejected_sample_rows':list(reject.values()),
        'replacements':list(replacements.values()),'training_started':False,
        'replacements_are_unreviewed_candidates':True})
    report.update(sample_screened_rows=100,sample_target_cells_read=200,sample_replaced_rows=9,
        reused_candidate_texts=sum(bool(r['previous_draft_id']) for r in new_selected),
        fresh_candidate_texts=sum(not r['previous_draft_id'] for r in new_selected))
    dump(OUT/'selection_report.json',report)
    print('Replaced 9 sample exclusions; 10650 candidates retained; group counts unchanged.')

if __name__=='__main__':main()
