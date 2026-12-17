import unittest
from collections import Counter
from ai.prepare_skincare_5000 import take_diverse
from ai.prepare_skincare_v2_stage import NearIndex


class SkincareSelectionTests(unittest.TestCase):
    def test_near_duplicates_existing_texts_and_product_cap_share_state(self):
        near=NearIndex()
        from ai.prepare_skincare_pilot import tokens
        near.add(tokens('review da duoc giu trong train truoc'))
        rows=[{'item_id':'capped','content':'noi dung khac','text_hash':'capped','_rank':0},
              {'item_id':'p1','content':'review da duoc giu trong train truoc','text_hash':'old','_rank':1},
              {'item_id':'p2','content':'tham nhanh mem min de chiu sau khi boi','text_hash':'new','_rank':2},
              {'item_id':'p3','content':'THAM nhanh mem min de chiu sau khi boi','text_hash':'near','_rank':3},
              {'item_id':'p4','content':'khong hop da bi noi mun rat nhieu','text_hash':'other','_rank':4}]
        used=set();counts=Counter(capped=50)
        chosen=take_diverse(rows,2,used,counts,near)
        self.assertEqual({r['text_hash'] for r in chosen},{'new','other'})
        self.assertEqual(used,{'new','other'})
        self.assertEqual(take_diverse(rows,1,used,counts,near),[])

if __name__=='__main__':unittest.main()
