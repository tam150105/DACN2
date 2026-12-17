import json,unittest
from ai.skincare_llm_spans_v3 import segments,convert,messages
from ai.skincare_llm_batch import ASPECTS
class TestSpans(unittest.TestCase):
 def row(self):return {'pilot_id':'x','content':'Đóng gói kĩ. Giá rẻ!\nDùng ổn.','labels':{a:('uncertain' if a=='price' else 'not_mentioned') for a in ASPECTS}}
 def payload(self):return {'id':'x','content_status':'review','content_reason':'Có mua dùng','cells':{'price':{'label':'positive','evidence_ids':[1],'reason':'Khen rẻ'}}}
 def test_roundtrip(self):
  text=self.row()['content'];self.assertEqual(''.join(s['text'] for s in segments(text)),text)
 def test_exact_slice(self):
  r=self.row();p,meta=convert(r,json.dumps(self.payload()));self.assertIn(p['cells']['price']['evidence'],r['content']);self.assertIn('Giá rẻ',p['cells']['price']['evidence'])
 def test_bad_span(self):
  o=self.payload();o['cells']['price']['evidence_ids']=[99]
  with self.assertRaises(ValueError):convert(self.row(),json.dumps(o))
 def test_absence_must_be_empty(self):
  o=self.payload();o['cells']['price']['label']='not_mentioned'
  with self.assertRaises(ValueError):convert(self.row(),json.dumps(o))
 def test_nonreview_mask(self):
  o=self.payload();o['content_status']='not_review';o['cells']['price'].update(label='uncertain',evidence_ids=[])
  p,meta=convert(self.row(),json.dumps(o));self.assertEqual(p['cells']['price']['label'],'uncertain')
  o['cells']['price']['label']='not_mentioned'
  with self.assertRaises(ValueError):convert(self.row(),json.dumps(o))
 def test_schema(self):
  self.assertEqual(set(json.loads(messages(self.row())[1]['content'])['response_template']['cells']),{'price'})
if __name__=='__main__':unittest.main()
