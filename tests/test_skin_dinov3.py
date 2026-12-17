import unittest
from PIL import Image
import numpy as np

from skin_lab.dinov3 import letterbox


class DinoPreprocessingTests(unittest.TestCase):
    def test_letterbox_preserves_face_aspect_and_black_padding(self):
        image = Image.new('RGB', (100, 200), (255, 40, 80))
        result = np.array(letterbox(image))
        self.assertEqual(result.shape, (512, 512, 3))
        self.assertTrue((result[:, :128] == 0).all())
        self.assertTrue((result[:, 384:] == 0).all())
        self.assertTrue((result[:, 128:384] == [255, 40, 80]).all())

    def test_square_image_has_no_padding(self):
        result = np.array(letterbox(Image.new('RGB', (180, 180), 'white')))
        self.assertTrue((result == 255).all())


if __name__ == '__main__':
    unittest.main()
