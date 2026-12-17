"""Analyze observed validation reports only; no inference, test scoring or relabeling."""
import json
import math
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'artifacts/focused_repair_validation_review_20261026'
BASE=ROOT/'artifacts/skincare_partial_validation_review_20261025'
TARGETS=[('lipstick','shipping'),('skincare','skin_reaction'),('vicloabsa','service_combined')]
NAMES=['không đề cập','tiêu cực','trung lập','tích cực']


def detail(d):
    assert d['confusion_matrix_labels']==[0,1,2,3]
    m=d['confusion_matrix']
    supports=[sum(row) for row in m]
    assert supports==[d['class_support'][str(i)] for i in range(4)]
    assert sum(supports)==d['support']
    classes=[]
    for i in range(4):
        predicted=sum(row[i] for row in m)
        tp=m[i][i]
        precision=tp/predicted if predicted else 0
        recall=tp/supports[i] if supports[i] else 0
        f1=2*tp/(predicted+supports[i]) if predicted+supports[i] else 0
        classes.append({'label':i,'name':NAMES[i],'support':supports[i],'predicted':predicted,
            'correct':tp,'precision':precision,'recall':recall,'f1':f1})
    assert math.isclose(sum(c['f1'] for c in classes)/4,d['f1_macro'],abs_tol=1e-12)
    return {'macro_f1':d['f1_macro'],'accuracy':d['accuracy'],'correct':sum(m[i][i] for i in range(4)),
        'support':d['support'],'classes':classes,'confusion_matrix':m}


