import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import profile_store as store


class PlanTest(unittest.TestCase):
    def setUp(self):
        self.plan = dict(revision=0, accounts=[dict(name='checking', type='cash')],
                         years={'2026': dict(gross=80000, rate=20, baseline=40000,
                                             goals=[12000], extras=[dict(name='travel', goal=2000)])},
                         months={'2026-12': dict(card=1000, bank=0, spent=[400],
                                                 balances=[5000], saved=[850])})

    def test_replace_and_stale_tab(self):
        with tempfile.TemporaryDirectory() as d, patch.object(store, 'folder', Path(d)), \
                patch.object(store, 'profile', Path(d) / 'plan.json'):
            self.assertTrue(store.save(self.plan))
            self.assertFalse(store.save({'revision': 0}))
            self.plan['months']['2026-12']['saved'][0] = 900
            self.assertTrue(store.save(self.plan))
            self.assertEqual(store.read()['months']['2026-12']['saved'], [900])
            self.assertTrue((Path(d) / 'previous.json').exists())

    def test_invalid_month(self):
        for key, value in [('spent', [2000]), ('balances', []), ('bank', -50)]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                entry = self.plan['months']['2026-12']
                store.validate(dict(self.plan, months={'2026-12': dict(entry, **{key: value})}))


if __name__ == '__main__':
    unittest.main()
