import unittest
from fastapi.testclient import TestClient
from review_lab.api import create_app


class FakePredictor:
    """Test-only predictor; the running application never uses this fixture."""
    ready = True
    message = 'test'
    model_info = {'id':'test-only', 'name':'test-only'}

    def analyze(self, review):
        return {'text':review.text, 'industry':review.industry,
                'predictions':[{'aspect':'price','sentiment':'negative',
                                'model_probability_uncalibrated':0.6}],
                'token_count':5,'truncated':False,'elapsed_ms':1,'model':self.model_info}


class ReviewLabTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(create_app(FakePredictor()))

    def test_batch_preserves_industry_and_original_text(self):
        reviews=[{'text':'giá đắt','industry':'beauty'},
                 {'text':'<script>alert(1)</script>','industry':'fashion'}]
        response=self.client.post('/api/analyze',json={'reviews':reviews})
        self.assertEqual(response.status_code,200)
        result=response.json()['results']
        self.assertEqual([r['text'] for r in result],[r['text'] for r in reviews])
        self.assertEqual([r['industry'] for r in result],['beauty','fashion'])

    def test_invalid_input(self):
        for rows in ([],[{'text':'x','industry':'other'}],
                     [{'text':' '*3,'industry':'fashion'}],
                     [{'text':'x'*5001,'industry':'beauty'}],
                     [{'text':'x','industry':'beauty'}]*101):
            self.assertEqual(self.client.post('/api/analyze',json={'reviews':rows}).status_code,422)

    def test_missing_model_never_returns_fake_predictions(self):
        client=TestClient(create_app())
        self.assertFalse(client.get('/api/health').json()['ready'])
        response=client.post('/api/analyze',json={'reviews':[{'text':'giá rẻ','industry':'fashion'}]})
        self.assertEqual(response.status_code,503)
        self.assertNotIn('results',response.json())


if __name__=='__main__':
    unittest.main()
