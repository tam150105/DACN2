"""Build self-contained Colab notebooks; running this does not train models."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'notebooks' / 'workflow'
MODULES = ['__init__.py', 'prepare_fashion.py', 'combined_data.py', 'train_absa.py',
           'workflow_data.py', 'workflow_models.py', 'fashion_split.py', 'token_audit.py']


def md(text):
    return {'cell_type': 'markdown', 'metadata': {}, 'source': text.splitlines(True)}


def code(text):
    return {'cell_type': 'code', 'metadata': {}, 'source': text.splitlines(True),
            'execution_count': None, 'outputs': []}


def bootstrap():
    sources = {'ai/' + f: (ROOT / 'ai' / f).read_text(encoding='utf-8') for f in MODULES}
    return ("from pathlib import Path\nimport os, json\n"
            f"FILES = {sources!r}\n"
            "WORK = Path('/content/DACN2_workflow')\n"
            "for name, content in FILES.items():\n"
            "    target = WORK / name\n    target.parent.mkdir(parents=True, exist_ok=True)\n"
            "    target.write_text(content, encoding='utf-8')\n"
            "os.chdir(WORK)\nimport sys\nsys.path.insert(0, str(WORK))\n")


SETUP = """# Chạy trên Google Colab; các notebook độc lập, dùng chung dữ liệu trên Drive.
from google.colab import drive
drive.mount('/content/drive')
BASE = Path('/content/drive/MyDrive/DACN2_ABSA_WORKFLOW')
BASE.mkdir(parents=True, exist_ok=True)
PUBLIC = BASE / 'snapshots/public_v1'
OWN = BASE / 'snapshots/own_v1'
STAGE2_DATA = BASE / 'snapshots/stage2_v1'
SMOKE = True  # True: chỉ kiểm tra luồng. False: thí nghiệm đầy đủ, cần GPU.
MODE = 'smoke' if SMOKE else 'full'
RUNS = BASE / 'runs' / MODE
RUNS.mkdir(parents=True, exist_ok=True)
STAGE1 = RUNS / 'phobert_stage1_s42'
STAGE2 = RUNS / 'phobert_stage2_s42'
from ai.workflow_data import *
from ai.workflow_models import *
print('Chế độ:', MODE, '| Thư mục:', BASE)
"""


def notebook(name, title, intro, cells):
    common = [md(f'# {title}\n\n{intro}\n\n'
                 '**Đây là notebook quy trình. Chưa có kết quả huấn luyện được tạo sẵn.** '
                 'Không dùng kết quả `SMOKE=True` để kết luận chất lượng mô hình. '
                 'Đọc README trong thư mục workflow trước khi chạy.'),
              code('%pip -q install "transformers>=4.40,<5" "underthesea>=6,<9" "scikit-learn>=1.3,<2" joblib matplotlib'),
              code(bootstrap()), code(SETUP)]
    all_cells = common + cells
    for i, cell in enumerate(all_cells):
        cell['id'] = f'cell-{i:03d}'
        if cell['cell_type'] == 'code' and not ''.join(cell['source']).startswith('%'):
            compile(''.join(cell['source']), f'{name}:cell{i}', 'exec')
    document = {'cells': all_cells, 'metadata': {'kernelspec': {'display_name': 'Python 3', 'name': 'python3'},
                 'language_info': {'name': 'python'}, 'colab': {'name': name}}, 'nbformat': 4, 'nbformat_minor': 5}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / name).write_text(json.dumps(document, ensure_ascii=False, indent=1), encoding='utf-8')


def main():
    notebook('01_Protocol_and_Environment.ipynb', '01 — Chốt giao thức thí nghiệm',
             'Nâng cấp từ phân loại cảm xúc e-sport sang ABSA: mỗi review có nhiều đầu ra khía cạnh. '
             'Hai lần fine-tune là học trên dữ liệu công khai, sau đó thích nghi với dữ liệu thật tự thu thập.', [
        md('## Câu hỏi nghiên cứu\n'
           '1. PhoBERT có cải thiện so với TF-IDF và BiLSTM trên cùng tập test?\n'
           '2. Fine-tune lần 2 có cải thiện trên cùng tập test shop tự thu thập?\n'
           '3. Sau lần 2, chất lượng trên test công khai có giảm (quên kiến thức)?\n'
           '4. Bỏ FashionReviews hoặc học riêng từng ngành ảnh hưởng ra sao trên validation?\n\n'
           'Khóa lựa chọn mô hình bằng validation. Test chỉ phục vụ báo cáo cuối, không chọn cấu hình. '
           'ABSA không phải phát hiện review giả; mô hình spam cần pipeline và nhãn riêng.'),
        code("""import importlib.metadata, platform
