"""Ground truth adjudication for the 110 audited reviews."""
import json
from pathlib import Path
from collections import Counter, defaultdict

selected_110 = json.loads(Path("scratch/audit_110_selected.json").read_text(encoding="utf-8"))

# We will define a rule-based corrector incorporating the exact findings from manual review:
# 1. Negation handling for skin_reaction (k bị, không bị, ko còn, ít khi, chẳng bị...)
# 2. Curative handling for skin_reaction / effectiveness (giảm mụn, đỡ bong tróc, giảm mẫn đỏ, phục hồi...)
# 3. Substring fixes (không hợp lý, hợp lý -> not skin_suitability)
# 4. Shopee template boilerplate separation (Dành cho da: X, Phù hợp với loại da: X)
# 5. Aspect confusion (giao lâu -> shipping not price, spam detection)
# 6. Concession handling (tưởng khó thấm nhưng ko, thấm tốt -> positive texture)
