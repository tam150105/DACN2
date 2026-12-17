"""Process every r14 pending cell once, with explicit abstention and provenance.

This is a rule-assisted development pass, NOT a full manual/human annotation.
No new source rows, heldout labels, external API calls or training are used.
"""
import argparse
import copy
import hashlib
import json
import random
import re
import unicodedata
from collections import Counter
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'data/processed/skincare_15000_adjudicated_r14_20261025'
OUT=ROOT/'data/processed/skincare_15000_adjudicated_r15_20261025'
AUDIT=ROOT/'artifacts/skincare_r15_full_pass_20261025'
CLASSES=['not_mentioned','negative','neutral','positive']

def read(path):return [json.loads(l) for l in path.read_text(encoding='utf-8').splitlines()]
def write(path,rows):path.write_text(''.join(json.dumps(x,ensure_ascii=False)+'\n' for x in rows),encoding='utf-8')
def fold(s):
    s=unicodedata.normalize('NFD',s.lower().replace('đ','d'))
    s=''.join(c for c in s if not unicodedata.combining(c))
    s=re.sub(r'\b(?:ko|kh|khong|khum|hok|hk|k)\b','khong',s)
    s=re.sub(r'\b(?:sd|su dung)\b','dung',s)
    return re.sub(r'\s+',' ',s).strip()

HEADERS=r'kha nang tham thau|hieu qua duong am|phu hop voi loai da|kinh nghiem dung|kinh nghiem su dung|huong thom|mui huong|mui thom|danh cho da|cong dung|loi ich|lam dep|ket cau|tham thau|bao bi/mau ma|bao bi|meo|duong am|lam diu da|lam diu|kiem soat dau|nang tong da|nang tong|nang tone|giam tham'
START=r'\b(?:minh|tui|toi|shop|san pham|giao|ship|dong goi|dong hang|goi hang|da mua|mua|nhan|lan dau|chua dung|moi dung|boi|thoa|xai|san sale|hy vong|hi vong|mong|dung thu|dung thay)\b'
FIELD_ASPECT={
 'skincare_texture':{'ket cau','kha nang tham thau','tham thau'},
 'skincare_effectiveness':{'cong dung','loi ich','lam dep','hieu qua duong am','duong am','lam diu','lam diu da','kiem soat dau','giam tham','nang tone','nang tong','nang tong da'},
 'smell':{'mui huong','mui thom','huong thom'}
}
BENEFIT=r'duong am|cap am|giu am|duong trang|duong sang|trang da|sang da|mo tham|giam tham|giam mun|tri mun|ngan mun|kiem dau|kiem soat dau|chong nang|chong lao hoa|phuc hoi|lam diu|lam sach|se khit|lo chan long|cang bong|deu mau|nang t(?:one|ong)|bao ve da|chong nuoc|lau troi|do am'
SCOPES={
 'skincare_texture':r'tham|tan\b|ket cau|chat kem|chat serum|long|dac|gel|dang sua|bet|rit|nhon|von|nang mat|bi da|bi tac|mang trang|mong nhe|rao mat|rao da|finish',
 'skincare_effectiveness':BENEFIT+r'|hieu qua|tac dung|ket qua|cai thien|kho da|da (?:min|mem|sang|trang)|cong dung',
 'skin_suitability':r'(?:phu |thich )?hop (?:da|voi|vs|cho|minh|tui|toi)|(?:da|minh|xai|dung).{0,12}\bhop\b|khong hop|khong phu hop',
 'skin_reaction':r'kich ung|di ung|cham chich|rat da|ng[ua]{2}|nong da|nong mat|nong ran|len mun|noi mun|noi man|cay mat|do rat|bong troc',
 'smell':r'\bmui\b|huong|thom|hoi|hac|nong|fragrance',
 'price':r'gia|tien|re\b|dat\b|hoi\b|sale|uu dai|khuyen mai|giam ma|ma giam|deal',
 'packing':r'dong goi|dong hang|goi hang|boc|chong soc|xop|mop|rach|bep|nguyen ven|vo hop|seal|niem phong|nap|voi bom|thiet ke|bao bi',
 'shipping':r'giao|ship|van chuyen|chuan bi hang|nhan hang|nhan duoc|gui hang|gui sai|giao thieu|hang ve|qua tang|tang kem'
}

