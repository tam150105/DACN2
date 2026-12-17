"""Resolve explicit cases; quarantine unresolved text and reserve replacement candidates."""
import csv
import hashlib
import heapq
import json
from collections import Counter, defaultdict

from ai.prepare_skincare_evaluation import ROOT, DATA, RAW, STAGE, OUT as V1, PrefixNearIndex, triage, dump, jsonlines
from ai.prepare_skincare_pilot import tokens
from ai.prepare_skincare_v2_stage import ASPECTS, sha

OUT = ROOT/'data/processed/skincare_validation_refined_v2_20261023'
RAW_QC = ROOT/'data/raw/skincare_validation_quarantine_20261023'
RESOLVED = {
 94: ({'skin_suitability':'positive'}, 'Phù hợp với loại da:tốt là lời đánh giá trực tiếp về sự phù hợp; không suy loại da cụ thể.'),
 132: ({'smell':'negative'}, 'Mùi thơm, nhưng nồng: vế đối lập nêu nhược điểm độ nồng; không gán trung lập do có cả từ thơm.'),
 137: ({'skin_suitability':'not_mentioned'}, 'Dành cho da:ok là giá trị mẫu không nêu việc hợp/không hợp; lời khen chung và giá không chứng minh hợp da.'),
 195: (dict(zip(ASPECTS,['not_mentioned','neutral','not_mentioned','not_mentioned','not_mentioned','not_mentioned','positive','not_mentioned'])), 'Tách đúng đối tượng: kem dưỡng chưa sử dụng nên hiệu quả trung lập; đóng gói cẩn thận tích cực. Mọi hiệu quả mềm môi thuộc son, không gán cho kem.'),
 197: ({'smell':'not_mentioned'}, 'Mùi rất thơm thuộc xịt bưởi khác sản phẩm chính; không chuyển mùi đó vào serum.'),
 220: ({'skin_suitability':'not_mentioned'}, 'Dành cho da:ok không nêu sự phù hợp cụ thể. Không suy hợp da từ công dụng cũng được.'),
 250: ({'skincare_effectiveness':'positive'}, 'Có kết quả da mịn và khá ưng ý; chưa sáng trắng, cần thêm là kết quả chưa thể đánh giá, không phải kết luận không hiệu quả.'),
 273: ({'skin_suitability':'not_mentioned'}, 'Dành cho da:ok không có thông tin về hợp/không hợp; giữ các nhận xét giá, giao, đóng gói riêng.'),
 356: ({'smell':'neutral'}, 'Chỉ mô tả mùi khác chai trước, như xà phòng; chưa có lời thích/ghét hoặc mô tả khó chịu rõ.'),
 423: ({'smell':'negative'}, 'Mùi khác hoàn toàn, kiểu xà phòng và quá ái ngại: phản ứng bất mãn với mùi hiện tại, không xác nhận giả/thật.'),
 437: ({'skincare_texture':'not_mentioned','skincare_effectiveness':'not_mentioned'}, 'Bôi thử chán là nhận xét chung, không nêu thấm/tán/bết hoặc tác dụng cụ thể. Không tự gán cho texture/effectiveness.'),
 460: ({'skin_reaction':'not_mentioned'}, 'Nổi mụn sau ngưng là diễn biến sau ngừng dùng; không phải kể phản ứng khi bôi. Giữ hiệu quả giảm mụn lúc sử dụng.'),
 491: ({'smell':'not_mentioned'}, 'Chai serum khá hời/giao nhanh là sản phẩm chính; mùi nồng không thích nói riêng kem dưỡng khác.'),
 527: ({'skincare_effectiveness':'positive'}, 'Nâng tông tự nhiên và rất thích là kết quả thẩm mỹ đã trải nghiệm; chống nắng chưa biết không phủ định kết quả đó. Không xác nhận hiệu lực UV.'),
 533: ({'skincare_effectiveness':'neutral'}, 'Chỉ mô tả lớp nền make mỏng, chưa biết chống nắng/xuống tông; chưa đủ đánh giá hiệu quả tốt hoặc xấu.'),
 562: ({'shipping':'not_mentioned'}, 'Khác màu chất kem so mô tả là vấn đề nhận dạng/thuộc tính sản phẩm; không có bằng chứng giao sai mã hoặc thiếu hàng để gán giao hàng tiêu cực.'),
 596: ({'skin_suitability':'not_mentioned'}, 'Không hợp kit trà xanh thuộc quà tặng khác sản phẩm chính; không gán suitability cho sản phẩm chính.'),
 675: ({'skin_suitability':'not_mentioned'}, 'Dành cho da:ok không nêu sự phù hợp. Lời khen chung không thay thế bằng chứng hợp da.'),
 736: ({'skincare_effectiveness':'neutral'}, 'Người viết nói rõ chưa dùng, dùng sẽ đánh giá lại; header ok không được xem là kết quả đã trải nghiệm.'),
 743: ({'skincare_texture':'not_mentioned'}, 'Chất kem chưa xuất sắc là nhận xét chất lượng chung không chỉ rõ tán/thấm/bết; vấn đề bóp tuýp thuộc dụng cụ, không ép vào texture.'),
}


