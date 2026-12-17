import unittest
from ai.skincare_reconcile_v4 import reconcile
from ai.skincare_llm_batch import ASPECTS
class Test(unittest.TestCase):
 def fixture(self):
  row={'pilot_id':'x','text_hash':'h','content':'Mùi nhẹ. Giá rẻ.','labels':{a:('uncertain' if a in ('smell','price') else 'not_mentioned') for a in ASPECTS}}
  v2={'id':'x','cells':{'smell':{'label':'neutral','evidence':'Mùi nhẹ','reason':'Mô tả mùi'},'price':{'label':'positive','evidence':'bịa','reason':'Rẻ'}}}
  v3={'id':'x','content_status':'not_review','cells':{'smell':{'label':'neutral','evidence_ids':[0],'reason':'Mô tả'},'price':{'label':'positive','evidence_ids':[1],'reason':'Rẻ'}}}
  return row,v2,v3
 def test_content_does_not_erase_valid_cell(self):
  r=reconcile(*self.fixture());self.assertEqual(r['labels']['smell'],'neutral');self.assertEqual(r['content_disposition'],'candidate_requires_review');self.assertFalse(r['eligible_for_training'])
 def test_bad_cell_does_not_erase_sibling(self):
  r=reconcile(*self.fixture());self.assertEqual(r['labels']['price'],'uncertain');self.assertEqual(r['labels']['smell'],'neutral')
 def test_conflict_mask(self):
  row,v2,v3=self.fixture();v3['cells']['smell']['label']='negative';self.assertEqual(reconcile(row,v2,v3)['labels']['smell'],'uncertain')
if __name__=='__main__':unittest.main()