# Patterns produce evidence candidates, never a confidence/accuracy score.
PATTERNS={
 'skincare_texture':{
  'positive':[r'(?:de|nhanh) (?:tan|tham|tham thau)',r'(?:tham|tham thau) (?:rat |kha |sieu )?nhanh',r'khong (?:bi |gay |he |co )*(?:bet|nhon|von|rit|nang mat|bi da|bi tac)',r'(?:mong nhe|nhe mat|thoang da|rao mat|rao da)'],
  'negative':[r'(?:kho|lau|cham) (?:tan|tham|tham thau)',r'(?:bi|hoi|qua|rat) (?:bet|nhon|von|rit|nang mat)',r'khong (?:thay |he )?tham'],
  'neutral':[r'(?:dang|ket cau|chat kem|chat serum) (?:hoi )?(?:long|dac|gel|sua|thach)']},
 'skincare_effectiveness':{
  'positive':[rf'(?:{BENEFIT}) (?:rat |kha |sieu |cuc |cuc ki )?(?:tot|on|hieu qua|dinh|ok\w*)',r'(?:hieu qua|tac dung) (?:rat |kha )?(?:tot|ro ret)',r'(?:dung|xai).{0,12}?(?:thay|giup).{0,10}?(?:da sang hon|da min hon|mo tham|giam mun|bot mun|do mun|do tham|bot tham)',r'da (?:min|mem|sang|trang) hon',r'nang t(?:one|ong) (?:rat |kha )?dep'],
  'negative':[r'(?:khong|chang|cha) (?:he |co |thay )*(?:hieu qua|tac dung|cai thien)',rf'(?:{BENEFIT}) (?:khong (?:tot|du|hieu qua)|kem)',r'(?:dung|xai).{0,12}?(?:cang sam|toi mau hon|den hon)',r'nhu nuoc la'],
  'neutral':[r'(?:chua|chx) (?:biet|ro|test|thu).{0,18}?(?:hieu qua|tac dung|cong dung)',r'(?:hieu qua|tac dung).{0,12}?(?:chua biet|chua ro|dung them|moi biet)',rf'(?:{BENEFIT}) (?:binh thuong|trung binh|tam on)',r'nang t(?:one|ong) (?:nhe|vua phai)']},
 'skin_suitability':{
  'positive':[r'(?:phu |thich )?hop (?:voi |vs |cho )?(?:da|minh|tui|toi)',r'(?:dung|xai) (?:rat |kha )?hop'],
  'negative':[r'khong (?:phu |thich )?hop',r'(?:da nhay cam|da mun|da dau|da kho).{0,16}?(?:khong nen|dung dung|nen ne)'],
  'neutral':[r'(?:mong|hi vong|hy vong|xin via).{0,20}?hop',r'(?:chua|khong) biet.{0,18}?hop',r'(?:test|thu) (?:thu )?xem.{0,12}?hop',r'tuy (?:nen da|loai da)']},
 'skin_reaction':{
  'positive':[r'khong (?:bi |gay |he |co |thay )*(?:kich ung|di ung|cham chich|rat|ngua|len mun|noi mun|cay mat)'],
  'negative':[r'(?:bi |gay |hoi |thay |len |da )+(?:kich ung|di ung|cham chich|rat|ngua|noi man|cay mat|len mun|noi mun)',r'(?:boi|thoa|xai|dung).{0,14}?(?:rat|nong da|nong ran|cay mat)'],
  'neutral':[r'(?:chua|khong) biet.{0,20}?(?:kich ung|len mun|noi mun|di ung)',r'(?:mong|hi vong|hy vong|lo|so).{0,15}?(?:kich ung|di ung|len mun|noi mun)']},
 'smell':{
  'positive':[r'(?:mui|huong) (?:rat |kha )?thom',r'(?:mui|huong).{0,12}?(?:de chiu|rat thich)',r'thom (?:nhe|diu|de chiu)',r'khong (?:co )?(?:mui )?(?:hoi|hac|kho chiu)'],
  'negative':[r'(?:mui|huong).{0,18}?(?:nong|hac|kho chiu|hoi)',r'khong thich (?:cai )?mui',r'mui.{0,8}?khong (?:thich|de chiu)'],
  'neutral':[r'khong (?:co )?mui',r'mui (?:nhe|dac trung|con|xa phong|it)',r'(?:chua|khong) (?:biet|ro).{0,8}?mui']},
 'price':{
  'positive':[r'gia (?:ca |thanh )?(?:rat |kha |sieu )?(?:re|mem|tot|on|hoi|phai chang|hop ly|hop li|sinh vien|hoc sinh|hssv)',r'(?:deal|gia) (?:qua |rat )?hoi',r'(?:dang|xung dang) (?:dong )?tien',r're hon',r'khong phi tien'],
  'negative':[r'gia (?:ca |thanh )?(?:qua |hoi |rat )?(?:cao|dat|chat)',r'(?:khong dang|phi|uong|tiec) tien'],
  'neutral':[r'gia (?:trung binh|binh thuong)',r'(?:gia|mua) (?:la |het )?\d+\s*(?:k|nghin|ngan|dong)',r'(?:ngay|dot) sale']},
 'packing':{
  'positive':[r'(?:dong goi|goi hang|dong hang|boc hang) (?:rat |kha |sieu |cuc ki )?(?:can than|ki|ky|chac chan|tot|ok\w*)',r'khong (?:bi )?mop (?:meo)?'],
  'negative':[r'(?:dong goi|goi hang|dong hang|boc hang).{0,12}?(?:so sai|so xai|te|kem|khong (?:tot|on|ki|ky|chac chan|can than))',r'(?:vo hop|hop|goi hang) (?:bi |rat |qua )*(?:mop|rach|nat|bep)',r'khong (?:co |lot |boc )*(?:chong soc|xop)'],
  'neutral':[r'(?:dong goi|goi hang|dong hang) (?:tam|binh thuong|tam on|tam duoc)']},
 'shipping':{
  'positive':[r'(?:giao|ship|van chuyen|gui)(?: hang)? (?:rat |kha |sieu |cuc |cuc ki |cung |hoi |siu )*(?:nhanh|dung hen|dung han|dung du kien|dung mau|dung loai|du hang)',r'(?:giao|nhan) (?:dung|du) (?:hang|mau|so luong)'],
  'negative':[r'(?:giao|ship|van chuyen)(?: hang)? (?:rat |qua |hoi |cuc |sieu |cung )*(?:lau|cham|tre|sai|nham|thieu)',r'cho (?:doi )?(?:qua )?lau'],
  'neutral':[r'(?:da |vua |moi )?nhan (?:duoc )?hang',r'(?:giao|ship)(?: hang)? (?:binh thuong|tam on|tam duoc)']}
}