protocol = {
 'seed': 42, 'stage1': 'public_sources', 'stage2': 'own_human_annotated',
 'selection': 'mean of supported domain macro-F1 on validation',
 'primary_evaluation': 'same own test before/after stage 2',
 'secondary_evaluation': 'public test retention and per-aspect metrics',
 'aspects': ASPECT_NAMES, 'classes': CLASSES, 'unknown_label': IGNORE,
 'test_tuning_forbidden': True, 'synthetic_test_forbidden': True,
 'scope': 'ABSA only; no spam model or chatbot training',
 'seeds_for_optional_repeats': [42, 52, 62],
 'python': platform.python_version(),
 'versions': {x: importlib.metadata.version(x) for x in ['torch','transformers','underthesea','scikit-learn']}
}
path = BASE / 'protocol_v1.json'
if path.exists():
    print('Giao thức đã có:', json.loads(path.read_text(encoding='utf-8')))
else:
    write_json(path, protocol)
    print(protocol)
"""),
        md('## Phân biệt nhãn\n'
           '`0`: đã kiểm tra, khía cạnh không được nhắc đến. `1/2/3`: tiêu cực/trung tính/tích cực. '
           '`-100`: chưa có nhãn hoặc không thuộc taxonomy nguồn, loại khỏi loss/metric. '
           '`fashion_style` và `fashion_design` chưa gộp tùy tiện vì định nghĩa nguồn khác nhau. '
           'Review son môi không đại diện toàn bộ mỹ phẩm. Không suy ra kích ứng/chính hãng/hạn dùng từ bộ hiện có.')])

    notebook('02_Public_Data_Audit_and_Freeze.ipynb', '02 — Dữ liệu công khai, kiểm tra và cố định split',
             'Dùng ba adapter có sẵn; giữ official split của Vi-CloABSA và son môi. '
             'FashionReviews dùng train do chưa xác minh đầy đủ nguồn gốc nhãn và dữ liệu tăng cường.', [
        code("""from ai.combined_data import fetch_originals, build_combined
RAW = BASE / 'raw'
fetch_originals(RAW)  # Tải trên Colab vào Drive; lần đầu cần mạng.
PREPARED = BASE / 'prepared/public'
build_combined(RAW, PREPARED)
splits = {s: read_jsonl(PREPARED / f'{s}.jsonl') for s in SPLITS}
print(json.loads((PREPARED / 'report.json').read_text(encoding='utf-8')))
"""),
        code("""all_rows = [r for s in SPLITS for r in splits[s]]
flags = near_duplicate_candidates(all_rows)
write_json(BASE / 'audits/public_near_duplicate_candidates.json', flags)
print('Cặp gần trùng cần xem:', len(flags), '| Báo cáo tối đa 200 cặp; không phải kiểm tra đầy đủ.')
print(flags[:3])
for s in SPLITS:
    print(s, len(splits[s]), Counter(r['source'] for r in splits[s]))
