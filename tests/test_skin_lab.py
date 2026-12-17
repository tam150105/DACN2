import io
import unittest
import numpy as np
from PIL import Image
from skin_lab.core import decode_image, face_crop, face_regions, validate_landmarks, MAX_BYTES


class SkinInputTests(unittest.TestCase):
    def test_landmark_crop_tracks_face_and_keeps_region_coordinates_inside(self):
        points = np.full((478, 2), .5)
        points[10], points[152] = [.5, .2], [.5, .8]
        points[234], points[454] = [.3, .5], [.7, .5]
        points[[33, 133, 159, 145, 70, 105]] = [[.34,.42],[.44,.42],[.39,.4],[.39,.45],[.35,.36],[.43,.36]]
        points[[362, 263, 386, 374, 300, 334]] = [[.56,.42],[.66,.42],[.61,.4],[.61,.45],[.65,.36],[.57,.36]]
        image = Image.new('RGB', (1000, 1000), 'white')
        crop, box, _ = face_crop(image, landmarks=points)
        self.assertEqual(box, (286, 173, 714, 815))
        self.assertEqual(crop.size, (428, 642))
        regions = face_regions(image, points, box)
        self.assertEqual(len(regions), 3)
        for left, top, right, bottom in regions.values():
            self.assertTrue(0 <= left < right <= crop.width)
            self.assertTrue(0 <= top < bottom <= crop.height)

    def test_landmark_crop_rejects_bad_or_off_image_geometry(self):
        for points in ([[.5,.5]], np.full((478,2), float('nan')), np.full((478,2), 1.1)):
            with self.assertRaises(ValueError):
                validate_landmarks(points)
        with self.assertRaises(ValueError):
            face_crop(Image.new('RGB', (1000,1000)), landmarks=np.full((478,2), .5))

    def test_invalid_and_oversized_files_rejected(self):
        for raw in (b"", b"not an image", b"x" * (MAX_BYTES + 1)):
            with self.assertRaises(ValueError):
                decode_image(raw)

    def test_decodes_and_removes_alpha(self):
        stream = io.BytesIO()
        Image.new("RGBA", (320, 400), "white").save(stream, format="PNG")
        result = decode_image(stream.getvalue())
        self.assertEqual(result.mode, "RGB")
        self.assertEqual(result.size, (320, 400))

    def test_no_face_does_not_produce_health_prediction(self):
        with self.assertRaises(ValueError):
            face_crop(Image.new("RGB", (320, 320), "white"))

    def test_small_manual_crop_rejected_and_valid_crop_reports_quality(self):
        with self.assertRaises(ValueError):
            face_crop(Image.new("RGB", (100, 100)), True)
        crop, box, warnings = face_crop(Image.new("RGB", (320, 320)), True)
        self.assertEqual(box, (0, 0, 320, 320))
        self.assertEqual(crop.size, (320, 320))
        self.assertGreater(len(warnings), 0)


if __name__ == "__main__":
    unittest.main()