def fields_and_body(s):
    matches=list(re.finditer(r'\b('+HEADERS+r')\s*:',s))
    if not matches:return [],s
    fields=[];body=[s[:matches[0].start()]]
    for i,m in enumerate(matches):
        segment=s[m.end():matches[i+1].start() if i+1<len(matches) else len(s)]
        marks=[x.start() for x in [re.search(START,segment),re.search(r'[.!?;]',segment)] if x]
        stop=min(marks) if marks else len(segment)
        if len(segment[:stop].split())>12:stop=0
        fields.append((m[1],segment[:stop].strip()));body.append(segment[stop:])
    return fields,' . '.join(body)

def hits_for(s,aspect,original=''):
    found=[]
    for label,patterns in PATTERNS[aspect].items():
        for pattern in patterns:
            for m in re.finditer(r'\b(?:'+pattern+r')\b',s):
                left=s[max(0,m.start()-28):m.start()]
                if re.search(r'\b(?:neu|nghe|quang cao|hy vong|hi vong|mong|co le|chac la)\b[^.!?;]{0,22}$',left):continue
                if label in ['positive','negative'] and re.search(r'\b(?:khong|chua|chang|cha|chx)\s+(?:he |thay |co |bi |gay )*$',left):continue
                if aspect=='skin_reaction' and label=='negative' and re.search(r'\b(?:hay|de|von|dang) (?:bi )?$',left):continue
                # Folding loses rát/rất and kém/kem. Never classify these
                # homographs as symptoms/poor efficacy without original marks.
                if aspect=='skin_reaction' and label=='negative' and re.search(r'\brat\b',m[0]) and 'rát' not in original.lower():continue
                if aspect=='skincare_effectiveness' and label=='negative' and re.search(r'\bkem\b',m[0]) and 'kém' not in original.lower():continue
                # A positive pattern may include explicit absence of bad reaction;
                # overlapping adverse token within it cannot become negative.
                found.append({'label':label,'quote':m[0],'start':m.start(),'end':m.end()})
    negative=[]
    for h in found:
        if h['label']=='negative' and any(p['label']=='positive' and p['start']<=h['start'] and p['end']>=h['end'] for p in found):continue
        negative.append(h)
    return negative