"""),
        md('## Đọc audit trước khi cố định\n'
           'Adapter loại trùng chính xác giữa split, ưu tiên test → validation → train; mâu thuẫn nhãn được mask. '
           'Bộ tìm gần trùng là heuristic giới hạn, cần xem thủ công. Nếu xác nhận bản sao, loại khỏi split ưu tiên thấp '
           'và ghi log trước khi freeze. Không sửa nhãn test để làm đẹp điểm. '
           'Nếu đã có dữ liệu riêng, đối chiếu test riêng với public train/validation trước lần train 1.'),
        code("""AUDIT_REVIEWED = False  # Đổi True sau khi đọc và xử lý báo cáo audit.
if not AUDIT_REVIEWED:
    raise RuntimeError('Hãy xem báo cáo audit; sau đó xác nhận AUDIT_REVIEWED=True.')
manifest = freeze(splits, PUBLIC, {'stage': 1, 'official_splits_preserved': True,
    'fashionreviews': 'train_only', 'exact_duplicate_protection': True,
    'near_duplicate_audit': 'heuristic_manually_reviewed', 'seed': 42})
print(manifest)
""")])

    notebook('03_TFIDF_Baselines.ipynb', '03 — Baseline TF-IDF + Logistic Regression/SVM',
             'Fit vocabulary/IDF trên train; mỗi khía cạnh một classifier. Nhãn thiếu bị loại khỏi fit. '
             'Đây là mốc so sánh bắt buộc, không chỉ so sánh các Transformer với nhau.', [
        code("""for kind in ['logistic', 'svm']:
    train_tfidf(PUBLIC, RUNS / f'tfidf_{kind}_s42', kind=kind, smoke=SMOKE)
print('Đã fit baseline và lưu validation; chưa mở test.')
""")])

    notebook('04_BiLSTM_Baseline.ipynb', '04 — Baseline BiLSTM đa khía cạnh',
             'Embedding học từ đầu, vocabulary chỉ từ train, BiLSTM hai chiều và masked loss. '
             'Lưu checkpoint tốt nhất theo validation; không cần lặp lại kiến trúc e-sport nguyên trạng.', [
        code("train_bilstm(PUBLIC, RUNS / 'bilstm_s42', smoke=SMOKE, epochs=5, seed=42)"),
        md('BiLSTM dùng token tách theo khoảng trắng; PhoBERT dùng tách từ underthesea. '
           'BiLSTM hiện dùng phân bố train tự nhiên, PhoBERT cân bằng theo nguồn. '
           'Vì vậy bảng chính là so sánh hệ thống/pipeline, chưa cô lập hoàn toàn ảnh hưởng kiến trúc. '
           'Muốn kết luận riêng kiến trúc, cần thêm thí nghiệm cùng cách lấy mẫu và cùng ngân sách tuning.')])

    notebook('05_Stage1_PhoBERT_Train.ipynb', '05 — Fine-tune lần 1 trên ba nguồn công khai',
             'PhoBERT encoder chung, 13 đầu ra khía cạnh × 4 trạng thái. '
             'Lấy mẫu cân bằng nguồn trên train, chọn checkpoint bằng trung bình macro-F1 hai ngành.', [
        code("""model, tokenizer, config, validation_metrics = train_phobert(
    PUBLIC, STAGE1, smoke=SMOKE, epochs=3, batch_size=8,
    learning_rate=2e-5, max_length=192, epoch_samples=30000,
    seed=42, patience=2)
print(config['history'])
"""),
        md('Mỗi epoch lấy tối đa 30.000 lượt mẫu có hoàn lại, không bảo đảm duyệt hết train. '
           'Ghi rõ ngân sách này trong báo cáo; tăng `epoch_samples` nếu cần. '
           'Full run yêu cầu GPU; smoke chỉ 16 review mỗi nguồn, một epoch. '
           'Không có bước tự sinh nhãn để tính điểm chuẩn.')])

    notebook('06_Stage1_Evaluation.ipynb', '06 — Đánh giá lần 1, tách khỏi notebook train',
             'Chỉ chạy sau khi đã chốt cấu hình bằng validation. '
             'Cùng test, cùng ID, cùng mask nhãn cho các mô hình.', [
        code("""checkpoints = {'tfidf_lr': RUNS/'tfidf_logistic_s42', 'tfidf_svm': RUNS/'tfidf_svm_s42',
               'bilstm': RUNS/'bilstm_s42', 'phobert_stage1': STAGE1}
