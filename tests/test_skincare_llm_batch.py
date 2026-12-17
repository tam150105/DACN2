import json,tempfile,unittest
from pathlib import Path
from ai.skincare_llm_batch import validate,run,ASPECTS,messages
class Fake:
 revision='test'
 def __call__(self,rows):
  return [json.dumps({'id':r['pilot_id'],'cells':{'price':{'label':'positive','evidence':'rẻ','reason':'Khen giá'}}}) for r in rows]
class Test(unittest.TestCase):
 def row(self,n=0):return {'pilot_id':str(n),'content':'Giá rẻ','text_hash':'h','content_disposition':'candidate','labels':{a:('uncertain' if a=='price' else 'not_mentioned') for a in ASPECTS}}
 def test_dynamic_schema(self):
  r=self.row();r['labels']['smell']='uncertain'
  payload=json.loads(messages(r)[1]['content'])
  self.assertEqual(set(payload['response_template']['cells']),{'price','smell'})
  self.assertNotIn('aspect',payload['response_template']['cells'])
  self.assertEqual(payload['response_template']['id'],r['pilot_id'])
 def test_literal_aspect_rejected(self):
  r=self.row();obj=json.loads(Fake()([r])[0]);obj['cells']['aspect']=obj['cells'].pop('price')
  with self.assertRaises(ValueError):validate(r,json.dumps(obj))
 def test_evidence(self):
  r=self.row();o=json.loads(Fake()([r])[0]);o['cells']['price']['evidence']='bịa'
  with self.assertRaises(ValueError):validate(r,json.dumps(o))
 def test_extra_aspect(self):
  r=self.row();o=json.loads(Fake()([r])[0]);o['cells']['smell']=o['cells']['price']
  with self.assertRaises(ValueError):validate(r,json.dumps(o))
 def test_resume_and_preserve(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d);src=p/'s.jsonl';src.write_text('\n'.join(json.dumps(self.row(i)) for i in range(8)),encoding='utf-8');before=src.read_bytes()
   a=run(src,p/'out',Fake(),'fake',limit=4);b=run(src,p/'out',Fake(),'fake',limit=None)
   self.assertEqual(b['processed_rows'],8);self.assertEqual(before,src.read_bytes());self.assertEqual(b['accepted_rows'],0)
   r=json.loads((p/'out'/'proposals.jsonl').read_text().splitlines()[0]);self.assertFalse(r['eligible_for_training'])
   chunk=p/'out/chunks/000000.json';obj=json.loads(chunk.read_text());obj['records'][0]['id']='bad';chunk.write_text(json.dumps(obj))
   with self.assertRaises(ValueError):run(src,p/'out',Fake(),'fake',limit=None)
if __name__=='__main__':unittest.main()