def protected_direct_mask(row,aspect):
    if any(r['aspect']==aspect and r['after']=='uncertain' for r in row.get('r14_direct_reviews',[])):return True
    if row.get('r13_targeted_cell_review',{}).get('aspect')==aspect and row['r13_targeted_cell_review']['after']=='uncertain':return True
    if row.get('assistant_development_review') and row.get('r13_mask_reasons',{}).get(aspect)=='preserve_prior_direct_review_uncertainty':return True
    return False

def decision(row,aspect):
    s=fold(row['content']);fields,body=fields_and_body(s)
    if protected_direct_mask(row,aspect):return 'uncertain','preserved_prior_direct_adjudication_mask',[]
    if len(s)>1200:return 'uncertain','long_context_requires_semantic_review',[]
    multi=bool(re.search(r'loai (?:cu|truoc|khac)|phien ban cu|dong cu|ket hop (?:voi|vs)|dung chung (?:voi|vs)|kem ngay.{0,150}kem dem|(?:serum.{0,100}(?:con kem|kem thi)|kem.{0,70}con serum)|mau (?:hong|vang|do|tim|xanh).{0,80}(?:mau |loai )?(?:hong|vang|do|tim|xanh)',s))
    if multi and aspect in ['skincare_texture','skincare_effectiveness','skin_suitability','skin_reaction','smell']:
        return 'uncertain','multiple_product_or_combination_target_not_established',[]
    if aspect=='skin_reaction' and re.search(r'(?:mong|hi vong|hy vong|khong biet|chua biet).{0,25}?(?:kich ung|len mun|noi mun|di ung)',s):
        if not re.search(r'(?:dung|boi|thoa).{0,18}?(?:bi|gay) (?:kich ung|len mun|noi mun|di ung)',s):
            return 'neutral','explicit_pending_tolerance_not_observed_absence',[{'quote':s,'label':'neutral'}]
    if aspect=='skin_suitability' and re.search(r'(?:mong|hi vong|hy vong|xin via|thu xem|test xem|chua biet|khong biet).{0,22}?hop',s):
        return 'uncertain','fit_hope_vs_observation_requires_context',[]
    hits=hits_for(s,aspect,row['content'])
    if aspect=='skincare_effectiveness':
        # Product purpose in form metadata is descriptive; generic ok does not
        # establish a concrete efficacy claim. Process fields separately.
        hits=hits_for(body,aspect,row['content'])
        for name,value in fields:
            if name not in FIELD_ASPECT[aspect] or not value:continue
            if re.search(BENEFIT,value):
                local=hits_for(value,aspect,row['content'])
                if local:hits+=local
                else:hits.append({'label':'neutral','quote':name+': '+value})
            elif re.fullmatch(r'(?:ok\w*|on|tot|dep|dung|tam|co|khong|bt|binh thuong|\d+)',value):
                return 'uncertain','generic_effect_field_without_specific_benefit',[]
        if re.search(r'(?:chua dung|chua xai|chua thu|khong dung).{0,30}(?:chua biet|khong biet|danh gia sau)',s):
            if any(h['label'] in ['positive','negative'] for h in hits):return 'uncertain','unobserved_vs_evaluated_effect_conflict',hits
    if aspect=='skin_reaction':
        reaction_text=body+' . '+' . '.join(v for k,v in fields if k in ['kinh nghiem dung','kinh nghiem su dung'] or re.search(r'khong (?:bi |gay )|(?:bi|gay) (?:kich ung|di ung|rat|ngua|len mun|noi mun)',v))
        hits=hits_for(reaction_text,aspect,row['content'])
        if 'positive' in {h['label'] for h in hits} and re.search(r'(?:de|bi|gay) (?:len mun|noi mun|kich ung|cham chich)',reaction_text):
            return 'uncertain','tolerance_claim_and_adverse_cue_coexist',hits
    if aspect=='smell':
        for name,value in fields:
            if name in FIELD_ASPECT[aspect] and value:
                if re.fullmatch(r'(?:khong(?: (?:co )?mui)?|ko|k|khong biet|chua biet|khong ro|nhe|nhe nhang|con|co mui)',value):
                    hits.append({'label':'neutral','quote':name+': '+value})
                elif re.fullmatch(r'thom(?: nhe)?|de chiu|diu nhe',value):
                    hits.append({'label':'positive','quote':name+': '+value})
    polarities={h['label'] for h in hits}
    if aspect=='skincare_effectiveness' and 'positive' in polarities and re.search(r'chua thay.{0,30}(?:hieu qua|sang|trang|giam|cai thien)|khong thay.{0,20}(?:phuc hoi|sang|trang)|phuc hoi.{0,12}mo nhat',s):
        return 'uncertain','different_benefits_or_pending_vs_positive_results',hits
    if aspect=='skin_suitability' and re.search(r'\bminh\b.{0,100}\bme\b|\bme\b.{0,100}\bminh\b',s) and hits:
        return 'uncertain','different_users_fit_outcomes_need_adjudication',hits
    if {'positive','negative'}<=polarities:return 'uncertain','conflicting_polarities_or_negation',hits
    if aspect=='skin_suitability' and 'positive' in polarities and re.search(r'\b(?:chua|test|thu xem|se hop|co hop).{0,20}?hop|hop.{0,6}?khong',s):
        return 'uncertain','question_or_pending_fit_not_confirmed',hits
    if aspect=='skin_reaction' and hits and re.search(r'(?:truoc|ban dau|luc dau).{0,50}?(?:kich ung|cham chich|rat|noi mun|len mun)',s):
        return 'uncertain','reaction_timeline_or_preexisting_condition',hits
    if aspect=='smell' and 'negative' in polarities and re.search(r'khong (?:qua |bi )?(?:nong|hac|kho chiu)',s):return 'uncertain','smell_negation_needs_context',hits
    if aspect=='price' and 'positive' in polarities and re.search(r'khong (?:qua )?(?:re|hoi)|khong dang tien',s):return 'uncertain','value_negation_needs_context',hits
    if aspect=='packing' and hits and re.search(r'nhung.{0,35}(?:mop|rach|nat)|(?:mop|rach|nat).{0,35}nhung',s):return 'uncertain','packing_mixed_protection_outcome',hits
    if aspect=='shipping' and re.search(r'qua tang|tang kem|thieu qua|khong co qua',s) and not re.search(r'(?:giao|ship).{0,18}(?:nhanh|cham|lau|tre|dung hen)',s):return 'uncertain','promotional_gift_entitlement_not_established',hits
    if hits:
        for label in ['negative','positive','neutral']:
            if label in polarities:return label,'explicit_aspect_scoped_rule_proposal',hits
    # Absence remains a weak rule proposal, not a claim that a human checked it.
    # Remove generic form headers, not their values, to test scope in all text.
    scope_text=re.sub(r'\b(?:'+HEADERS+r')\s*:',' ',s)
    if aspect in FIELD_ASPECT and re.search(r'\b(?:'+'|'.join(re.escape(k) for k in FIELD_ASPECT[aspect])+r')\s*:',s):
        return 'uncertain','aspect_form_header_value_needs_semantic_review',[]
    if aspect=='price':scope_text=re.sub(r'danh gia|tieng|gia dinh',' ',scope_text)
    if aspect=='packing':scope_text=re.sub(r'mun boc',' ',scope_text)
    if not re.search(SCOPES[aspect],scope_text):
        if aspect=='skincare_effectiveness' and any(k in FIELD_ASPECT[aspect] and v for k,v in fields):return 'uncertain','nonempty_effect_field_meaning_unresolved',[]
        return 'not_mentioned','no_detected_scope_weak_absence_proposal',[]
    return 'uncertain','aspect_cue_without_safe_polarity_or_reference',[]

