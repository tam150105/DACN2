"""Apply logged direct audit and publish isolated review batches, never train gold."""
from collections import Counter
from copy import deepcopy
import json
from pathlib import Path
import zipfile

from ai.annotate_skincare35k_full import write_rows
from ai.skincare35k_context_revision import digest
from ai.skincare_teacher_draft import ASPECTS, CLASSES

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT/'data/processed/skincare35000_full_annotation_v2_20261027'
AUDIT = ROOT/'artifacts/skincare35000_full_annotation_20261027'
FINAL = ROOT/'data/processed/skincare35000_annotated_review_v3_20261027'
PUBLIC = ROOT/'frontend/public/annotation/skincare35000-v3'


def apply_direct(rows, decisions):
    result = deepcopy(rows)
    by_id = {r['pilot_id']: r for r in result}
    seen = set()
    for d in decisions:
        key = d['pilot_id'], d['aspect']
        if key in seen:
            raise ValueError('Duplicate direct target')
        seen.add(key)
        r = by_id[d['pilot_id']]
        if r['content'] != d['content'] or d['aspect'] not in ASPECTS:
            raise ValueError('Direct audit content/taxonomy mismatch')
        a, value = d['aspect'], d['after']
        if value not in CLASSES+['uncertain']:
            raise ValueError('Invalid direct annotation')
        if r['content_disposition'] != 'candidate' and value != 'uncertain':
            raise ValueError('Quarantined cells must remain masked')
        event = {**d, 'pre_audit_proposal': r['labels'][a], 'text_hash': r['text_hash']}
        r['labels'][a] = value
        r['inspection_codes'][a] = CLASSES.index(value) if value != 'uncertain' else -100
        r.setdefault('assistant_direct_target_reviews', []).append(event)
        for e in r['annotation_ledger']:
            if e['aspect'] == a:
                e.update(proposed=value, reason='assistant_direct_target_review',
                         method='assistant_direct_target_review_not_independent_gold', audit_note=d['note'])
    return result


