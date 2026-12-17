import json
rows = json.loads(open('scratch/audit_110_selected.json', encoding='utf-8').read())

def inspect_group(group_name):
    items = [r for r in rows if r['selection_stratum'] == group_name]
    print(f"==================== GROUP: {group_name} ({len(items)} items) ====================")
    for i, r in enumerate(items):
        active = {k: v for k, v in r['current_labels'].items() if v != 'not_mentioned'}
        print(f"[{i+1}] ID: {r['id']}")
        print("  Text:", r['content'])
        print("  Labels:", active)
        print()

inspect_group('reaction_positive')
inspect_group('suitability_negative')
inspect_group('suitability_positive')
inspect_group('effectiveness_neutral')
inspect_group('rare_negative')
inspect_group('random')
