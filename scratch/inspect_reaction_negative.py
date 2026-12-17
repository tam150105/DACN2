import json
rows = json.loads(open('scratch/audit_110_selected.json', encoding='utf-8').read())
rn = [r for r in rows if r['selection_stratum'] == 'reaction_negative']
for i, r in enumerate(rn):
    active = {k: v for k, v in r['current_labels'].items() if v != 'not_mentioned'}
    print(f"=== [{i+1}] ID: {r['id']} ===")
    print("Text:", r['content'])
    print("Current Labels:", active)
    print()
