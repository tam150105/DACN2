"""Local preannotation from accepted development labels; never inspect heldout labels.

The auxiliary TF-IDF model is a suggestion tool, not the BamiBERT experiment.
OOF precision thresholds are development diagnostics, not a claim of gold accuracy.
"""
import hashlib
import json
import re
from collections import Counter
from pathlib import Path
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import FeatureUnion
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold
from sklearn.metrics import f1_score
from ai.audit_skincare import ROOT
from ai.prepare_skincare_pilot import ASPECTS, ascii_text
from ai.prepare_skincare_v2_stage import sha
from ai.prepare_skincare_evaluation import jsonlines, dump

SOURCE=ROOT/'data/processed/skincare_batch2_checked_20261023/combined_development_780.jsonl'
DATA=ROOT/'data/processed/skincare_train5000_preparation_20261024'
OUT=ROOT/'outputs/skincare_train5000_draft_20261024'
CLASSES=['not_mentioned','negative','neutral','positive']
MENTIONS={
 'skincare_texture':r'\b(tham|than nhanh|ket cau|tham thau|be?t dinh|nhon rit|bet rit|bi da|bi tac|von|chat kem|dac|long|mong nhe|de tan|kho tan|dinh da|nang mat|muot|nhieu dau)\b',
 'skincare_effectiveness':r'\b(hieu qua|cong dung|tac dung|duong am|cap am|kiem dau|sang da|trang da|nang to[nm]g?|nang tone|bong troc|giam mun|giam tham|mo tham|mo nam|phuc hoi|cai thien|mem da|min da|dep da|chong nang|bao ve da|chua dung|chua su dung|chua thu)\b',
 'skin_suitability':r'\b(hop|phu hop|thich hop)\b',
 'skin_reaction':r'\b(kich ung|cham chich|ngua|noi man|noi mun|len mun|bi mun|rat|di ung|cay mat|do mat|do da|nong da|no?ng mat)\b',
 'smell':r'\b(mui|huong|thom|nong|hoi|hac)\b',
 'price':r'\b(gia|re|dat|sale|hoi|tien|uu dai|khuyen mai|khuyen mai|deal)\b',
 'packing':r'\b(goi|boc|chong soc|dong hang|bop|mop|be|vo|bep|rach|nut|tran|ro ri|vo hop|thung|seal|tem|nguyen ven|nguyen seal|nguyen dai)\b',
 'shipping':r'\b(giao|ship|van chuyen|nhan hang|thieu hang|sai hang|thieu san pham|sai san pham|cho hang)\b',
}
CHECKPOINT=ROOT/'bamibert_source_sqrt_capped/classifier.pt'


def vectorizer():
    return FeatureUnion([
        ('char',TfidfVectorizer(analyzer='char_wb',ngram_range=(3,5),min_df=2,
                              max_features=24000,sublinear_tf=True)),
        ('word',TfidfVectorizer(ngram_range=(1,2),min_df=2,max_features=16000,
                              sublinear_tf=True))])


def fit_predict(x,y,query):
    known=y>=0;classes=np.unique(y[known]);result=np.zeros((query.shape[0],4))
    if len(classes)==1:
        result[:,classes[0]]=1;return result
    model=LogisticRegression(C=2,class_weight='balanced',solver='lbfgs',max_iter=500)
    model.fit(x[known],y[known])
    result[:,model.classes_]=model.predict_proba(query)
    return result


def thresholds_from_oof(y,prob):
    result={};pred=prob.argmax(1)
    for code in range(4):
        result[code]=1.01
        for threshold in np.arange(.55 if code else .85,.981,.025):
            subset=(y>=0)&(pred==code)&(prob[:,code]>=threshold)
            if subset.sum()>=5 and (y[subset]==code).mean()>=.8:
                result[code]=round(float(threshold),3);break
    return result


def content_flags(text):
    flat=ascii_text(text)
    flags=[]
    patterns={
        'contact_or_resale':r'https?://|\b(zalo|telegram|hotline|inbox|minh pass|can pass|nhuong lai|lien he)\b',
        'possibly_unrelated':r'\b(milo|gia su|hsk|bitcoin|chung khoan|minecraft|free fire|pubg|nipt|bong da|ao tay bong|chat vai|quan ao|quan lot|dong ho|kho bo|bim bim|phim truyen|thu cung|meo an|cho an|tinh yeu|tuoi tre)\b',
        'scope_or_referent':r'\b(body|duong the|duong moi|son moi|sua rua mat|mat na|tay trang|dau goi|duong toc)\b',
        'promotional_hint':r'\b(chuyen si|ban si|gia si|dat hang|cam ket chinh hang|bao hanh|dai ly|khach si|khach le)\b',
    }
    for key,pattern in patterns.items():
        if re.search(pattern,flat):flags.append(key)
    if len(re.findall(r'\w+',flat))<4 or '\ufffd' in text:flags.append('invalid_or_insufficient_text')
    if re.search(r'(\w)\1{8,}',flat):flags.append('repeated_characters')
    return flags