def prepare():
    if OUT.exists() or RAW_QC.exists():
        raise FileExistsError('Preserve versioned refinement outputs.')
    original = json.loads((V1/'ai_draft_validation_750.json').read_text(encoding='utf-8'))
    uncertain = {int(r['pilot_id'].split('-')[-1]): r for r in original['records'] if 'uncertain' in r['labels'].values()}
    assert len(uncertain)==101 and set(RESOLVED).issubset(uncertain)
    removed = {n:r for n,r in uncertain.items() if n not in RESOLVED}
    OUT.mkdir(parents=True)
    RAW_QC.mkdir(parents=True)
    decisions = []
    for n,r in uncertain.items():
        if n in RESOLVED:
            overrides, reason = RESOLVED[n]
            labels = {**r['labels'], **overrides}
            assert 'uncertain' not in labels.values()
            decisions.append({'id':r['pilot_id'],'decision':'resolve_keep','overrides':overrides,'reason':reason})
        else:
            reason = ('Nội dung ngoài phạm vi, nhiễu hoặc lẫn đối tượng; không đủ tin cậy cho nhãn đánh giá.'
                      if '[QC nội dung]' in r['notes'] else
                      'Cảm xúc nhiều chiều, tham chiếu sản phẩm/thời điểm không rõ hoặc cần hình ảnh; taxonomy bốn lớp chưa biểu diễn chắc chắn.')
            decisions.append({'id':r['pilot_id'],'decision':'quarantine_replace','reason':reason,'original_note':r['notes']})
    dump(OUT/'adjudication_decisions.json', {'method':'Assistant semantic re-review of 101 uncertain rows; user delegated decisions. Not independent human adjudication.', 'decisions':decisions})
    with (RAW_QC/'original_validation_rows.jsonl').open('w',encoding='utf-8') as stream:
        for n,r in removed.items():
            stream.write(json.dumps({**r,'quarantine_reason':next(d['reason'] for d in decisions if d['id']==r['pilot_id']),
                    'quarantine_origin':'assistant_user_authorized_review','eligible_for_training':False,
                    'purpose':'retained_challenge_or_content_qc_not_deleted'},ensure_ascii=False)+'\n')
    provenance=list(jsonlines(V1/'selection_provenance.jsonl'))
    byid={r['pilot_id']:r for r in provenance}
    target_items={byid[r['pilot_id']]['item_id'] for r in removed.values()}
    item_group={r['item_id']:r['group'] for r in provenance}
    development=json.loads((ROOT/'data/processed/skincare_pilot_v1/pilot_300.json').read_text(encoding='utf-8'))+list(jsonlines(STAGE/'batch2_selection_provenance.jsonl'))
    protected=provenance+development
    protected_index=PrefixNearIndex(protected)
    csv.field_size_limit(10_000_000)
    def hashes(path):
        with path.open(encoding='utf-8-sig',newline='') as stream:
            return {hashlib.sha256(' '.join(__import__('unicodedata').normalize('NFC',r['content']).casefold().split()).encode()).hexdigest() for r in csv.DictReader(stream)}
    validation=hashes(DATA/'absa/val_3class_balanced.csv')
    test=hashes(DATA/'tests/absa/test_3class_balanced.csv')
    from ai.audit_skincare import fingerprint
    buckets=defaultdict(list)
    seen=set()
    with RAW.open(encoding='utf-8-sig',newline='') as stream:
        for line,r in enumerate(csv.DictReader(stream),2):
            item=r['item_id']
            if item not in target_items:
                continue
            text=r['comment'] or ''
            key=fingerprint(text).hex()
            if key in seen or key not in validation or key in test or triage(text):
                continue
            seen.add(key)
            rank=int(hashlib.sha256(('validation-refine-v2-'+key).encode()).hexdigest(),16)
            record={'item_id':item,'review_id':r['review_id'],'raw_row':line,'product_name':r['product_name'],
                    'group':item_group[item],'content':text,'text_hash':key,'public_original_split':'validation'}
            entry=(-rank,key,record)
            if len(buckets[item])<18:
                heapq.heappush(buckets[item],entry)
            elif rank < -buckets[item][0][0]:
                heapq.heapreplace(buckets[item],entry)
    candidates=[r for bucket in buckets.values() for _,_,r in bucket]
    candidate_index=PrefixNearIndex(candidates)
    rejected=set()
    for r in protected:
        rejected.update(candidate_index.find(tokens(r['content'])))
    paths=[ROOT/f'data/processed/{folder}/{split}.jsonl' for folder in ['combined','public_v2_grouped'] for split in ['train','validation','test']]
    for path in paths:
        for r in jsonlines(path):
            rejected.update(candidate_index.find(tokens(r['text'])))
    candidates=[r for i,r in enumerate(candidates) if i not in rejected]
    candidates.sort(key=lambda r:hashlib.sha256(('validation-refine-v2-'+r['text_hash']).encode()).hexdigest())
    for i,r in enumerate(candidates,1):
        r['candidate_id']=f'VAL-R2-C{i:04d}'
    (OUT/'replacement_candidate_pool.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in candidates),encoding='utf-8')
    propose_replacements()


def propose_replacements():
    """Resume proposal selection from durable candidates without repeating source reads."""
    original=json.loads((V1/'ai_draft_validation_750.json').read_text(encoding='utf-8'))
    removed={int(r['pilot_id'].split('-')[-1]):r for r in original['records']
             if 'uncertain' in r['labels'].values() and int(r['pilot_id'].split('-')[-1]) not in RESOLVED}
    provenance=list(jsonlines(V1/'selection_provenance.jsonl'))
    byid={r['pilot_id']:r for r in provenance}
    candidates=list(jsonlines(OUT/'replacement_candidate_pool.jsonl'))
    development=json.loads((ROOT/'data/processed/skincare_pilot_v1/pilot_300.json').read_text(encoding='utf-8'))+list(jsonlines(STAGE/'batch2_selection_provenance.jsonl'))
    protected_index=PrefixNearIndex(provenance+development)
    proposed=[]
    used=set()
    chosen_words=[]
    for n,r in removed.items():
        old=byid[r['pilot_id']]
        ordered=sorted((c for c in candidates if c['group']==old['group']),
                       key=lambda c:(c['item_id']!=old['item_id'],c['candidate_id']))
        for candidate in ordered:
            if candidate['candidate_id'] in used:
                continue
            words=tokens(candidate['content'])
            if protected_index.find(words) or any(10*len(words & previous)>=9*len(words | previous) for previous in chosen_words):
                continue
            proposed.append({**candidate,'replaces_id':r['pilot_id'],'same_product':candidate['item_id']==old['item_id']})
            used.add(candidate['candidate_id']);chosen_words.append(words)
            break
        else:
            raise ValueError(f'No protected replacement in group {old["group"]}')
    (OUT/'replacement_proposals.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in proposed),encoding='utf-8')
    dump(OUT/'preparation.json', {'resolved':len(RESOLVED),'quarantined':len(removed),'candidate_pool':len(candidates),
          'proposed':len(proposed),'raw_sha256':sha(RAW),'test_annotation_sha256':sha(V1/'test_annotation_750.json'),
          'original_draft_sha256':sha(V1/'ai_draft_validation_750.json'),
          'limits':['Hard/mixed examples excluded under explicit user instruction: final validation targets unambiguous taxonomy-compatible texts, not unrestricted real traffic.',
                    'Quarantine is a preserved challenge set, never relabeled as all-not-mentioned or added to training.']})
    print(json.dumps({'resolved':len(RESOLVED),'quarantined':len(removed),'candidates':len(candidates),'proposed':len(proposed)}),flush=True)


if __name__=='__main__':
    prepare()