def main():
    files={'coverage_run2':BASE/'coverage_run2_validation_metrics.json',
        'r15_epoch1':BASE/'r15_validation_metrics.json','focused_repair':OUT/'validation_metrics.json'}
    runs={k:json.loads(p.read_text(encoding='utf-8')) for k,p in files.items()}
    comparison=json.loads((OUT/'comparison.json').read_text(encoding='utf-8'))
    results={}
    for source,aspect in TARGETS:
        key=source+':'+aspect
        results[key]={k:detail(m['by_source'][source][aspect]) for k,m in runs.items()}
        assert len({tuple(c['support'] for c in d['classes']) for d in results[key].values()})==1
        if key in comparison['references']['r15_epoch1']['focus_heads']:
            saved=comparison['references']['r15_epoch1']['focus_heads'][key]
            assert saved['after']['confusion_matrix']==results[key]['focused_repair']['confusion_matrix']
    for ref in ('coverage_run2','r15_epoch1'):
        for source,d in comparison['references'][ref]['sources'].items():
            for field,run in [('before',ref),('after','focused_repair')]:
                vals=[v['f1_macro'] for v in runs[run]['by_source'][source].values() if v.get('support',0)>0]
                assert math.isclose(sum(vals)/len(vals),d[field],abs_tol=1e-12)
    viclo={a:{name:metrics['by_source']['vicloabsa'][a]['f1_macro'] for name,metrics in runs.items()}
        for a,d in runs['focused_repair']['by_source']['vicloabsa'].items() if d.get('support',0)>0}
    report={'focus_heads':results,'viclo_all_supported_heads':viclo,
        'decision':'Keep R15 as main skincare candidate; retain repair as an exploratory ablation. Do not replace web model or evaluate test yet.',
        'test_evaluated':False,'web_model_changed':False,'statistical_significance_tested':False,
        'limitations':['Single seed and historical validation labels; neutral support only5 (reaction),6 (service).',
            'Only aggregate matrices available for repair: exact changed examples require paired per-review predictions.',
            '192 targeted assistant-reviewed train rows, not a complete audit or independent human gold.']}
    (OUT/'analysis.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    lines=['# Kết quả lượt sửa lỗi192 — 26/10/2026','',
        'Đã đọc comparison.json và toàn bộ validation_metrics.json trên Drive. Đối chiếu với hai file metric đã lưu của run2 và R15. Kiểm tra lại class support, confusion matrix và tính lại F1 từng lớp; kết quả khớp tới sai số1e-12. Không chấm test, không thay web.', '',
        '## Kết luận', '',
        '**Giữ R15 làm ứng viên chính cho skincare.** Lượt sửa lỗi có tăng nhẹ hai đầu mục tiêu so với R15, nhưng chưa cải thiện recall các lớp phản ứng hiếm và làm trung bình ViCloABSA giảm. Không có đủ lợi ích để thay R15 hoặc mở rộng50k ngay chỉ dựa vào lượt này.', '',
        '| Khía cạnh | Run2 | R15 | Sửa lỗi192 | Δ so R15 |','|---|---:|---:|---:|---:|']
    for key,rs in results.items():
        lines.append(f"| {key} | {rs['coverage_run2']['macro_f1']:.4f} | {rs['r15_epoch1']['macro_f1']:.4f} | {rs['focused_repair']['macro_f1']:.4f} | {rs['focused_repair']['macro_f1']-rs['r15_epoch1']['macro_f1']:+.4f} |")
    lines += ['', '### Giao hàng của son', '',
        'So R15: tổng đúng1522→1525/1593 (+3); neutral đúng13→14/36; precision neutral0.3250→0.3684, F10.3421→0.3784. Có phục hồi nhỏ, nhưng vẫn thấp hơn run2 neutral18/36 và macro0.8478. Chưa gọi đã khắc phục lỗi shipping. Nhãn nguồn giao đủ/đúng, đã nhận hàng có bất nhất đã ghi trong audit110; không sửa validation để làm đẹp điểm.', '',
        '### Phản ứng trên da', '',
        'So R15: negative26/30 và positive6/12 đều không tăng; neutral0/5 ở cả hai. False positive lớp tích cực từ câu absence giảm2→0. Positive precision0.60→0.75, F10.5455→0.6000, nhưng recall vẫn0.5. Negative false positive tăng nhẹ, F10.8387→0.8254. Macro tăng0.0105 không phải đã học thêm đúng các ca xót/nóng/phủ định; aggregate không cho biết chính xác câu nào đổi dự đoán.', '',
        '### Dịch vụ ViCloABSA', '',
        'So R15: tổng đúng947→952/998, accuracy0.9489→0.9539. Negative đúng35→37/46, positive381→383/395; neutral đúng2→1/6 làm F1neutral0.3077→0.2000. Vì macro chia đều4lớp, một câu ở lớp6mẫu có tác động lớn. Không coi đây là bằng chứng thống kê model quên toàn bộ dịch vụ. Tuy nhiên cả5đầu có giám sát của ViClo đều giảm F1, cần theo dõi xu hướng rộng hơn.', '',
        '| ViCloABSA | R15 | Sửa lỗi | Δ |','|---|---:|---:|---:|']
    for a,values in viclo.items():
        lines.append(f"| {a} | {values['r15_epoch1']:.4f} | {values['focused_repair']:.4f} | {values['focused_repair']-values['r15_epoch1']:+.4f} |")
    lines += ['', '## Bước tiếp theo đề xuất', '',
        '1. Giữ cả ba checkpoint để đối chiếu. Chưa train thêm epoch trên run sửa lỗi và chưa chuyển web.',
        '2. Trước khi mở rộng50k, rà thêm train thật ở các lớp reaction positive (đã dùng không kích ứng), neutral (chưa biết/claim-only), adverse (xót/nóng/cay) và nguồn cũ service. Không thêm review từ validation hoặc diễn đạt lại chúng vào train.',
        '3. Nếu kiểm thử cấu hình tiếp: bắt đầu lại từ cùng R15, đối chiếu một lượt chỉ học classifier với lượt cập nhật encoder ở ngân sách cố định để kiểm tra ảnh hưởng lên nguồn cũ. Đây là thiết kế ablation đề xuất, chưa được chuẩn bị hoặc chạy, chưa bảo đảm tốt hơn.',
        '4. Trước mọi kết luận về cải thiện thật, cần tập đánh giá được người gán độc lập kiểm tra theo cùng taxonomy; giữ nguyên metric lịch sử. Các lớp neutral nhỏ cần báo kèm support và không kết luận từ F1 đơn lẻ.', '',
        '## Chi tiết từng lớp', '', '0không đề cập;1tiêu cực;2trung lập;3tích cực. Matrix có hàng=nhãn đối chiếu,cột=dự đoán.', '']
    for key,rs in results.items():
        lines += [f'### {key}', '', '| Lớp | Số mẫu | Đúng run2/R15/sửa | F1run2 | F1R15 | F1sửa | Precision sửa | Recall sửa |','|---|---:|---|---:|---:|---:|---:|---:|']
        for i in range(4):
            b,r,n=[rs[k]['classes'][i] for k in ('coverage_run2','r15_epoch1','focused_repair')]
            lines.append(f"| {NAMES[i]} | {n['support']} | {b['correct']}/{r['correct']}/{n['correct']} | {b['f1']:.4f} | {r['f1']:.4f} | {n['f1']:.4f} | {n['precision']:.4f} | {n['recall']:.4f} |")
        lines.append('')
    (OUT/'README.md').write_text('\n'.join(lines),encoding='utf-8')
    for key,rs in results.items():
        print(key)
        for name,d in rs.items():print(name,'F1',d['macro_f1'],'correct',d['correct'],[(c['label'],round(c['f1'],4),c['correct'],c['support']) for c in d['classes']])


if __name__=='__main__':main()