for name, checkpoint in checkpoints.items():
    if checkpoint.exists():
        metrics = evaluate(checkpoint, PUBLIC, tag='public_test', allow_smoke=SMOKE)
        print(name, domain_score(metrics))
    else:
        print('Chưa train:', name)
"""),
        md('Xuất joint 4-class macro-F1, phát hiện khía cạnh, sentiment trên các nhắc đến chuẩn, '
           'precision/recall/accuracy và confusion matrix từng khía cạnh. '
           'Bỏ sót một khía cạnh vẫn là lỗi sentiment, không lọc lỗi đó khỏi đánh giá. '
           'Test public đã làm sạch không được gọi là test shop thật do nhóm gán tay.')])

    notebook('07_Own_Data_Annotation_and_Split.ipynb', '07 — Dữ liệu thật, gán nhãn tay và group split',
             'Chuẩn bị lần fine-tune 2. Chỉ nhập dữ liệu được phép sử dụng: shop tự xuất/người dùng thử/nguồn có quyền. '
             'Notebook không cào Shopee hoặc TikTok Shop và không tự gán nhãn gold.', [
        code("""ANNOTATIONS = BASE / 'own/annotations.csv'
if not ANNOTATIONS.exists():
    own_annotation_template(ANNOTATIONS)
print('File cần điền:', ANNOTATIONS)
print('Mã khía cạnh:', ASPECT_NAMES)
"""),
        md('## Hướng dẫn điền CSV\n'
           '- `review_id`: mã review; `text`: đã ẩn thông tin cá nhân; `industry`: fashion hoặc beauty.\n'
           '- `product_group`: mã sản phẩm bao gồm mã shop; `data_type`: real.\n'
           '- `annotator_a/b`: mã giả danh của hai người gán nhãn độc lập.\n'
           '- `labels_a_json`, `labels_b_json`, `final_labels_json`: ví dụ cấu trúc '
           '`{"fabric":3,"price":0}`. Phần này minh họa định dạng, không phải dữ liệu mẫu.\n'
           '- Gán `0` khi đã kiểm tra khía cạnh vắng mặt; bỏ key khi chưa gán. '
           'Có bất đồng phải có `adjudicator` và nhãn cuối do người phân xử.\n'
           '- Review mồi/sinh để riêng, không đưa vào test này. Spam cần bảng nhãn và định nghĩa riêng.\n\n'
           'Group split giữ cùng sản phẩm và review trùng trong một split, tỷ lệ nhóm khoảng 70/15/15. '
           'Nếu cần 300–500 review test mỗi ngành như đề cương, phải thu thập đủ trước khi khóa split; '
           '300–500 review tổng không đồng nghĩa 300–500 review test.'),
        code("""rows, agreement = load_own_annotations(ANNOTATIONS)
own_splits = group_own_split(rows, seed=42)
print(agreement)
for s, items in own_splits.items():
    print(s, len(items), Counter(r['industry'] for r in items))
flags = near_duplicate_candidates([dict(r, split=s) for s, items in own_splits.items() for r in items])
write_json(BASE/'audits/own_near_duplicate_candidates.json', flags)
print('Gần trùng cần xem:', len(flags))
"""),
        code("""OWN_AUDIT_REVIEWED = False
if not OWN_AUDIT_REVIEWED:
    raise RuntimeError('Đọc và xử lý audit dữ liệu riêng trước khi cố định split.')
print(freeze(own_splits, OWN, {'stage': 'own', 'seed':42, 'grouped_by':'product_and_exact_text',
                              'agreement':agreement, 'human_annotation':True}))
