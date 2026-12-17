"""Merge teacher/rule proposals without creating accepted or gold labels."""
import math

ASPECTS=['skincare_texture','skincare_effectiveness','skin_suitability','skin_reaction',
         'smell','price','packing','shipping']
CLASSES=['not_mentioned','negative','neutral','positive']


def merge_draft(row, probabilities, threshold=.90):
    if not 0<=threshold<=1:raise ValueError('Invalid review threshold')
    suggestions={};labels={};reasons=[]
    for aspect in ASPECTS:
        scores=probabilities[aspect]
        if len(scores)!=4 or any(not math.isfinite(float(x)) or not 0<=x<=1 for x in scores) or abs(sum(scores)-1)>.001:
            raise ValueError('Expected four probabilities summing to one')
        code=max(range(4),key=lambda i:scores[i]);value=CLASSES[code]
        suggestions[aspect]={'class':value,'score':float(scores[code]),'probabilities':list(scores)}
        weak=row['labels'][aspect]
        if weak=='uncertain':
            labels[aspect]='uncertain';reasons.append(aspect+':weak_rule_abstained')
        elif weak!=value:
            labels[aspect]='uncertain';reasons.append(aspect+':teacher_rule_disagreement')
        elif scores[code]<threshold:
            labels[aspect]='uncertain';reasons.append(aspect+':low_uncalibrated_teacher_score')
        else:labels[aspect]=value
    if row.get('content_qc_flags'):
        labels={a:'uncertain' for a in ASPECTS};reasons.append('content_qc_pending')
    return {**row,'weak_rule_labels':row['labels'],'labels':labels,'teacher_suggestions':suggestions,
        'review_reasons':reasons,'requires_review':True,'reviewed':False,'gold':False,
        'eligible_for_training':False,'status':'teacher_assisted_draft_requires_review',
        'label_origin':'teacher_and_rules_proposal_not_human_gold',
        'score_warning':'Softmax score is uncalibrated; agreement does not prove correctness.'}
