"""Resumable single-aspect label-token scoring. Proposals only, never training."""
import hashlib
import json
import time
from collections import Counter
from pathlib import Path

LABELS=['not_mentioned','negative','neutral','positive','uncertain']
MODEL_ID='Qwen/Qwen3-8B'
REVISION='b968826d9c46dd6066d109eabc6255188de91218'
PROTOCOL='single_aspect_fewshot_label_token_v1'


def digest(obj):
    return hashlib.sha256(json.dumps(obj,ensure_ascii=False,sort_keys=True).encode()).hexdigest()


def messages(row):
    guide=row['instructions'].splitlines()
    # Keep global instructions and only the requested aspect's definition.
    relevant=[line for line in guide if not any(line.startswith(a+':') for a in
        ('skincare_texture','skincare_effectiveness','skin_suitability','skin_reaction','smell','price','packing','shipping'))
        or line.startswith(row['aspect']+':')]
    relevant=[line for line in relevant if not line.startswith('Trả đúng JSON')]
    system='\n'.join(relevant)+'\nChỉ trả đúng MỘT chữ số: 0=not_mentioned, 1=negative, 2=neutral, 3=positive, 4=uncertain. Không giải thích. Nếu nội dung không phải review hoặc không rõ mục tiêu, chọn 4.'
    examples=[{'review':e['review'],'label_code':LABELS.index(e['label'])} for e in row.get('examples',[])]
    return [{'role':'system','content':system},{'role':'user','content':json.dumps(
        {'examples':examples,'aspect':row['aspect'],'review':row['review'],'answer_code':'?'},ensure_ascii=False)}]


class ChoiceScorer:
    def __init__(self):
        import torch
        from transformers import AutoTokenizer,AutoModelForCausalLM,BitsAndBytesConfig
        if not torch.cuda.is_available():
            raise RuntimeError('GPU required; no paid runtime purchase or CPU fallback')
        self.tok=AutoTokenizer.from_pretrained(MODEL_ID,revision=REVISION,padding_side='left')
        if self.tok.pad_token_id is None:self.tok.pad_token=self.tok.eos_token
        self.token_ids=[]
        for i in range(5):
            tokens=self.tok.encode(str(i),add_special_tokens=False)
            if len(tokens)!=1:raise ValueError('Label must be one token')
            self.token_ids.append(tokens[0])
        self.model=AutoModelForCausalLM.from_pretrained(MODEL_ID,revision=REVISION,device_map='auto',
            torch_dtype=torch.float16,quantization_config=BitsAndBytesConfig(load_in_4bit=True,
                bnb_4bit_quant_type='nf4',bnb_4bit_compute_dtype=torch.float16))
        self.model.eval()

    def __call__(self,rows):
        import torch
        from transformers import LogitsProcessor,LogitsProcessorList
        ids=self.token_ids
        class LabelOnly(LogitsProcessor):
            def __call__(self,input_ids,scores):
                masked=torch.full_like(scores,float('-inf'));masked[:,ids]=scores[:,ids];return masked
        prompts=[self.tok.apply_chat_template(messages(r),tokenize=False,add_generation_prompt=True,enable_thinking=False) for r in rows]
        inputs=self.tok(prompts,return_tensors='pt',padding=True,truncation=False)
        lengths=inputs['attention_mask'].sum(-1).tolist()
        if max(lengths)>6000:raise ValueError('Input too long; no silent truncation')
        inputs=inputs.to(self.model.device)
        with torch.inference_mode():
            output=self.model.generate(**inputs,max_new_tokens=1,do_sample=False,
                logits_processor=LogitsProcessorList([LabelOnly()]),return_dict_in_generate=True,
                output_scores=True,pad_token_id=self.tok.pad_token_id)
        probabilities=output.scores[0][:,ids].float().softmax(-1).cpu().tolist()
        return [{'proposal':LABELS[max(range(5),key=lambda j:p[j])],
                 'conditional_label_scores':p,'input_tokens':n} for p,n in zip(probabilities,lengths)]


def run(rows,output,scorer,batch_size=4):
    output=Path(output);output.mkdir(parents=True,exist_ok=True)
    keys=[(r['id'],r['aspect']) for r in rows]
    if len(set(keys))!=len(keys):raise ValueError('Repeated cells')
    contract={'protocol':PROTOCOL,'model':MODEL_ID,'revision':REVISION,'input_sha256':digest(rows),
              'prompt_sha256':digest([messages(r) for r in rows]),'batch_size':batch_size}
    cp=output/'contract.json'
    if cp.exists():
        if json.loads(cp.read_text())!=contract:raise ValueError('Changed resume contract')
    else:
        if any(output.iterdir()):raise ValueError('Unexpected existing output')
        cp.write_text(json.dumps(contract,indent=2))
    results=[];started=time.monotonic();inferred_cells=0;cached_cells=0
    for start in range(0,len(rows),batch_size):
        part=rows[start:start+batch_size];path=output/f'chunk_{start:06d}.json'
        if path.exists():
            saved=json.loads(path.read_text())
            if saved['input_sha256']!=digest(part) or saved['records_sha256']!=digest(saved['records']):
                raise ValueError('Corrupt resume chunk')
            records=saved['records']
            cached_cells+=len(records)
        else:
            proposals=scorer(part)
            inferred_cells+=len(part)
            if len(proposals)!=len(part):raise ValueError('Incomplete inference batch')
            records=[]
            for r,p in zip(part,proposals):
                if p['proposal'] not in LABELS:raise ValueError('Invalid choice')
                records.append({'id':r['id'],'aspect':r['aspect'],'text_hash':r['text_hash'],**p,
                                'label':'uncertain','inspection_code':-100,'reviewed':False,
                                'gold':False,'eligible_for_training':False,'requires_review':True})
            tmp=path.with_suffix('.tmp')
            tmp.write_text(json.dumps({'input_sha256':digest(part),'records':records,
                                      'records_sha256':digest(records)},ensure_ascii=False))
            tmp.replace(path)
        if [(r['id'],r['aspect'],r['text_hash']) for r in records]!=[(r['id'],r['aspect'],r['text_hash']) for r in part]:
            raise ValueError('Cached identity mismatch')
        results.extend(records)
        print('Choice drafts:',len(results),'/',len(rows),flush=True)
    (output/'proposals.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in results))
    summary={'processed_cells':len(results),'unique_reviews':len({r['id'] for r in results}),
             'distribution':dict(Counter(r['proposal'] for r in results)),
             'seconds_this_run':round(time.monotonic()-started,2),
             'inferred_cells_this_run':inferred_cells,'cached_cells_this_run':cached_cells,
             'training_started':False,'accepted_rows':0,
             'semantic_gate_passed':False,'warning':'Conditional scores are not calibrated accuracy. Choices have no generated evidence or rationale; review original text.'}
    (output/'summary.json').write_text(json.dumps(summary,indent=2))
    return summary