""")])

    notebook('08_Stage2_Domain_Adaptation.ipynb', '08 — Fine-tune lần 2 từ checkpoint lần 1',
             'Khởi tạo cả encoder và đầu phân loại từ lần 1. Optimizer mới, learning rate nhỏ hơn. '
             'Không huấn luyện lại từ PhoBERT gốc. Chưa có dữ liệu thật thì dừng ở lần 1.', [
        code("""# 0: chỉ dữ liệu thật. Đặt >0 để thêm rehearsal từ public TRAIN (mỗi nguồn).
REPLAY_PER_SOURCE = 0
if not STAGE2_DATA.exists():
    stage2_snapshot(OWN, PUBLIC, STAGE2_DATA, replay_per_source=REPLAY_PER_SOURCE, seed=42)
else:
    print(verify_snapshot(STAGE2_DATA))
train_phobert(STAGE2_DATA, STAGE2, init_checkpoint=STAGE1, smoke=SMOKE,
              epochs=3, batch_size=8, learning_rate=5e-6, epoch_samples=30000,
              seed=42, patience=2)
"""),
        md('Dừng nếu test riêng đã xuất hiện trong public train/validation. '
           'Khi đó phải dựng lại snapshot public và train lại lần 1 để có phép so sánh sạch. '
           'Rehearsal là thí nghiệm tùy chọn chống quên; chọn bằng validation, không chọn theo test. '
           'Cân bằng theo nguồn có thể làm public replay chiếm ưu thế nếu bật; cần ghi rõ tỷ lệ thực tế.')])

    notebook('09_Before_After_and_Forgetting.ipynb', '09 — Trước/sau lần 2 và kiểm tra quên kiến thức',
             'Hai checkpoint được đánh giá trên cùng test riêng. Đánh giá lại test public để quan sát suy giảm. '
             'Đây là phần nâng cấp quan trọng so với chỉ báo cáo một con số cuối.', [
        code("""for name, checkpoint in [('stage1',STAGE1), ('stage2',STAGE2)]:
    evaluate(checkpoint, OWN, tag='own_test', allow_smoke=SMOKE)
# Test public của stage 1 đã có ở notebook 06; stage 2 kiểm tra retention.
evaluate(STAGE2, PUBLIC, tag='public_test', allow_smoke=SMOKE)
own_table = compare_evaluations({'stage1':STAGE1/'evaluations/own_test',
                                 'stage2':STAGE2/'evaluations/own_test'})
retention = compare_evaluations({'stage1':STAGE1/'evaluations/public_test',
                                 'stage2':STAGE2/'evaluations/public_test'})
print('Cùng test riêng:', own_table)
print('Cùng test công khai:', retention)
write_json(BASE/'reports'/MODE/'before_after.json', {'own':own_table, 'public_retention':retention})
"""),
        md('Nếu lần 2 không tốt hơn, báo cáo đúng kết quả và phân tích thiếu dữ liệu, lệch ngành, '
           'mất cân bằng hoặc quên kiến thức. Không tiếp tục chỉnh tham số dựa trên test đã xem.')])

    notebook('10_Optional_Ablation_Validation.ipynb', '10 — Tùy chọn: đóng góp nguồn và khác biệt ngành',
             'Thí nghiệm nâng cao, ưu tiên sau khi luồng chính chạy ổn. Chỉ xem validation để chọn cấu hình. '
             'Không cần chạy tất cả trên Colab miễn phí.', [
        code("""RUN_ABLATION = False
