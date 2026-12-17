"""Versioned train-draft refinement with accent-aware scope checks; no heldout fitting."""
import json
import re
import unicodedata
from collections import Counter
from ai.audit_skincare import ROOT
from ai.prepare_skincare_evaluation import dump, jsonlines
from ai.prepare_skincare_pilot import ASPECTS

V1=ROOT/'outputs/skincare_train5000_draft_20261024'
OUT=ROOT/'data/processed/skincare_train5000_refined_v2_20261024'
RAW_QC=ROOT/'data/raw/skincare_train5000_quarantine_v2_20261024'
CUES={
 'skincare_texture':r'\b(thấm|tham|thẩm thấu|tham thau|kết cấu|ket cau|chất kem|chat kem|dạng|dang|bết|bet|nhờn|nhon|bí|bi da|bi tac|bí tắc|tán|tan|vón|von|đặc|dac|lỏng|long|ráo|rao|bóng|dính|dinh|mỏng|mong|nặng mặt|nang mat|mướt)\b',
 'skincare_effectiveness':r'\b(hiệu quả|hieu qua|công dụng|cong dung|tác dụng|tac dung|lợi ích|loi ich|dưỡng|duong|ẩm|am|kiềm|kiem|sáng|sang|trắng|trang|tông|tong|tone|thâm|tham|nám|nam|cải thiện|cai thien|phục hồi|phuc hoi|giảm|giam|đỡ|do kho|mịn|min|chưa dùng|chua dung|chưa xài|chua xai|chưa sử dụng|chua su dung|chưa thử|chua thu|xỉn|chống nắng|chong nang)\b',
 'skin_suitability':r'\b(hợp|hop|phù hợp|phu hop|thích hợp|thich hop)\b',
 'skin_reaction':r'\b(rát|ngứa|kích ứng|kich ung|dị ứng|di ung|châm chích|cham chich|nổi mụn|noi mun|lên mụn|len mun|bị mụn|bi mun|nóng da|nong da|nóng mặt|nong mat|cay mắt|cay mat|đỏ da|do da|nổi mẩn|noi man)\b',
 'smell':r'\b(mùi|mui|hương|huong|thơm|thom|hắc|hôi|nồng|nong mui|hơi hắc)\b',
 'price':r'\b(giá|gia|đắt|rẻ|re|tiền|tien|sale|deal|khuyến mại|khuyen mai|khuyến mãi|uu dai|ưu đãi|hời|hoi tien|đồng|dong tien)\b',
 'packing':r'\b(đóng gói|dong goi|gói hàng|goi hang|đóng hàng|dong hang|bọc|boc|chống sốc|chong soc|móp|mop|bẹp|bep|rách|rach|nguyên vẹn|nguyen ven|băng dính|bang dinh|vỡ|vo nat|xốp|xop|đóng hộp|dong hop)\b',
 'shipping':r'\b(giao|ship|vận chuyển|van chuyen|nhận hàng|nhan hang|thiếu|thieu|sai hàng|sai hang|nhầm|chuan bi hang|chuẩn bị hàng|đợi|doi hang|chờ|cho hang)\b',
}

def text_for_scope(text):
    text=unicodedata.normalize('NFC',text.casefold())
    # Exclude these literal phrases from scope detection, not from review text.
    return re.sub(r'\b(bí đao|bi dao|giá như|gia nhu)\b',' ',text)


def refine(row):
    labels=dict(row['labels']);changes={}
    if row['content_qc_flags']:
        return labels,changes
    text=text_for_scope(row['content'])
    for a,value in labels.items():
        if value!='uncertain':continue
        if row['draft_method']=='assistant_direct_semantic_read':continue
        if not re.search(CUES[a],text):
            labels[a]='not_mentioned';changes[a]='Accent-aware scope check found no aspect cue; weak draft correction, not independent gold.'
    # Literal pending-use/hope statements don't prove suitability or skin reaction.
    if labels['skin_suitability']=='uncertain' and row['draft_method']!='assistant_direct_semantic_read':
        if re.search(r'\b(mong|hy vọng|hi vọng|hy vong|hi vong|chưa biết|chua biet)\b.{0,35}\b(hợp|hop)\b',text) and not re.search(r'\b(không hợp|khong hop|rất hợp|rat hop|đã dùng|da dung)\b',text):
            labels['skin_suitability']='neutral';changes['skin_suitability']='Explicit uncertainty/hope about suitability, not a demonstrated fit.'
    return labels,changes


def repair_folded_false_positives(row):
    """Correct known accent/header errors in unconfirmed rule drafts only."""
    labels=dict(row['labels']);changes={}
    if row.get('draft_method','').startswith('assistant_direct_semantic_read'):return labels,changes
    text=text_for_scope(row['content'])
    for a in ['skin_suitability','skin_reaction']:
        if labels[a]!='not_mentioned' and not re.search(CUES[a],text):
            labels[a]='not_mentioned';changes[a]='Removed a folded homograph false positive (hộp/hợp or rất/rát); still a weak draft.'
    if re.search(r'hương thơm\s*:',text):
        body=re.sub(r'hương thơm\s*:','mùi:',text)
        # Only literal descriptive values; a genuine positive smell phrase elsewhere
        # takes precedence. The field name itself is never scent evidence.
        if labels['smell']=='positive' and not re.search(r'\b(thơm|thom|dễ chịu|de chiu|thích mùi|thich mui|thom nhe)\b',body):
            if re.search(r'\b(hắc|hôi|khó chịu|kho chiu|hoi mui)\b',body):
                labels['smell']='negative'
            elif re.search(r'mùi\s*:\s*(không mùi|khong mui|ko mùi|ko mui|không|khong|nhẹ|nhe|bình thường|binh thuong|ko bt|chưa|chua)',body):
                labels['smell']='neutral'
            else:labels['smell']='not_mentioned'
            changes['smell']='Removed positive smell inferred only from field name Hương thơm.'
    return labels,changes


def main():
    if OUT.exists():raise FileExistsError('Preserve revision.')
    rows=list(jsonlines(V1/'context_review.jsonl'))
    records=[];edits=Counter();resolved=[];pending=[]
    for row in rows:
        labels,changes=refine(row)
        revised={**row,'labels':labels,'v2_changes':changes}
        records.append(revised)
        edits.update(changes.keys())
        if 'uncertain' in row['labels'].values() and 'uncertain' not in labels.values():resolved.append(row['pilot_id'])
        if 'uncertain' in labels.values():pending.append(row['pilot_id'])
    OUT.mkdir(parents=True)
    (OUT/'refinement_stage.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in records),encoding='utf-8')
    dump(OUT/'refinement_stage_report.json',{'original_uncertain':2980,'automatically_resolved_rows':len(resolved),
        'changed_cells':dict(edits),'remaining_uncertain_rows':len(pending),'pending_ids':pending,
        'method':'Accent-aware scope corrections + explicit pending suitability clauses, still unconfirmed weak drafts. No test labels/predictions read.'})
    print(json.dumps({'resolved':len(resolved),'remaining':len(pending),'changed_cells':dict(edits)}),flush=True)

if __name__=='__main__':main()
