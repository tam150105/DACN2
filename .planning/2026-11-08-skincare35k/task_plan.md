# Task Plan: Expand skincare to 35k: 10650 candidate delta

## Goal
Leak-screen 10650 new review candidates and package resumable label proposals, preserving corrected parent and heldouts.

## Next Step
Package is ready; next stage is upload/run teacher inference and review remaining draft labels before accepting35000 train.

## Current Phase
Phase 5

## Phases

### Phase 1: Requirements & Discovery
- [x] Understand user intent
- [x] Identify constraints
- [x] Document in findings.md
- **Status:** complete

### Phase 2: Planning & Structure
- [x] Define approach
- [x] Create project structure
- **Status:** complete

### Phase 3: Implementation
- [x] Execute the plan
- [x] Write to files before executing
- **Status:** complete

### Phase 4: Testing & Verification
- [x] Verify requirements met
- [x] Document test results
- **Status:** complete

### Phase 5: Delivery
- [x] Review outputs
- [x] Deliver to user
- **Status:** complete

## Decisions Made
| Decision | Rationale |
|----------|-----------|

## Errors Encountered
| Error | Resolution |
|-------|------------|

## Scope 2026-11-08
Select 10650 leak-screened train-only candidates, preserve 24350 corrected skincare train, prepare provenance and resumable annotation package. No draft silently becomes training labels.
## Findings
Old 15216 includes 4566 accepted + 434 rejected from manual5000; actual reusable count must exclude all quarantines.
## Errors Encountered
No git repository: diff unavailable. batches.js absent: use datasets.mjs.

Near screening performance: restrict candidate reservoir to 10000 per product group; never restrict heldout protection. Cache repeated token-set queries.
