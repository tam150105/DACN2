"""Three Colab notebooks for public-data BamiBERT ABSA training only."""
import json
from pathlib import Path

from create_workflow_notebooks import bootstrap, md, code

OUT = Path(__file__).resolve().parent / 'notebooks' / 'train_only'
SETUP = """from google.colab import drive
drive.mount('/content/drive')
BASE = Path('/content/drive/MyDrive/DACN2_ABSA_TRAIN')
BASE.mkdir(parents=True, exist_ok=True)
PUBLIC = BASE / 'snapshots/public_v2_grouped'
SMOKE = False  # False = train thật; True = kiểm tra 16 review/nguồn.
MODE = 'smoke' if SMOKE else 'full'
MODEL_ID = 'Qualcomm-AI-Research/BamiBERT'
RUNS = BASE / 'runs' / 'bamibert' / MODE
RUNS.mkdir(parents=True, exist_ok=True)
from ai.workflow_data import *
from ai.workflow_models import train_encoder, load_encoder, evaluate, domain_score, error_rows
from ai.workflow_models import select_encoder_run
print('Chế độ:', MODE, '| Drive:', BASE)
"""


def notebook(name, title, cells):
    all_cells = [md('# ' + title + '\n\nChạy trên Google Colab, từng ô từ trên xuống. '
                   'Nếu Colab yêu cầu restart sau khi cài thư viện, restart session rồi chạy lại từ đầu.'),
        code('%pip -q install "transformers==4.57.6" "scikit-learn==1.6.1" joblib matplotlib'),
        code(bootstrap()), code(SETUP)] + cells
    for index, cell in enumerate(all_cells):
        cell['id'] = f'cell-{index:03d}'
        source = ''.join(cell['source'])
        if cell['cell_type'] == 'code' and not source.startswith('%'):
            compile(source, f'{name}:cell{index}', 'exec')
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT/name).write_text(json.dumps({'cells':all_cells, 'nbformat':4, 'nbformat_minor':5,
        'metadata':{'kernelspec':{'display_name':'Python 3','name':'python3'},
                    'language_info':{'name':'python'}, 'colab':{'name':name}}}, ensure_ascii=False, indent=1), encoding='utf-8')


