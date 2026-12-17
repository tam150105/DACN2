import unittest
import numpy as np

from skin_lab.research import acne_probabilities, texture_map


class ResearchAdapterTests(unittest.TestCase):
    def test_lds_group_boundaries_and_branch_averaging(self):
        for cls_index, count_index, expected in [(0, 0, 0), (1, 5, 1), (3, 19, 1),
                                                  (4, 20, 2), (9, 49, 2), (10, 50, 3), (12, 64, 3)]:
            cls, counting = np.zeros(13), np.zeros(65)
            cls[cls_index] = 1
            counting[count_index] = 1
            result = acne_probabilities(cls, counting)
            self.assertEqual(result.argmax(), expected)
            self.assertAlmostEqual(result.sum(), 1)
        cls, counting = np.zeros(13), np.zeros(65)
        cls[0], counting[64] = 1, 1
        np.testing.assert_allclose(acne_probabilities(cls, counting), [0.5, 0, 0, 0.5])

    def test_texture_excludes_non_skin_and_does_not_wrap_negatives(self):
        rgb = np.full((64, 64, 3), 120, dtype=np.uint8)
        rgb[32, 32] = 255
        mask = np.zeros((64, 64), dtype=bool)
        mask[16:48, 16:48] = True
        texture = texture_map(rgb, mask)
        self.assertEqual(texture.dtype, np.uint8)
        self.assertTrue((texture[~mask] == 0).all())
        self.assertEqual(texture[32, 32], 0)


if __name__ == '__main__':
    unittest.main()