def suggest(text,prob,thresholds):
    flat=ascii_text(text);flags=content_flags(text);labels={};details={};evidence=[]
    for i,aspect in enumerate(ASPECTS):
        p=prob[i];code=int(p.argmax());confidence=float(p[code]);mention=re.search(MENTIONS[aspect],flat)
        label=CLASSES[code] if confidence>=thresholds[aspect][code] else 'uncertain'
        reasons=[]
        if label=='uncertain':reasons.append('below_development_precision_threshold')
        # Mentioned-but-absent and unsupported sentiment must be reviewed in context.
        if code==0 and mention:
            label='uncertain';reasons.append('aspect_cue_but_model_predicts_absent')
        if code!=0 and not mention:
            label='uncertain';reasons.append('predicted_sentiment_without_scope_cue')
        if flags:
            label='uncertain';reasons.append('content_scope_qc')
        labels[aspect]=label
        details[aspect]={'suggested_class':CLASSES[code],'score':round(confidence,4),
            'threshold':thresholds[aspect][code],'reasons':reasons}
    return labels,details,flags


def main():
    if OUT.exists():raise FileExistsError('Preserve the existing draft; use another version.')
    source=list(jsonlines(SOURCE));assert len(source)==780
    texts=[r['text'] for r in source]
    y=np.array([[CLASSES.index(r['semantic_labels'][a]) if r['semantic_labels'][a] in CLASSES else -1
                 for a in ASPECTS] for r in source])
    groups=[r['item_id'] for r in source]
    before={'source_sha256':sha(SOURCE),'baseline_classifier_sha256':sha(CHECKPOINT),
        'validation_sha256':sha(ROOT/'data/processed/skincare_validation_refined_v2_20261023/ai_draft_validation_750_v2.json'),
        'test_seal_sha256':sha(ROOT/'data/processed/skincare_test_review_20261023/test_seal.json')}
    oof=np.zeros((780,8,4))
    for fold,(train,valid) in enumerate(GroupKFold(n_splits=3).split(texts,groups=groups),1):
        tfidf=vectorizer();x=tfidf.fit_transform([texts[i] for i in train]);q=tfidf.transform([texts[i] for i in valid])
        for a in range(8):oof[valid,a]=fit_predict(x,y[train,a],q)
        print(f'Completed product-group OOF fold {fold}/3',flush=True)
    thresholds={a:thresholds_from_oof(y[:,i],oof[:,i]) for i,a in enumerate(ASPECTS)}
    diagnostics={a:{'support':dict(Counter(CLASSES[int(v)] if v>=0 else 'unknown' for v in y[:,i])),
        'oof_macro_f1':float(f1_score(y[y[:,i]>=0,i],oof[y[:,i]>=0,i].argmax(1),labels=[0,1,2,3],average='macro',zero_division=0)),
        'class_thresholds':thresholds[a]} for i,a in enumerate(ASPECTS)}
    candidates=json.loads((DATA/'annotation_4220.json').read_text(encoding='utf-8'))['records']
    tfidf=vectorizer();x=tfidf.fit_transform(texts);q=tfidf.transform([r['content'] for r in candidates])
    predictions=np.stack([fit_predict(x,y[:,i],q) for i in range(8)],axis=1)
    OUT.mkdir(parents=True)
    all_rows=[]
    for r,prob in zip(candidates,predictions):
        labels,details,flags=suggest(r['content'],prob,thresholds)
        all_rows.append({**r,'labels':labels,'suggestion_details':details,'content_qc_flags':flags})
    (OUT/'predictions_for_semantic_review.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in all_rows),encoding='utf-8')
    dump(OUT/'diagnostics.json',{'method':'Local TF-IDF word/character + balanced logistic regression, 3-fold item-group out-of-fold diagnostics. Source: 780 user-accepted development rows, not independent gold. No public validation/test read for fitting or threshold selection.',
        'diagnostics':diagnostics,'threshold_policy':'OOF observed precision >=.80 with >=5 predictions; absent floor .85, sentiment floor .55. Uncalibrated scores, exploratory development diagnostics only.',
        **before})
    dump(OUT/'preparation_report.json',{'records':4220,'cells':33760,
        'uncertain_rows':sum('uncertain' in r['labels'].values() for r in all_rows),
        'uncertain_cells':sum(v=='uncertain' for r in all_rows for v in r['labels'].values()),
        'qc_rows':sum(bool(r['content_qc_flags']) for r in all_rows),
        'gold':False,'human_confirmed':0,'bamibert_training_started':False})
    assert sha(SOURCE)==before['source_sha256'] and sha(CHECKPOINT)==before['baseline_classifier_sha256']
    print((OUT/'preparation_report.json').read_text(encoding='utf-8'),flush=True)

if __name__=='__main__':main()
