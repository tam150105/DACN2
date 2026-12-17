"""Record targeted semantic corrections found in the fixed train-candidate QA sample."""
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'data/processed/skincare_15000_resolved_r5_20261025'
OUT=ROOT/'data/processed/skincare_15000_resolved_r7_20261025'
OVERRIDES={
 'SKIN-R5-07009':({'skincare_effectiveness':'positive'},'Dùng thấy căng bóng là kết quả sử dụng được kể, không chỉ có lời khen chung.'),
 'SKIN-R5-11310':({'skincare_effectiveness':'positive'},'Nâng tone ổn, không lố, đẹp và tự nhiên là đánh giá tích cực cụ thể.'),
 'SKIN-R5-14482':({'skin_suitability':'neutral'},'Người mua nói chưa biết có hợp da không; không được suy thành hợp da.'),
 'SKIN-R5-03526':({'shipping':'negative'},'Người mua phàn nàn không nhận quà tặng đã hiển thị trong giỏ, không phải chỉ thông báo đã nhận hàng.'),
 'SKIN-R5-06720':({'skincare_effectiveness':'positive','skincare_texture':'positive'},'Xài da mịn và không bị bóng dầu là nhận xét trải nghiệm; header chống nắng không phủ định chúng.'),
 'SKIN-R5-00792':({'skincare_effectiveness':'not_mentioned','shipping':'negative'},'Lợi ích:trang không có nội dung đánh giá tác dụng; phàn nàn cả hai món không có quà tặng như quảng cáo.'),
 'SKIN-R5-07647':({'skincare_effectiveness':'not_mentioned'},'Làm đẹp:từ 25 tuổi chỉ nêu độ tuổi, không phải tác dụng/hiệu quả sử dụng.'),
 'SKIN-R5-02882':({'shipping':'negative'},'Vế sau nhưng không có sản phẩm tặng kèm dù poster có nêu là phàn nàn chính về giao nhận.'),
 'SKIN-R5-06273':({'skincare_effectiveness':'positive'},'Đã sử dụng và thấy lớp finish làm đều màu da là kết quả được khách kể.'),
}

def main():
    if OUT.exists():raise FileExistsError('Preserve revisions')
    rows=[json.loads(l) for l in (SOURCE/'resolved_15000.jsonl').read_text(encoding='utf-8').splitlines()]
    changes=[]
    for r in rows:
        values={};reason=''
        if r.get('replaces_id') or 'skincare_texture' in r.get('r5_decisions',{}):
            text=r['content'].lower()
            text=re.sub(r'\b(?:ko|k|kh|kg|hong)\b','không',text)
            item=r'(?:khô da|bí da|bí tắc|bết dính|bết rít|nhờn rít|nặng mặt|vón cục|bết|nhờn|rít|dính|vón)'
            pattern=r'không (?:bị |gây |có |hề )*'+item+r'(?:\s*(?:,|hay|và|hoặc)\s*'+item+r')*'
            quotes=re.findall(pattern,text)
            remainder=re.sub(pattern,' ',text)
            if quotes and not re.search(r'bí da|bí tắc|bết dính|bết rít|nhờn rít|nặng mặt|vón cục|khó tán|hơi dính|hơi bết',remainder):
                values['skincare_texture']='positive';reason='Phủ định bao trùm các tính chất liệt kê; không gán bí/bết tiêu cực bên trong cụm không bị/gây.'
            if re.search(r'không (?:bị |gây )?khô da',text) and not re.search(r'chưa (?:dùng|xài|sử dụng)',text) and r['labels']['skincare_effectiveness']=='not_mentioned':
                values['skincare_effectiveness']='positive';reason+=' Khách nêu không bị khô da khi dùng.'
        # Specific negation/epistemic ambiguity only in newly resolved cells.
        if (r.get('replaces_id') or 'skin_suitability' in r.get('r5_decisions',{})) and r['labels']['skin_suitability']=='positive':
            text=r['content'].lower()
            if re.search(r'(?:chưa biết|không biết).{0,15}?(?:có )?hợp',text) and not re.search(r'(?:đã dùng|đã xài|dùng rất hợp|dùng hợp|xài hợp)',text):
                values['skin_suitability']='neutral';reason='Chưa biết có hợp là chưa có đánh giá phù hợp đã quan sát.'
        if r['pilot_id'] in OVERRIDES:
            overrides,note=OVERRIDES[r['pilot_id']];values.update(overrides);reason=note
        if values:
            before={a:r['labels'][a] for a in values}
            r['labels'].update(values)
            r['assistant_targeted_review']={'aspects':list(values),'reason':reason}
            r['qa_resolution']={'before':before,'after':values,'reason':reason,'independent_human_gold':False}
            changes.append({'pilot_id':r['pilot_id'],'text_hash':r['text_hash'],**r['qa_resolution']})
    OUT.mkdir(parents=True)
    def lines(name,items):(OUT/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in items),encoding='utf-8')
    lines('resolved_15000.jsonl',rows);lines('qa_changes.jsonl',changes)
    (OUT/'replacement_map.jsonl').write_bytes((SOURCE/'replacement_map.jsonl').read_bytes())
    report=json.loads((SOURCE/'report.json').read_text(encoding='utf-8'))
    report.update({'revision':'r7','qa_processed_rows':len(changes),
        'qa_corrected_rows':sum(any(r['before'][a]!=value for a,value in r['after'].items()) for r in changes),
        'qa_sample_method':'35 replacement reviews sampled seed77 plus visible batch18 and explicit negation audit; not an accuracy estimate.',
        'qa_source_sha256':hashlib.sha256((SOURCE/'resolved_15000.jsonl').read_bytes()).hexdigest(),
        'qa_script_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'distribution':{a:dict(Counter(r['labels'][a] for r in rows)) for a in rows[0]['labels']}})
    (OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('QA corrections:',len(changes),'Rows:',len(rows),'Uncertain:',sum('uncertain' in r['labels'].values() for r in rows))

if __name__=='__main__':main()
