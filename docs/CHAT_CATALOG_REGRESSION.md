# Catalog retrieval regression — 12/10/2026

The initial newest-eight page contained only Petal Beauty products after multi-shop seeding. Gemini could answer without calling a tool and falsely conclude there were no clothes.

The controller now sends scope metadata without a biased initial product page. Gemini must call search_catalog on the first round (ANY, allowlisted search_catalog); subsequent rounds use AUTO. The adapter rejects a first-round answer without retrieval. Search and availability still enforce the selected shop scope, or all active shops for public chat. Sources list only retrieved products.

Instructions request industry/type filtering, in-stock recommendations, broader search after empty name results, and corrections to stale history. One result page is never evidence that an entire category is unavailable.

Validation: 32 unit tests and 13 MongoDB integration tests passed. A live Gemini test of “tôi muốn bạn tư vấn áo cho tôi” called search_catalog. The final browser test retrieved eight áo products across fashion shops and asked for occasion, style and budget; no Petal-only claim. Screenshot: artifacts/ui/chatbot-fashion-retrieval-fixed.png.