def content_hold(row):
    s=fold(row['content'])
    if re.search(r'tra sua.{0,80}(?:\d+\s*k|coc)|free upsize|mua ngay hom nay\s*>|quyen bau cu|tong tu lenh|du bao thoi tiet',s):
        return 'strong_copied_advertisement_or_unrelated_body_cue_requires_content_review'
    if s.count('tra sua')>=2 and re.search(r'tran chau|pho mai|kem trung',s):return 'repeated_drink_menu_copy_requires_content_review'
    return None

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--preview',action='store_true');args=parser.parse_args()
    if OUT.exists():raise FileExistsError('Do not overwrite published revisions')
    rows=read(SOURCE/'context_15000.jsonl');queue=read(SOURCE/'cell_review_queue.jsonl')
    assert len(queue)==3651 and sum(v=='uncertain' for r in queue for v in r['labels'].values())==4349
    ids={r['pilot_id'] for r in queue};ledger=[];row_log=[]
    for row in rows:
        if row['pilot_id'] not in ids:continue
        row['labels']=dict(row['labels']);hold=content_hold(row)
        if hold:
            row['excluded_pending_content_review']=True;row['content_qc_r8']={**row.get('content_qc_r8',{}),'r15_content_review':hold}
        for aspect,value in row['labels'].items():
            if value!='uncertain':continue
            label,reason,hits=('uncertain','content_hold_masks_all_heads',[]) if hold else decision(row,aspect)
            event={'pilot_id':row['pilot_id'],'text_hash':row['text_hash'],'aspect':aspect,'before':'uncertain','after':label,
                'reason':reason,'evidence_normalized':hits[:8],'method':'assistant_authored_rules_full_queue_pass_not_manual_gold',
                'decision_status':'abstained_with_mask' if label=='uncertain' else 'rule_label_proposal',
                'independent_human_gold':False}
            ledger.append(event);row.setdefault('r15_cell_decisions',{})[aspect]=event;row['labels'][aspect]=label
        row_log.append({'pilot_id':row['pilot_id'],'text_hash':row['text_hash'],'pass_complete':True,
            'manual_review_complete':False,'content_hold':bool(hold),'remaining_masked_aspects':[a for a,v in row['labels'].items() if v=='uncertain']})
        row['r15_queue_pass_complete']=True
    assert len(row_log)==3651 and len(ledger)==4349
    AUDIT.mkdir(exist_ok=True)
    # Equal-per-aspect/predicted-class inspection; include masked targets.
    rng=random.Random(153651);used=set();sample=[]
    by_id={r['pilot_id']:r for r in rows}
    for aspect in queue[0]['labels']:
        for label in CLASSES+['uncertain']:
            pool=[e for e in ledger if e['aspect']==aspect and e['after']==label and e['pilot_id'] not in used]
            for e in rng.sample(pool,min(3,len(pool))):
                used.add(e['pilot_id']);sample.append({'audit_number':len(sample)+1,**e,'content':by_id[e['pilot_id']]['content']})
    fixed=AUDIT/'development_audit_107.jsonl'
    if fixed.exists():sample=read(fixed)
    write(AUDIT/'proposed_cell_audit.jsonl',sample)
    write(AUDIT/'preaudit_ledger.jsonl',ledger)
    if args.preview:
        print(json.dumps({'rows_processed':len(row_log),'cells_processed':len(ledger),'proposed_changes':sum(e['after']!='uncertain' for e in ledger),'audit_rows':len(sample),'reasons':dict(Counter(e['reason'] for e in ledger))},ensure_ascii=False,indent=2));return
    decisions_path=AUDIT/'direct_audit_decisions.json'
    if not decisions_path.exists():raise FileNotFoundError('Read audit texts and record decisions before publication')
    audit=json.loads(decisions_path.read_text(encoding='utf-8'));assert len(audit['codes'])==len(sample)
    direct=[]
    current_events={(e['pilot_id'],e['aspect']):e for e in ledger}
    for item,code in zip(sample,audit['codes']):
        row=by_id[item['pilot_id']];label=CLASSES[code] if code<4 else 'uncertain'
        event={**item,**current_events[item['pilot_id'],item['aspect']],'initial_proposed':item['after'],'proposed':row['labels'][item['aspect']],'after':label,'note':audit['notes'].get(str(item['audit_number']),'Target aspect reviewed directly against complete text.'),'method':'assistant_direct_target_audit_not_independent_gold'}
        direct.append(event);row['labels'][item['aspect']]=label;row.setdefault('r15_direct_audit',[]).append({k:v for k,v in event.items() if k!='content'})
    # Keep decision ledger final: earlier proposal remains separately auditable.
    corrections={(e['pilot_id'],e['aspect']):e for e in direct}
    for e in ledger:
        if (e['pilot_id'],e['aspect']) in corrections:
            d=corrections[e['pilot_id'],e['aspect']];e['rule_proposed']=e['after'];e['after']=d['after'];e['method']=d['method'];e['audit_note']=d['note']
            e['rule_reason']=e['reason'];e['reason']='assistant_direct_target_review'
            e['decision_status']='abstained_with_mask' if e['after']=='uncertain' else 'assistant_direct_review_proposal'
    for event in row_log:event['remaining_masked_aspects']=[a for a,v in by_id[event['pilot_id']]['labels'].items() if v=='uncertain']
    OUT.mkdir(parents=True)
    for row in rows:
        row['inspection_codes']={a:CLASSES.index(v) if v!='uncertain' and not row['excluded_pending_content_review'] else -100 for a,v in row['labels'].items()}
        row['reviewed']=False;row['gold']=False;row['eligible_for_training']=False;row['status']='r15_full_queue_pass_complete_partial_labels_not_gold'
    active=[r for r in rows if not r['excluded_pending_content_review']]
    remaining=[r for r in active if 'uncertain' in r['labels'].values()]
    write(OUT/'context_15000.jsonl',rows);write(OUT/'non_quarantined_candidates.jsonl',active)
    write(OUT/'content_quarantine.jsonl',[r for r in rows if r['excluded_pending_content_review']])
    write(OUT/'cell_review_queue.jsonl',remaining);write(OUT/'full_pass_cell_ledger.jsonl',ledger)
    write(OUT/'full_pass_row_ledger.jsonl',row_log);write(OUT/'direct_target_audit.jsonl',direct)
    write(OUT/'masked_labels_inspection.jsonl',[{'pilot_id':r['pilot_id'],'text_hash':r['text_hash'],'labels':r['inspection_codes'],'excluded':r['excluded_pending_content_review'],'eligible_for_training':False} for r in rows])
    (OUT/'content_decisions_497.jsonl').write_bytes((SOURCE/'content_decisions_497.jsonl').read_bytes())
    report={'revision':'r15','queue_rows_processed':len(row_log),'queue_cells_processed':len(ledger),'unprocessed_queue_rows':0,
        'newly_labeled_cells':sum(e['after']!='uncertain' for e in ledger),'remaining_masked_rows':len(remaining),
        'remaining_masked_cells':sum(v=='uncertain' for r in active for v in r['labels'].values()),
        'direct_audit_target_cells':len(direct),'direct_audit_pre_correction_disagreements':sum(e['proposed']!=e['after'] for e in direct),
        'audit_proposed_known_cells':sum(e['proposed']!='uncertain' for e in direct),
        'audit_proposed_known_changed_or_masked':sum(e['proposed']!='uncertain' and e['proposed']!=e['after'] for e in direct),
        'audit_masked_cells_resolved':sum(e['proposed']=='uncertain' and e['after']!='uncertain' for e in direct),
        'total_reviews_preserved':len(rows),'non_quarantined_candidates':len(active),'content_hold_rows':len(rows)-len(active),
        'final_decision_reasons':dict(Counter(e['reason'] for e in ledger)),
        'training_started':False,'snapshot_frozen':False,'new_raw_replacements':0,'independent_human_gold':False,
        'quality_gate':'FULL_PASS_COMPLETE_NOT_GOLD_OR_TRAIN_ACCEPTANCE',
        'source_sha256':hashlib.sha256((SOURCE/'context_15000.jsonl').read_bytes()).hexdigest(),
        'script_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'limitations':['All queue cells processed by auditable rules; only logged audit texts directly read.',
            'Absence detection is a weak rule proposal, not human confirmation.',
            'Stratified audit is development inspection, not an independent accuracy estimate.',
            'Abstention is a completed pass decision, not a fifth sentiment class; loss mask remains -100.']}
    (OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