def main():
    notebook('01_Prepare_Data.ipynb', '01 — Chuẩn bị ba dataset ABSA', [
        md('Chạy một lần bằng CPU cũng được. FashionReviews + Vi-CloABSA cho thời trang, bộ son môi cho làm đẹp. '
           'Giữ nhãn thiếu là `-100`; chỉ nhãn đã kiểm tra vắng mặt mới là `0`. '
           'FashionReviews được chia theo nhóm gần trùng 80/10/10 xấp xỉ; snapshot cũ giữ nguyên. '
           'Snapshot mới chỉ đánh giá nội bộ vì chưa xác minh được nguồn gốc từng bản tăng cường. '
           'Phải train từ BamiBERT gốc, không nạp checkpoint đã học toàn bộ FashionReviews. '
           'Không cần chạy bộ 12 notebook trước đó.'),
        code("""from ai.combined_data import fetch_originals, build_combined
from ai.fashion_split import save_candidate
if PUBLIC.exists():
    print('Dùng snapshot đã có:', verify_snapshot(PUBLIC))
else:
    LEGACY = BASE/'snapshots/public_v1'
    if LEGACY.exists():
        verify_snapshot(LEGACY)
        INPUT = LEGACY
        source_info = {'legacy_manifest_sha256':digest(LEGACY/'manifest.json')}
    else:
        RAW = BASE/'raw'
        fetch_originals(RAW)
        INPUT = BASE/'prepared/public'
        source_info = build_combined(RAW, INPUT)['source_checksums']
    input_digests = {s:digest(INPUT/f'{s}.jsonl') for s in SPLITS}
    CANDIDATE = BASE/'prepared/public_v2_grouped'
    if CANDIDATE.exists():
        provenance = json.loads((CANDIDATE/'input_provenance.json').read_text(encoding='utf-8'))
        if provenance['input_digests'] != input_digests:
            raise ValueError('Candidate thuộc dữ liệu khác. Dùng tên phiên bản mới, không ghi đè.')
        for s in SPLITS:
            if digest(CANDIDATE/f'{s}.jsonl') != provenance['candidate_digests'][s]:
                raise ValueError('Candidate đã thay đổi; cần tạo và rà lại phiên bản mới.')
        report = json.loads((CANDIDATE/'split_report.json').read_text(encoding='utf-8'))
    else:
        inputs = {s:read_jsonl(INPUT/f'{s}.jsonl') for s in SPLITS}
        report = save_candidate(inputs,CANDIDATE,seed=42,progress=print)
        write_json(CANDIDATE/'input_provenance.json', {
            'input_digests':input_digests,'sources':source_info,
            'candidate_digests':{s:digest(CANDIDATE/f'{s}.jsonl') for s in SPLITS}})
    parts = {s:read_jsonl(CANDIDATE/f'{s}.jsonl') for s in SPLITS}
    print('FashionReviews theo tập:',report['fashion_counts'])
    print('Nhóm lớn nhất:',report['largest_fashion_group'])
    print('Nhóm gần trùng có sẵn giữa các tập benchmark khác:',
          report['preexisting_fixed_benchmark_groups_crossing_splits'])
    print('Giới hạn:',report['limits'])
    print('Báo cáo cần rà:',CANDIDATE/'split_report.json')
"""),
        code("""# Thống kê từ dữ liệu thực tải về; không điền sẵn số mẫu/kết quả.
import csv
summary = []
for split in SPLITS:
    rows = read_jsonl(PUBLIC/f'{split}.jsonl') if PUBLIC.exists() else parts[split]
    validate(rows)
    print(split, len(rows), Counter(r['source'] for r in rows))
    for index,aspect in enumerate(ASPECT_NAMES):
        counts = Counter(r['labels'][index] for r in rows)
        summary.append({'split':split,'aspect':aspect,'unknown':counts[IGNORE],
                        **{CLASSES[y]:counts[y] for y in range(4)}})
with (BASE/'label_distribution.csv').open('w',encoding='utf-8-sig',newline='') as stream:
    writer = csv.DictWriter(stream,fieldnames=list(summary[0]))
    writer.writeheader()
    writer.writerows(summary)
unvalidated = [r['aspect'] for r in summary if r['split']=='validation'
               and sum(r[CLASSES[y]] for y in range(4))==0]
print('Khía cạnh chưa có nhãn validation công khai:', unvalidated)
print('Không suy ra chất lượng các khía cạnh này từ F1 của khía cạnh khác.')
"""),
        md('## Bảng số lượng review và nhãn\n\n'
           'Bảng dưới đếm trực tiếp dữ liệu sau xử lý trùng, trước sampler/oversampling. '
           'Một review có nhiều khía cạnh nên không cộng các hàng khía cạnh để suy ra số review. '
           '`Không có nhãn (-100)` là thiếu/không áp dụng/xung đột, khác `Không đề cập (0)`. '
           'Ô bằng 0 nghĩa không có mẫu trong tập đang xem, không có nghĩa model đã học tốt lớp đó.'),
        code("""import pandas as pd
from IPython.display import display

ASPECT_VI = {
    'fabric':'Chất vải/chất liệu', 'fashion_style':'Kiểu dáng (FashionReviews)',
    'fashion_design':'Thiết kế (Vi-CloABSA)', 'size_fit':'Kích cỡ/độ vừa vặn',
    'price':'Giá cả', 'service_combined':'Dịch vụ tổng hợp',
    'general_product':'Đánh giá chung sản phẩm', 'lipstick_colour':'Màu son/độ lên màu',
    'lipstick_texture':'Chất son/kết cấu', 'smell':'Mùi', 'staying_power':'Độ bám màu',
    'shipping':'Giao hàng', 'packing':'Đóng gói'}
LABEL_VI = ['Không đề cập (0)', 'Tiêu cực (1)', 'Trung lập (2)', 'Tích cực (3)']
data_parts = {s:read_jsonl(PUBLIC/f'{s}.jsonl') if PUBLIC.exists() else parts[s] for s in SPLITS}
overview, industry_counts, source_counts = [], [], []

def count_aspects(rows, split, group_key, group):
    result = []
    for i, aspect in enumerate(ASPECT_NAMES):
        counts = Counter(r['labels'][i] for r in rows)
        known = sum(counts[y] for y in range(4))
        result.append({'Tập':split, group_key:group, 'Mã khía cạnh':aspect,
            'Khía cạnh':ASPECT_VI[aspect], 'Số review':len(rows),
            'Có nhãn':known, 'Không có nhãn (-100)':counts[IGNORE],
            **{LABEL_VI[y]:counts[y] for y in range(4)}})
    return result

for split, rows in data_parts.items():
    groups = Counter((r['industry'],r['source']) for r in rows)
    for (industry, source), number in sorted(groups.items()):
        overview.append({'Tập':split, 'Ngành':industry, 'Nguồn':source, 'Số review':number})
    for industry in sorted({r['industry'] for r in rows}):
        subset = [r for r in rows if r['industry']==industry]
        industry_counts.extend(count_aspects(subset,split,'Ngành',industry))
    for source in sorted({r['source'] for r in rows}):
        subset = [r for r in rows if r['source']==source]
        source_counts.extend(count_aspects(subset,split,'Nguồn',source))

overview_df = pd.DataFrame(overview)
industry_df = pd.DataFrame(industry_counts)
source_df = pd.DataFrame(source_counts)
print('1. TỔNG SỐ REVIEW THEO TẬP / NGÀNH / NGUỒN')
display(overview_df)
print('Tổng mỗi tập:')
display(overview_df.groupby('Tập',sort=False)['Số review'].sum().to_frame())
for split in SPLITS:
    for industry in ('fashion','beauty'):
        table = industry_df[(industry_df['Tập']==split)&(industry_df['Ngành']==industry)]
        print(f'2. NHÃN THEO KHÍA CẠNH — {split.upper()} / {industry}')
        display(table.drop(columns=['Tập','Ngành']).reset_index(drop=True))

print('3. CHI TIẾT THEO NGUỒN — TRAIN (chỉ hiển thị khía cạnh có nhãn)')
display(source_df[(source_df['Tập']=='train')&(source_df['Có nhãn']>0)].reset_index(drop=True))

# Mốc <100 chỉ giúp tìm lớp ít mẫu, không phải tiêu chuẩn chất lượng mô hình.
rare = []
for row in industry_counts:
    if row['Tập']!='train' or row['Có nhãn']==0:
        continue
    for label in LABEL_VI[1:]:
        number = row[label]
        if number < 100:
            rare.append({'Ngành':row['Ngành'],'Khía cạnh':row['Khía cạnh'],
                         'Nhãn':label,'Số mẫu':number,
                         'Ghi chú':'Chưa có mẫu' if number==0 else 'Ít hơn 100 mẫu'})
print('4. LỚP CẢM XÚC ÍT MẪU TRONG TRAIN')
rare_df = pd.DataFrame(rare, columns=['Ngành','Khía cạnh','Nhãn','Số mẫu','Ghi chú'])
display(rare_df.sort_values('Số mẫu').reset_index(drop=True))

for name, table in [('review_counts.csv',overview_df),
                    ('label_counts_by_industry.csv',industry_df),
                    ('label_counts_by_source.csv',source_df),
                    ('rare_train_labels.csv',rare_df)]:
    table.to_csv(BASE/name,index=False,encoding='utf-8-sig')
print('Đã lưu 4 bảng CSV tại:',BASE)
print('Chỉ thống kê; chưa nhân bản, cân bằng hay thay đổi split/dữ liệu.')
"""),
        md('Trước khi khóa snapshot mới, mở `prepared/public_v2_grouped/split_report.json` và '
           '`group_membership.jsonl` trên Drive. Rà nhóm quá lớn, mẫu trong nhóm và các nhãn ít mẫu. '
           'Ghép nhóm dùng Jaccard bigram >=0,85, không bảo đảm nhận diện bản diễn đạt lại khác từ. '
           'Chưa biết lineage tăng cường nên không gọi đây là test thực tế chuẩn. '
           'Nếu cần sửa nhóm/dữ liệu, tạo phiên bản candidate mới và cập nhật provenance thay vì sửa âm thầm. '
           'Không chỉnh test dựa trên điểm mô hình.'),
        code("""AUDIT_REVIEWED = False  # True sau khi rà dữ liệu; không cần đổi nếu đã có snapshot.
if not PUBLIC.exists():
    if not AUDIT_REVIEWED:
        raise RuntimeError('Rà split_report.json và group_membership.jsonl rồi đặt AUDIT_REVIEWED=True.')
    print(freeze(parts, PUBLIC, {'input_provenance':json.loads((CANDIDATE/'input_provenance.json').read_text(encoding='utf-8')),
          'fashionreviews':'grouped_internal_80_10_10', 'split_report':report,
          'missing_label':IGNORE, 'audit_reviewed':True,
          'evaluation_status':'internal_public_holdout_provenance_unverified',
          'must_train_from_base':True}))
else:
    print('Dữ liệu sẵn sàng cho notebook 02.')
""")])

    notebook('02_Train_BamiBERT.ipynb', '02 — Train BamiBERT ABSA', [
        md('**Bật GPU trên Colab trước khi chạy.** Mặc định một run: loss cân bằng riêng từng nguồn/khía cạnh/lớp; tối đa 8 epoch; '
           'dừng sớm khi validation không cải thiện 2 epoch. Lưu checkpoint tốt nhất lên Drive. '
           'Batch vật lý 4, tích lũy gradient 4 lần thành batch hiệu dụng 16. '
           'AMP và gradient checkpointing giảm nhu cầu bộ nhớ GPU. '
           'Model `Qualcomm-AI-Research/BamiBERT` nhận văn bản thô, không dùng underthesea. '
           'Mỗi epoch lấy số lượt mẫu bằng kích thước train, cân bằng ba nguồn có hoàn lại; không bảo đảm duyệt hết từng review. '
           'Trọng số lớp chỉ tính từ train, riêng mỗi nguồn để nhãn giá son môi không bị che bởi giá thời trang; tăng tối đa 3 lần tương đối so với lớp đông nhất. '
           'Đo đầy đủ độ dài token trên train/validation trước khi chốt 256/384/512; không đọc test. '
           'Đây là train lại từ BamiBERT gốc trên snapshot v2, không phải tiếp tục optimizer/checkpoint cũ hay domain adaptation. '
           'Không bảo đảm tăng F1. Chọn bằng validation; test công khai đã xem nên cần tập mới độc lập cho kết luận cuối.'),
        md('### Xem dữ liệu trước khi train\n\nÔ này chạy bằng CPU, chưa tải model và chưa train. '
           'Hiển thị số review thực theo tập/ngành/nguồn, phân bố 13 khía cạnh và mẫu review đầy đủ kèm nhãn. '
           '`0 = không đề cập`, `1 = tiêu cực`, `2 = trung lập`, `3 = tích cực`; '
           '`-100 = chưa biết/không có nhãn, được bỏ qua khi train`, không phải trung lập. '
           'Các số đếm là dữ liệu gốc của snapshot trước sampler/weighted loss. Chỉ xem train/validation; test để notebook 03 đánh giá.'),
        code("""# Chỉnh bộ lọc rồi chạy lại riêng ô này để xem các mẫu khác.
PREVIEW_SPLIT = 'train'  # 'train' hoặc 'validation'
PREVIEW_SOURCE = None  # None = mọi nguồn; 'fashionreviews', 'vicloabsa', 'lipstick'
PREVIEW_ASPECT = None  # None = mọi khía cạnh; ví dụ 'packing', 'price', 'fabric'
PREVIEW_LABEL = None  # None = mọi nhãn; hoặc -100 / 0 / 1 / 2 / 3; cần chọn ASPECT.
PREVIEW_PER_SOURCE = 3
PREVIEW_SEED = 42  # Đổi seed để xem các review khác, không đổi seed train.

import random
from collections import Counter
import pandas as pd
from IPython.display import display
from ai.workflow_data import verify_snapshot, read_jsonl
from ai.combined_data import ASPECT_NAMES, CLASSES, IGNORE
verify_snapshot(PUBLIC)
preview_parts = {s:read_jsonl(PUBLIC/f'{s}.jsonl') for s in ('train','validation')}
overview = []
label_overview = []
for split, rows in preview_parts.items():
    for industry, source in sorted({(r['industry'],r['source']) for r in rows}):
        subset = [r for r in rows if r['industry']==industry and r['source']==source]
        overview.append(dict(split=split, industry=industry, source=source, reviews=len(subset)))
        for i, aspect in enumerate(ASPECT_NAMES):
            counts = Counter(r['labels'][i] for r in subset)
            label_overview.append(dict(split=split, industry=industry, source=source, aspect=aspect,
                unknown=counts[IGNORE], known=sum(counts[y] for y in range(4)),
                **{CLASSES[y]:counts[y] for y in range(4)}))
overview_df = pd.DataFrame(overview)
labels_preview_df = pd.DataFrame(label_overview)
print('SNAPSHOT:',PUBLIC)
print('TỔNG REVIEW:',{s:len(rows) for s,rows in preview_parts.items()})
display(overview_df)
print('PHÂN BỐ NHÃN THEO NGUỒN / KHÍA CẠNH (unknown bỏ qua khi train):')
with pd.option_context('display.max_rows',None,'display.max_columns',None):
    display(labels_preview_df)
print('CÁC LỚP CẢM XÚC TRAIN DƯỚI 100 MẪU (kể cả 0 nếu khía cạnh có nhãn):')
rare_preview = []
for item in label_overview:
    if item['split']=='train' and item['known']:
        for name in CLASSES[1:]:
            if item[name]<100:
                rare_preview.append({k:item[k] for k in ('source','aspect')} |
                                    {'class':name,'count':item[name]})
display(pd.DataFrame(rare_preview,columns=['source','aspect','class','count']))

if PREVIEW_SPLIT not in preview_parts:
    raise ValueError('Chỉ xem train hoặc validation ở notebook 02.')
if PREVIEW_ASPECT is not None and PREVIEW_ASPECT not in ASPECT_NAMES:
    raise ValueError(f'Khía cạnh hợp lệ: {ASPECT_NAMES}')
if PREVIEW_LABEL is not None and (PREVIEW_ASPECT is None or PREVIEW_LABEL not in (-100,0,1,2,3)):
    raise ValueError('Chọn PREVIEW_ASPECT và nhãn hợp lệ trước khi lọc nhãn.')
if type(PREVIEW_PER_SOURCE) is not int or PREVIEW_PER_SOURCE<1:
    raise ValueError('PREVIEW_PER_SOURCE phải là số nguyên dương.')
filtered = [r for r in preview_parts[PREVIEW_SPLIT]
            if PREVIEW_SOURCE is None or r['source']==PREVIEW_SOURCE]
if PREVIEW_LABEL is not None:
    index = ASPECT_NAMES.index(PREVIEW_ASPECT)
    filtered = [r for r in filtered if r['labels'][index]==PREVIEW_LABEL]
preview_rng = random.Random(PREVIEW_SEED)
samples = []
for source in sorted({r['source'] for r in filtered}):
    candidates = [r for r in filtered if r['source']==source]
    for r in preview_rng.sample(candidates,min(PREVIEW_PER_SOURCE,len(candidates))):
        decoded = {a:('unknown (-100)' if y==IGNORE else f'{CLASSES[y]} ({y})')
                   for a,y in zip(ASPECT_NAMES,r['labels'])
                   if PREVIEW_ASPECT is None or a==PREVIEW_ASPECT}
        samples.append(dict(id=r['id'],industry=r['industry'],source=source,text=r['text'],**decoded))
print('MẪU REVIEW:',len(samples),'| số review khớp bộ lọc:',len(filtered))
if samples:
    with pd.option_context('display.max_colwidth',None,'display.max_columns',None,
                           'display.max_rows',None):
        display(pd.DataFrame(samples))
else:
    print('Không có review khớp. Đổi bộ lọc; không tự bổ sung nhãn.')
overview_df.to_csv(BASE/'preview_review_counts.csv',index=False,encoding='utf-8-sig')
labels_preview_df.to_csv(BASE/'preview_label_counts.csv',index=False,encoding='utf-8-sig')
del preview_parts, filtered
"""),
        md('### Cấu hình một run\n\nĐộ dài tự chọn theo ngân sách cắt tối đa 1% ở **từng nguồn của từng split**. '
           'Đây là quy tắc thực dụng về độ phủ, không chứng minh cấu hình tối ưu F1. '
           'Giữ batch hiệu dụng 16; nếu chọn trên 256 token thì giảm batch vật lý xuống 2. '
           'Có thể ghi đè MAX_LENGTH_OVERRIDE sau khi đọc báo cáo; không tự nhảy lên 2.048 token.'),
        code("""LENGTH_CANDIDATES = (256, 384, 512)
MAX_TRUNCATED_PCT = 1.0
MAX_LENGTH_OVERRIDE = None  # None = tự chọn; hoặc 256 / 384 / 512.
LEARNING_RATE = 2e-5
EPOCHS = 8
PATIENCE = 2
EFFECTIVE_BATCH_SIZE = 16
BATCH_SIZE_OVERRIDE = None  # None = 4 nếu <=256 token, còn lại 2; OOM có thể đặt 1.
WEIGHT_DECAY = 0.01
WARMUP_RATIO = 0.10
MAX_GRAD_NORM = 1.0
GRADIENT_CHECKPOINTING = True
SEED = 42
RUN_CLASS_BALANCE_COMPARISON = False
RUN_EXTRA_LR = False
"""),
        code("""import time, gc, torch
verify_snapshot(PUBLIC)
if not SMOKE and not torch.cuda.is_available():
    raise RuntimeError('Chọn GPU trong cài đặt runtime Colab rồi chạy lại.')
if torch.cuda.is_available():
    print('GPU:', torch.cuda.get_device_name(0))
    print('VRAM (GB):',round(torch.cuda.get_device_properties(0).total_memory/1024**3,2))
    probe = torch.randn(16,16,device='cuda')
    _ = probe @ probe
    del probe
import importlib.metadata
print({p:importlib.metadata.version(p) for p in ('torch','transformers','scikit-learn')})
from transformers import AutoTokenizer
probe_tokenizer = AutoTokenizer.from_pretrained(MODEL_ID, use_fast=True)
raw_text = 'Chất vải mềm nhưng kích cỡ hơi nhỏ.'
print('Model:', MODEL_ID, '| Đầu vào văn bản thô:', raw_text)
print('Token IDs:', probe_tokenizer(raw_text)['input_ids'])
"""),
        md('### Đo độ dài trước khi train\n\nTokenize toàn bộ train/validation với văn bản thô, '
           '**không cắt, không padding**, có tính token đặc biệt như khi train. '
           'Bảng gồm P50/P90/P95/P99 và số lượng/tỷ lệ bị cắt tại 256, 384, 512 token, tách nguồn/ngành. '
           'Nếu 512 vẫn vượt ngân sách ở một nguồn, notebook dừng trước khi train để bạn xem báo cáo.'),
        code("""TRAIN_CONFIG = None  # Xóa cấu hình cũ nếu ô audit mới dừng vì lỗi.
import pandas as pd
from IPython.display import display
from ai.token_audit import audit_lengths, recommend_length
length_parts = {s:read_jsonl(PUBLIC/f'{s}.jsonl') for s in ('train','validation')}
N_TRAIN = len(length_parts['train'])
def length_progress(split, done, total):
    if done % 12800 == 0 or done == total:
        print(f'Token audit {split}: {done:,}/{total:,}')
length_report = audit_lengths(length_parts, probe_tokenizer, LENGTH_CANDIDATES,
                             batch_size=256, progress=length_progress)
length_df = pd.DataFrame(length_report)
display(length_df)
length_df.to_csv(BASE/'token_length_audit.csv',index=False,encoding='utf-8-sig')
recommended, meets_budget = recommend_length(length_report, LENGTH_CANDIDATES, MAX_TRUNCATED_PCT)
MAX_LENGTH = recommended if MAX_LENGTH_OVERRIDE is None else MAX_LENGTH_OVERRIDE
if MAX_LENGTH not in LENGTH_CANDIDATES:
    raise ValueError('MAX_LENGTH_OVERRIDE phải thuộc LENGTH_CANDIDATES đã đo.')
from transformers import AutoConfig
encoder_config = AutoConfig.from_pretrained(MODEL_ID)
context_limit = min(probe_tokenizer.model_max_length,
                    getattr(encoder_config,'max_position_embeddings',probe_tokenizer.model_max_length))
if MAX_LENGTH > context_limit:
    raise ValueError(f'Độ dài {MAX_LENGTH} vượt giới hạn khai báo của model/tokenizer: {context_limit}.')
length_decision = {'model':MODEL_ID, 'snapshot_manifest_sha256':digest(PUBLIC/'manifest.json'),
                  'scope':'full_train_validation_only', 'includes_special_tokens':True,
                  'tokenizer_commit':probe_tokenizer.init_kwargs.get('_commit_hash'),
                  'max_truncated_pct_per_source_split':MAX_TRUNCATED_PCT,
                  'recommended_max_length':recommended,'budget_met':meets_budget,
                  'override':MAX_LENGTH_OVERRIDE,'selected_max_length':MAX_LENGTH,
                  'report':length_report}
write_json(BASE/'token_length_audit.json',length_decision)
if not meets_budget and MAX_LENGTH_OVERRIDE is None:
    raise RuntimeError('512 vẫn vượt ngân sách cắt. Xem CSV; nếu chấp nhận, đặt MAX_LENGTH_OVERRIDE rồi chạy lại ô này.')
selected_worst = max(r[f'truncated_pct_{MAX_LENGTH}'] for r in length_report if r['group_type']=='source')
print(f'Chọn {MAX_LENGTH} token; tỷ lệ cắt lớn nhất theo nguồn/split: {selected_worst:.3f}%.')
BATCH_SIZE = BATCH_SIZE_OVERRIDE if BATCH_SIZE_OVERRIDE is not None else (4 if MAX_LENGTH<=256 else 2)
if type(BATCH_SIZE) is not int or BATCH_SIZE<1 or EFFECTIVE_BATCH_SIZE % BATCH_SIZE:
    raise ValueError('Batch vật lý phải là số nguyên dương và chia hết batch hiệu dụng.')
ACCUMULATION_STEPS = EFFECTIVE_BATCH_SIZE // BATCH_SIZE
TRAIN_CONFIG = dict(epochs=EPOCHS, batch_size=BATCH_SIZE,
    gradient_accumulation_steps=ACCUMULATION_STEPS, gradient_checkpointing=GRADIENT_CHECKPOINTING,
    max_length=MAX_LENGTH, epoch_samples=N_TRAIN, seed=SEED, patience=PATIENCE,
    model_name=MODEL_ID, weight_decay=WEIGHT_DECAY, warmup_ratio=WARMUP_RATIO,
    max_grad_norm=MAX_GRAD_NORM)
print('Cấu hình thực tế:',TRAIN_CONFIG,'| LR:',LEARNING_RATE)
write_json(BASE/'training_config_preview.json',dict(TRAIN_CONFIG,learning_rate=LEARNING_RATE))
del length_parts, probe_tokenizer, encoder_config
"""),
        code("""# Một run mặc định; không nhân file dữ liệu hay tăng lượt mẫu/epoch.
balance_modes = ['none', 'source_sqrt_capped'] if RUN_CLASS_BALANCE_COMPARISON else ['source_sqrt_capped']
learning_rates = list(dict.fromkeys([LEARNING_RATE, 1e-5])) if RUN_EXTRA_LR else [LEARNING_RATE]
from ai.train_absa import source_aspect_class_weights
train_rows_for_plan = read_jsonl(PUBLIC/'train.jsonl')
planned_weights = source_aspect_class_weights(train_rows_for_plan)
plan = []
for source, weights in planned_weights.items():
    rows = [r for r in train_rows_for_plan if r['source']==source]
    for i, aspect in enumerate(ASPECT_NAMES):
        counts = Counter(r['labels'][i] for r in rows)
        if not any(counts[y] for y in range(4)):
            continue
        for y, label in enumerate(CLASSES):
            plan.append({'source':source,'aspect':aspect,'class':label,
                         'train_count':counts[y], 'loss_weight':float(weights[i,y])})
import pandas as pd
from IPython.display import display
plan_df = pd.DataFrame(plan)
print('Trọng số dùng trong run đầy đủ, chỉ tính từ train:')
display(plan_df)
print('Không tự tạo thêm nhãn/mẫu; -100 vẫn bỏ qua. Validation/test không cân bằng.')
print('Số run:',len(learning_rates)*len(balance_modes))
print('Số lượt mẫu/epoch:',N_TRAIN,'| tối đa',EPOCHS,'epoch; patience',PATIENCE,'; thời gian phụ thuộc GPU.')
plan_df.to_csv(BASE/'training_balance_plan.csv',index=False,encoding='utf-8-sig')
del train_rows_for_plan, planned_weights
validation_warnings = []
validation_rows = read_jsonl(PUBLIC/'validation.jsonl')
for source in sorted({r['source'] for r in validation_rows}):
    rows = [r for r in validation_rows if r['source']==source]
    for i,aspect in enumerate(ASPECT_NAMES):
        counts = Counter(r['labels'][i] for r in rows)
        if not sum(counts[y] for y in range(4)):
            continue
        for y in (1,2,3):
            if counts[y]<5:
                validation_warnings.append({'source':source,'aspect':aspect,
                                            'class':CLASSES[y],'validation_count':counts[y]})
if validation_warnings:
    print('Lớp validation ít hơn 5 mẫu: metric dễ dao động; không tự nhân bản/bù nhãn.')
    display(pd.DataFrame(validation_warnings))
del validation_rows
"""),
        md('### Chạy train thật\n\nChỉ chạy ô này sau khi xem báo cáo độ dài và cấu hình phía trên. '
           'Độ dài lớn hơn có thể tốn thêm thời gian; batch hiệu dụng vẫn giữ nguyên. '
           'Báo cáo độ dài và cấu hình được sao chép vào từng run để truy vết.'),
        code("""if TRAIN_CONFIG is None:
    raise RuntimeError('Chạy thành công ô audit và chốt cấu hình trước khi train.')
from uuid import uuid4
SESSION = time.strftime('%Y%m%d_%H%M%S')+'_'+uuid4().hex[:6]
results = []
from itertools import product
for lr, balance in product(learning_rates, balance_modes):
    checkpoint = RUNS/f'bamibert_{balance}_lr{lr:g}_{SESSION}'
    model, tokenizer, config, val = train_encoder(
        PUBLIC, checkpoint, smoke=SMOKE, learning_rate=lr,
        class_balance=balance, **TRAIN_CONFIG)
    write_json(checkpoint/'token_length_audit.json',length_decision)
    results.append({'checkpoint':str(checkpoint), 'learning_rate':lr, 'class_balance':balance,
                    'validation_score':domain_score(val), 'smoke':SMOKE})
    write_json(RUNS/f'selection_{SESSION}.json', results)
    del model, tokenizer
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
best = select_encoder_run(RUNS, PUBLIC, smoke=SMOKE, model_name=MODEL_ID)
write_json(RUNS/'selected_model.json', best)
print('Checkpoint được chọn bằng validation:', best)
"""),
        md('Chạy lại cell train sẽ tạo run mới, không tiếp tục optimizer cũ. '
           'Nếu Colab ngắt giữa chừng, checkpoint tốt nhất đã lưu có thể dùng lại, nhưng chưa hỗ trợ resume training chính xác. '
           'Không lấy test để quyết định learning rate. Cấu hình trên là điểm bắt đầu; không bảo đảm một mức F1 cụ thể.')])

    notebook('03_Evaluate_and_Export.ipynb', '03 — Đánh giá và xuất model', [
        md('Chạy sau khi đã chọn model bằng validation. Notebook tự nạp checkpoint, '
           'không train lại. Điểm public test chưa thay thế test shop thật do nhóm gán tay.'),
        code("""# True: cho phép nạp best checkpoint hoàn chỉnh của run bị ngắt.
ALLOW_PARTIAL_RECOVERY = False
selection = select_encoder_run(RUNS, PUBLIC, smoke=SMOKE, allow_partial=ALLOW_PARTIAL_RECOVERY, model_name=MODEL_ID)
write_json(RUNS/'selected_model.json', selection)
CHECKPOINT = Path(selection['checkpoint'])
print('Run đã train xong:', selection['training_complete'])
EVAL = CHECKPOINT/'evaluations/public_test'
if EVAL.exists():
    metrics = json.loads((EVAL/'metrics.json').read_text(encoding='utf-8'))
else:
    metrics = evaluate(CHECKPOINT, PUBLIC, tag='public_test', allow_smoke=SMOKE)
print('Checkpoint:', CHECKPOINT)
print('Mean domain macro-F1:', domain_score(metrics))
for industry in ('fashion','beauty'):
    print(industry, metrics[industry]['mean_aspect_joint_f1'])
write_json(CHECKPOINT/'errors.json', error_rows(EVAL))
print('Chi tiết metric:', EVAL/'metrics.json')
"""),
        code("""import csv
import numpy as np
import matplotlib.pyplot as plt
from sklearn.metrics import ConfusionMatrixDisplay
table = []
for industry in ('fashion','beauty'):
    for aspect, info in metrics[industry]['aspects'].items():
        d = info['joint_four_classes']
        if d['support']:
            table.append({'industry':industry,'aspect':aspect, 'support':d['support'],
                          'accuracy':d['accuracy'], 'precision_macro':d['precision_macro'],
                          'recall_macro':d['recall_macro'], 'f1_macro':d['f1_macro']})
with (CHECKPOINT/'test_aspect_metrics.csv').open('w',encoding='utf-8-sig',newline='') as stream:
    writer = csv.DictWriter(stream, fieldnames=list(table[0]))
    writer.writeheader()
    writer.writerows(table)
for row in table:
    print(row)
fig, ax = plt.subplots(figsize=(10,5))
ax.barh([r['industry']+'/'+r['aspect'] for r in table], [r['f1_macro'] for r in table])
ax.set_xlim(0,1)
ax.set_xlabel('Joint macro-F1 (4 classes)')
ax.set_title('SMOKE: technical check only' if SMOKE else 'Public test per aspect')
fig.tight_layout()
fig.savefig(CHECKPOINT/'test_aspects.png',dpi=200)
plt.show()
# Đổi hai giá trị này để xem khía cạnh khác.
DOMAIN, ASPECT = 'fashion', 'fabric'
d = metrics[DOMAIN]['aspects'][ASPECT]['joint_four_classes']
if d['support']:
    fig, ax = plt.subplots(figsize=(6,5))
    ConfusionMatrixDisplay(np.asarray(d['confusion_matrix']),
        display_labels=[CLASSES[i] for i in d['confusion_matrix_labels']]).plot(
            ax=ax,xticks_rotation=30,colorbar=False)
    fig.tight_layout()
    fig.savefig(CHECKPOINT/f'{DOMAIN}_{ASPECT}_confusion.png',dpi=200)
    plt.show()
"""),
        code("""# Biểu đồ quá trình train theo từng epoch.
root_config = json.loads((CHECKPOINT/'config.json').read_text(encoding='utf-8')) if (CHECKPOINT/'config.json').exists() else {}
history = root_config.get('history',[])
if history:
    fig, axes = plt.subplots(1,2,figsize=(10,3))
    axes[0].plot([h['epoch'] for h in history],[h['train_loss'] for h in history],marker='o')
    axes[1].plot([h['epoch'] for h in history],
                 [h['validation_balanced_domain_score'] for h in history],marker='o')
    axes[0].set_title('Train loss')
    axes[1].set_title('Validation mean domain macro-F1')
    for ax in axes:
        ax.set_xlabel('Epoch')
    fig.tight_layout()
    fig.savefig(CHECKPOINT/'training_history.png',dpi=200)
    plt.show()
"""),
        code("""model, tokenizer, config = load_encoder(CHECKPOINT)
assert config['model'] == MODEL_ID and config['word_segmenter'] == 'none'
from ai.train_absa import infer_review
print(infer_review('Vải mềm nhưng size hơi nhỏ, giao hàng nhanh.',
                   'fashion', model, tokenizer, config['max_length']))
# Câu trên chỉ là demo, không đưa vào tập test để tính điểm.
import shutil
(BASE/'exports').mkdir(parents=True, exist_ok=True)
# Chỉ đóng gói best checkpoint, không gom tất cả epoch vào ZIP.
from ai.train_absa import checkpoint_dir
selected = checkpoint_dir(CHECKPOINT)
write_json(selected/'model_card.json', {'aspects':ASPECT_NAMES,'classes':CLASSES,
    'model':config['model'],'word_segmenter':config['word_segmenter'],'max_length':config['max_length'],
    'smoke':SMOKE,'training_complete':selection['training_complete'],
    'best_epoch':selection['best_epoch'], 'validation_score':selection['validation_score'],
    'test_metrics':metrics,'limitations':['beauty primarily lipstick',
        'FashionReviews internal holdout has unverified augmentation lineage',
        'lexical grouping does not exclude all semantic paraphrase leakage',
        'public source annotation guidelines differ','softmax probabilities uncalibrated',
        'not a spam detector']})
shutil.copy2(CHECKPOINT/'run.json',selected/'run.json')
archive = shutil.make_archive(str(BASE/'exports'/CHECKPOINT.name), 'zip', selected)
print('File model:', archive)
print('File báo cáo/biểu đồ:', CHECKPOINT)
""")])
    print('Created 3 focused training notebooks:', OUT)


if __name__ == '__main__':
    main()