VARIANT = 'without_fashionreviews'  # hoặc fashion_only / beauty_only
if RUN_ABLATION:
    verify_snapshot(PUBLIC)
    parts = {s:read_jsonl(PUBLIC/f'{s}.jsonl') for s in SPLITS}
    if VARIANT == 'without_fashionreviews':
        parts['train'] = [r for r in parts['train'] if r['source'] != 'fashionreviews']
    elif VARIANT in ('fashion_only','beauty_only'):
        industry = VARIANT.split('_')[0]
        parts = {s:[r for r in rows if r['industry'] == industry] for s,rows in parts.items()}
    else:
        raise ValueError('Unknown ablation')
    variant_data = BASE/'snapshots'/VARIANT
    if not variant_data.exists():
        freeze(parts, variant_data, {'ablation':VARIANT,'parent':digest(PUBLIC/'manifest.json')})
    run = RUNS/f'phobert_{VARIANT}_s42'
    train_phobert(variant_data, run, smoke=SMOKE, epochs=3, batch_size=8,
                  learning_rate=2e-5, seed=42, epoch_samples=30000)
    print(json.loads((run/'validation_metrics.json').read_text(encoding='utf-8')))
else:
    print('Bỏ qua ablation; không ảnh hưởng pipeline chính.')
"""),
        md('Mô hình riêng ngành so với mô hình chung phải đối chiếu trên đúng validation ngành đó. '
           'Cùng số epoch chưa đồng nghĩa cùng số lượt cập nhật; ghi cả thời gian, số mẫu và seed. '
           'Chạy thêm seed 52/62 bằng run ID mới nếu đủ GPU. '
           'Đánh giá chuyển miền trên dữ liệu shop thật được thực hiện ở notebook 09.')])

    notebook('11_Unified_Comparison_and_Error_Analysis.ipynb', '11 — So sánh thống nhất và phân tích lỗi',
             'Tự kiểm tra checksum và danh sách ID, từ chối so sánh khác tập đánh giá hoặc trộn smoke/full. '
             'Không điền điểm số khi chưa chạy.', [
        code("""evaluations = {}
for name, checkpoint in {'tfidf_lr':RUNS/'tfidf_logistic_s42', 'tfidf_svm':RUNS/'tfidf_svm_s42',
                         'bilstm':RUNS/'bilstm_s42', 'phobert_stage1':STAGE1}.items():
    path = checkpoint/'evaluations/public_test'
    if path.exists():
        evaluations[name] = path
if not evaluations:
    raise RuntimeError('Chạy notebook đánh giá trước.')
summary = compare_evaluations(evaluations)
print(summary)
REPORT = BASE/'reports'/MODE
write_json(REPORT/'public_comparison.json', summary)
for name,path in evaluations.items():
    errors = error_rows(path)
    write_json(REPORT/f'{name}_errors.json', errors)
    print(name, 'Số lỗi theo khía cạnh:', len(errors))
"""),
        code("""import csv
import matplotlib.pyplot as plt
from sklearn.metrics import ConfusionMatrixDisplay
with (REPORT/'public_comparison.csv').open('w', encoding='utf-8-sig', newline='') as stream:
    writer = csv.DictWriter(stream, fieldnames=list(summary[0]))
    writer.writeheader()
    writer.writerows(summary)
fig, ax = plt.subplots(figsize=(9,4))
ax.bar([r['model'] for r in summary], [r['balanced_domain_f1'] for r in summary])
ax.set_ylim(0,1)
ax.set_ylabel('Mean domain macro-F1')
ax.set_title('SMOKE: pipeline check only' if SMOKE else 'Public test: pipeline comparison')
fig.tight_layout()
fig.savefig(REPORT/'public_comparison.png', dpi=200)
plt.show()

# Đổi ngành/khía cạnh để xem các lỗi cần phân tích.
DOMAIN, ASPECT = 'fashion', 'fabric'
for name,path in evaluations.items():
    metrics = json.loads((path/'metrics.json').read_text(encoding='utf-8'))
    detail = metrics[DOMAIN]['aspects'][ASPECT]['joint_four_classes']
    if detail['support']:
        labels = [CLASSES[i] for i in detail['confusion_matrix_labels']]
        fig, ax = plt.subplots(figsize=(6,5))
        ConfusionMatrixDisplay(np.asarray(detail['confusion_matrix']), display_labels=labels).plot(
            ax=ax, xticks_rotation=30, colorbar=False)
        ax.set_title(f'{name}: {DOMAIN}/{ASPECT}, n={detail["support"]}')
        fig.tight_layout()
        fig.savefig(REPORT/f'{name}_{DOMAIN}_{ASPECT}_confusion.png', dpi=200)
        plt.show()

