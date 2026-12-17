"""Serve real local ABSA predictions. No synthetic inference fallback."""
from contextlib import asynccontextmanager
from hashlib import sha256
from pathlib import Path
from threading import Lock
from time import perf_counter
from typing import Literal
import json
import logging
import os

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend' / 'dist'
ASPECT_LABELS = {
    'fabric':'Chất vải', 'fashion_style':'Kiểu dáng', 'fashion_design':'Thiết kế',
    'size_fit':'Size / form', 'price':'Giá', 'service_combined':'Dịch vụ shop',
    'general_product':'Đánh giá chung', 'lipstick_colour':'Màu son',
    'lipstick_texture':'Chất son', 'smell':'Mùi', 'staying_power':'Độ bám',
    'shipping':'Giao hàng', 'packing':'Đóng gói',
}


class ReviewInput(BaseModel):
    text: str = Field(min_length=1, max_length=5000)
    industry: Literal['fashion','beauty']


class AnalyzeInput(BaseModel):
    reviews: list[ReviewInput] = Field(min_length=1, max_length=100)


class Predictor:
    def __init__(self):
        self.ready = False
        self.message = 'Chưa có checkpoint. Xem hướng dẫn cài model trong README của Review Lab.'
        self.lock = Lock()
        self.model_info = None

    def load(self, folder):
        from ai.workflow_models import load_encoder
        from ai.train_absa import checkpoint_dir
        selected = checkpoint_dir(folder)
        config = json.loads((selected/'config.json').read_text(encoding='utf-8'))
        if config.get('model') != 'Qualcomm-AI-Research/BamiBERT' or config.get('word_segmenter') != 'none':
            raise ValueError('Cần checkpoint BamiBERT với word_segmenter=none.')
        if config.get('smoke'):
            raise ValueError('Không dùng model smoke để thử nghiệm thực tế.')
        self.model, self.tokenizer, self.config = load_encoder(selected)
        self.model_info = {
            'name':config['model'], 'max_length':config['max_length'],
            'checkpoint':selected.name,
            'id':sha256((selected/'classifier.pt').read_bytes() +
                        (selected/'config.json').read_bytes()).hexdigest()[:16],
            'device':str(next(self.model.parameters()).device),
            'probabilities_calibrated':False,
        }
        self.ready = True
        self.message = 'Model sẵn sàng.'

    def analyze(self, review):
        from ai.train_absa import infer_review
        with self.lock:
            started = perf_counter()
            # Count including special tokens, matching the training contract.
            n_tokens = len(self.tokenizer(review.text, truncation=False,
                                          add_special_tokens=True)['input_ids'])
            predictions = infer_review(review.text, review.industry, self.model,
                                       self.tokenizer, self.config['max_length'])
        return dict(text=review.text, industry=review.industry, predictions=predictions,
                    token_count=n_tokens, truncated=n_tokens>self.config['max_length'],
                    elapsed_ms=round((perf_counter()-started)*1000), model=self.model_info)


def create_app(predictor=None):
    service = predictor if predictor is not None else Predictor()

    @asynccontextmanager
    async def lifespan(app):
        if predictor is None:
            default_folder = ROOT/'models'/'bamibert'
            if not default_folder.exists() and (ROOT/'bamibert_source_sqrt_capped').exists():
                default_folder = ROOT/'bamibert_source_sqrt_capped'
            folder = Path(os.environ.get('ABSA_MODEL_DIR', str(default_folder)))
            if folder.exists():
                try:
                    service.load(folder)
                except Exception:
                    logging.exception('Cannot load local ABSA checkpoint')
                    service.message = 'Không nạp được checkpoint. Kiểm tra cấu trúc file và log terminal.'
        yield

    app = FastAPI(title='Review Lab — BamiBERT ABSA', lifespan=lifespan)

    @app.get('/api/health')
    def health():
        return dict(ready=service.ready, message=service.message, model=service.model_info)

    @app.get('/api/taxonomy')
    def taxonomy():
        return dict(aspects=ASPECT_LABELS, classes=['not_mentioned','negative','neutral','positive'])

    @app.post('/api/analyze')
    def analyze(payload: AnalyzeInput):
        if any(not r.text.strip() for r in payload.reviews):
            raise HTTPException(422, 'Review không được chỉ chứa khoảng trắng.')
        if not service.ready:
            raise HTTPException(503, service.message)
        try:
            return {'results':[service.analyze(r) for r in payload.reviews]}
        except Exception:
            logging.exception('Inference failed')
            raise HTTPException(500, 'Phân tích thất bại. Kiểm tra log terminal hoặc thử review ngắn hơn.')

    if (DIST/'assets').is_dir():
        app.mount('/assets', StaticFiles(directory=DIST/'assets'), name='assets')

    @app.get('/')
    def home():
        if not (DIST/'index.html').is_file():
            raise HTTPException(503, 'Chưa build frontend. Chạy npm run build trong thư mục frontend.')
        return FileResponse(DIST/'index.html')

    return app


app = create_app()
