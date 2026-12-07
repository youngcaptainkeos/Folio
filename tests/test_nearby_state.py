import unittest

from nearby_state import EMPTY_STATE, merge_state, validate_state


class NearbyStateTest(unittest.TestCase):
    def test_concurrent_edits_deletions_and_position(self):
        old = {**EMPTY_STATE, "read": [1], "bookmarks": {"1": ["Original", ""], "3": ["Removed", ""]}}
        desktop = {**old, "position": 3, "read": [1, 2],
                   "bookmarks": {"1": ["Desktop", ""], "3": ["Removed", ""]}}
        mobile = {**old, "position": 2, "read": [1, 3], "bookmarks": {"1": ["Mobile", ""]}}
        merged, conflicts = merge_state(desktop, mobile, old)
        self.assertEqual(merged["position"], 3)
        self.assertEqual(merged["read"], [1, 2, 3])
        self.assertEqual(merged["bookmarks"], {"1": ["Desktop", ""]})
        self.assertEqual(conflicts, 2)
        self.assertEqual(merge_state(merged, merged, merged), (merged, 0))

    def test_validates_pages_and_diagram_captures(self):
        with self.assertRaises(ValueError):
            validate_state({**EMPTY_STATE, "read": [4]}, 3)
        with self.assertRaises(ValueError):
            validate_state({**EMPTY_STATE, "notes": {"new": {"id": "new", "page": 1, "image": "data"}}}, 3)
        image = "data:image/jpeg;base64,/9j/2Q=="
        clean = validate_state({**EMPTY_STATE, "notes": {"new": {"id": "new", "page": 1, "image": image}}}, 3)
        self.assertEqual(clean["notes"]["new"]["image"], image)