for checkpoint in [STAGE1,STAGE2]:
    if (checkpoint/'config.json').exists():
        cfg = json.loads((checkpoint/'config.json').read_text(encoding='utf-8'))
        history = cfg['history']
        fig, axes = plt.subplots(1,2,figsize=(10,3))
        axes[0].plot([h['epoch'] for h in history], [h['train_loss'] for h in history], marker='o')
        axes[1].plot([h['epoch'] for h in history],
                     [h['validation_balanced_domain_score'] for h in history], marker='o')
        axes[0].set_title('Train loss')
        axes[1].set_title('Validation mean domain macro-F1')
        for ax in axes:
            ax.set_xlabel('Epoch')
        fig.suptitle(checkpoint.name)
        fig.tight_layout()
        fig.savefig(REPORT/f'{checkpoint.name}_history.png', dpi=200)
        plt.show()
"""),
        md('## Nội dung phân tích trong báo cáo\n'
           'Đọc lỗi phủ định, nhiều khía cạnh trong một câu, nhãn trung tính hiếm, tiếng lóng, '
           'mâu thuẫn trong cùng khía cạnh, màu/kiểu dáng mơ hồ, nhãn taxonomy chưa tương thích. '
           'Báo cáo support từng lớp, không chỉ accuracy tổng. '
           'Một lần chạy và ít người dùng không đủ kết luận khả năng khái quát cho mọi shop. '
           'Chưa triển khai confidence interval hoặc kiểm định thống kê; nếu chạy đa seed, báo cáo từng lần và mean±std. '
           'Không gọi xác suất softmax là độ tin cậy đã hiệu chuẩn.')])

    notebook('12_Export_and_Inference_Demo.ipynb', '12 — Xuất checkpoint và demo suy luận',
             'Chỉ minh họa đầu vào/đầu ra phục vụ tích hợp ứng dụng về sau; không viết backend hoặc chatbot ở bước này.', [
        code("""CHECKPOINT = STAGE2 if STAGE2.exists() else STAGE1
model, tokenizer, config = load_phobert(CHECKPOINT)
from ai.train_absa import infer_review
TEXT = 'Áo vải mềm nhưng size hơi nhỏ, giao hàng nhanh.'  # Ví dụ suy luận, không phải gold test.
INDUSTRY = 'fashion'
print('Checkpoint smoke:', config['smoke'])
print(infer_review(TEXT, INDUSTRY, model, tokenizer, config['max_length']))
"""),
        code("""import shutil
model_card = {'checkpoint':str(CHECKPOINT), 'smoke':config['smoke'], 'aspects':ASPECT_NAMES,
 'classes':CLASSES, 'word_segmenter':'underthesea', 'max_length':config['max_length'],
 'limitations':['beauty training primarily lipstick','missing labels are masked',
               'softmax probabilities uncalibrated','not a fraud/spam detector'],
 'data_access':'Review source licenses before distribution; do not bundle raw customer data.'}
write_json(CHECKPOINT/'model_card.json', model_card)
(BASE/'exports').mkdir(parents=True, exist_ok=True)
archive = shutil.make_archive(str(BASE/'exports'/f'{CHECKPOINT.name}_{MODE}'), 'zip', CHECKPOINT)
print('Đã xuất checkpoint:', archive)
""")])
    print('Created', len(list(OUT.glob('*.ipynb'))), 'workflow notebooks.')


if __name__ == '__main__':
    main()