def main():
    if FINAL.exists() or PUBLIC.exists():
        raise FileExistsError('Preserve published annotation versions')
    rows = [json.loads(x) for x in (SOURCE/'annotated_candidates.jsonl').read_text(encoding='utf-8').splitlines()]
    decisions = json.loads((AUDIT/'direct_decisions_64.json').read_text(encoding='utf-8'))
    assert len(rows) == 15216 and len(decisions) == 64
    final = apply_direct(rows, decisions)
    FINAL.mkdir(parents=True)
    PUBLIC.mkdir(parents=True)
    write_rows(FINAL/'annotations_15216.jsonl', final)
    write_rows(FINAL/'cell_ledger_121728.jsonl', (e for r in final for e in r['annotation_ledger']))
    for name, disposition in [('excluded', 'exclude_from_training'), ('content_pending', 'content_review_pending')]:
        write_rows(FINAL/f'{name}.jsonl', (r for r in final if r['content_disposition']==disposition))
    write_rows(FINAL/'masked_inspection.jsonl', ({'pilot_id':r['pilot_id'],'text_hash':r['text_hash'],
               'labels':r['inspection_codes'], 'content_disposition':r['content_disposition'],
               'gold':False, 'eligible_for_training':False} for r in final))
    write_rows(FINAL/'needs_context_review.jsonl', (r for r in final if r['content_disposition']=='candidate' and 'uncertain' in r['labels'].values()))
    for n, start in enumerate(range(0, len(final), 500), 1):
        data, draft = [], []
        for r in final[start:start+500]:
            item = {k:r[k] for k in ('pilot_id','text_hash','content','product_name','group')}
            data.append({**item, 'labels':{}, 'reviewed':False})
            notes = ('Toàn bộ câu đã qua quy tắc theo ngữ cảnh; chỉ các khía cạnh có log rà trực tiếp được trợ lý đọc tay. '
                     'Nhãn đề xuất, chưa phải gold hoặc dữ liệu train đã chốt. Ô mơ hồ giữ Phân xử/-100.\n')
            notes += 'Trạng thái nội dung: '+r['content_disposition']+'\n'
            if r['content_direct_decision']:
                notes += json.dumps(r['content_direct_decision'], ensure_ascii=False)+'\n'
            notes += '\n'.join(e['aspect']+': '+e['reason'] for e in r['annotation_ledger'] if e['proposed']=='uncertain')
            evidence = '\n'.join(e['aspect']+': '+'; '.join(h['quote'] for h in e['evidence']) for e in r['annotation_ledger'] if e['evidence'])
            for d in r.get('assistant_direct_target_reviews', []):
                evidence += '\nTrợ lý đọc trực tiếp '+d['aspect']+' → '+d['after']+': '+d['note']
            draft.append({**item,'labels':r['labels'],'notes':notes,'evidence':evidence[:19000],
                          'label_origin':'ai_draft','draft_id':'skincare35k-full-v3-20261027',
                          'reviewed':False,'reviewer':'','gold':False,'eligible_for_training':False})
        meta = {'schema_version':1,'dataset_id':f'skincare35000-v3-batch{n:02d}-20261027',
                'taxonomy':'skincare-v1','revision_summary':'Lô mới 15.216 câu · nhãn nháp có bằng chứng · chưa chốt train'}
        for prefix, records in [('data',data),('draft',draft)]:
            (PUBLIC/f'{prefix}_{n:02d}.json').write_text(json.dumps({**meta,'records':records},ensure_ascii=False),encoding='utf-8')
    active = [r for r in final if r['content_disposition']=='candidate']
    report = {'revision':'skincare35000-review-v3', 'processed_rows':len(final), 'processed_cells':len(final)*8,
              'active_candidate_rows':len(active), 'content_disposition':dict(Counter(r['content_disposition'] for r in final)),
              'fully_proposed_rows':sum('uncertain' not in r['labels'].values() for r in active),
              'rows_with_masked_cells':sum('uncertain' in r['labels'].values() for r in active),
              'known_proposed_cells':sum(v!='uncertain' for r in active for v in r['labels'].values()),
              'masked_cells':sum(v=='uncertain' for r in active for v in r['labels'].values()),
              'direct_target_audit_cells':64, 'manual_review_of_all_rows':False,
              'training_started':False,'accepted_new_train_rows':0,'independent_human_gold':False,
              'distribution_active':{a:dict(Counter(r['labels'][a] for r in active)) for a in ASPECTS},
              'source_sha256':digest(SOURCE/'annotated_candidates.jsonl'),
              'direct_decisions_sha256':digest(AUDIT/'direct_decisions_64.json'),
              'original_candidates_sha256':'8b203fb408c3e8e1f39ac4d4c636b9fec76f8c6cd9041a5a2cda218eb9b850d4',
              'limitations':['All rows processed by rules; only logged target cells directly reviewed.',
                             'Development audit informed rule fixes; it is not independent accuracy measurement.',
                             'Unknown is masked, never converted to absence for count targets.']}
    (FINAL/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    (PUBLIC/'manifest.json').write_text(json.dumps({'rows':15216,'batches':31,'files':{
        p.name:digest(p) for p in PUBLIC.glob('*.json')}},indent=2),encoding='utf-8')
    (AUDIT/'report.json').write_bytes((FINAL/'report.json').read_bytes())
    (AUDIT/'README.md').write_text('''# Gán nhãn đề xuất lô 15.216 review mới

Đã xử lý 121.728 ô bằng quy tắc có bằng chứng và rà trực tiếp 64 ô khía cạnh trong mẫu phát triển. Không tuyên bố đã đọc tay toàn bộ 15.216 review. Mọi record vẫn reviewed=false, gold=false, eligible_for_training=false; đây là đề xuất để rà.

13 review ngoài phạm vi đã loại khỏi ứng viên train, 2 review có nội dung không rõ được giữ riêng. Không xóa raw hoặc tuyển thay thế trong lượt này. Các ô không quyết định được giữ uncertain/-100. Không chốt snapshot 35k, không train, không sửa validation/test.

Bản v1/v2 là các lượt quy tắc trước rà; dùng bản cuối skincare35000_annotated_review_v3_20261027. ZIP gồm nhãn đầy đủ, nhật ký từng ô, quyết định nội dung, mã inspection và 31 batch để nhập công cụ rà. Ô không đề cập là đề xuất từ quy tắc, chưa phải xác nhận của người dùng.
''',encoding='utf-8')
    archive = AUDIT/'skincare35000_annotations_v3.zip'
    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
        for name in ('annotations_15216.jsonl','cell_ledger_121728.jsonl','masked_inspection.jsonl',
                     'excluded.jsonl','content_pending.jsonl','report.json'):
            z.write(FINAL/name,'annotation/'+name)
        z.write(AUDIT/'direct_decisions_64.json','audit/direct_decisions_64.json')
        z.write(AUDIT/'README.md','README.md')
        for p in PUBLIC.glob('*.json'):
            z.write(p,'review_batches/'+p.name)
    (AUDIT/'checksums.json').write_text(json.dumps({'archive_sha256':digest(archive),'archive_bytes':archive.stat().st_size,
        'published_source_sha256':digest(FINAL/'annotations_15216.jsonl')},indent=2),encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2))


if __name__=='__main__':main()
