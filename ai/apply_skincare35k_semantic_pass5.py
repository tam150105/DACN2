"""Publish 400 additional full-text reads; never claim the whole pool is reviewed."""
from pathlib import Path
from ai.apply_skincare35k_semantic_pass4 import main

ROOT=Path(__file__).resolve().parents[1]

if __name__=='__main__':
    main(source=ROOT/'data/processed/skincare35000_semantic_review_v4_20261027',
         audit=ROOT/'artifacts/skincare35000_semantic_pass5_20261027',
         out=ROOT/'data/processed/skincare35000_semantic_review_v5_20261027',
         public=ROOT/'frontend/public/annotation/skincare35000-v5',revision=5,
         decision_files=tuple(f'decisions_{start:03d}_{start+99:03d}.json' for start in (1,101,201,301)),
         expected_rows=400)
