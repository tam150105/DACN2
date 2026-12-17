"""Find population candidates for the QC failures observed in the audit.

Only flags for review, never deletes, accepts, or relabels records.
"""
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'artifacts/skincare_r7_semantic_audit_20261025'
PATTERNS={
 'copied_cookie_policy':r'(?:chúng tôi sử dụng cookie|chính sách bảo mật|tùy chọn cookie)',
 'copied_history_politics':r'(?:võ nguyên giáp|tổng tư lệnh|đông dương|dân chủ đối với hồ chí minh|công nghiệp hóa|cách mạng tháng tám)',
 'copied_weather_news':r'(?:cơ quan khí tượng|rãnh áp thấp|nhiệt độ cao nhất|miền bắc chuyển mưa)',
 'poem_or_lyrics':r'(?:tặng mọi người bài thơ|chúc con trọn vẹn|vũ trụ em chỉ thấy anh|trả lại tâm trí|mùa xuân trong mắt)',
 'school_essay_or_definitions':r'(?:đồ vật này rất quen thuộc|hạnh phúc là một trạng thái|một trạng thái cảm xúc|thành ngữ tiếng|xiàng zuò|xīn jí rú)',
 'copied_clothing_review':r'(?:phong phú tủ đồ|pong phú tủ đồ|mua dc áo|mua được áo|thay đổi.*tủ đồ)',
 'unrelated_fly_trap':r'(?:bẫy ruồi|đập ruồi|những chú ruồi)',
}

def main():
    rows=[json.loads(l) for l in (ROOT/'data/processed/skincare_15000_resolved_r7_20261025/resolved_15000.jsonl').read_text(encoding='utf-8').splitlines()]
    flagged=[]
    for r in rows:
        text=unicodedata.normalize('NFC',r['content'].lower())
        hits={name:re.search(pattern,text) for name,pattern in PATTERNS.items()}
        hits={name:m[0] for name,m in hits.items() if m}
        if hits:flagged.append({**r,'population_qc_triggers':hits,'disposition':'review_content_not_automatically_deleted','eligible_for_training':False})
    (OUT/'population_content_risk_queue.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in flagged),encoding='utf-8')
    report={'scanned_rows':len(rows),'flagged_rows_not_all_manually_confirmed':len(flagged),
        'trigger_counts':dict(Counter(k for r in flagged for k in r['population_qc_triggers'])),
        'limitations':'Narrow observed-topic filters; this is not a complete spam detector or a count of all bad reviews. All labels and original texts untouched.'}
    (OUT/'population_content_scan.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
