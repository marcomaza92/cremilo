import unittest
from naming import check, make, slug

TITLE = "fix(transactions): save the exchange rate"
BRANCH = "fix/CRE-93-save-the-exchange-rate"
PR = f"[CRE-93] {TITLE}"


class Naming(unittest.TestCase):
    def test_make_then_check_agrees(self):
        self.assertEqual(make("CRE-93", TITLE), (BRANCH, PR))
        self.assertEqual(check("CRE", BRANCH, PR), [])

    def test_slug_handles_accents_and_length(self):
        self.assertEqual(slug("Guardar cotización del dólar"), "guardar-cotizacion-del-dolar")
        self.assertLessEqual(len(slug("word " * 30)), 40)
        self.assertEqual(len(slug("x" * 90)), 40)

    def test_bad_input_is_refused(self):
        for ticket, title in [("93", TITLE), ("CRE-93", "Save the rate"), ("CRE-93", "fix: save the rate."),
                              ("CRE-93", "fix: DEV-01 save rate"),
                              ("CRE-93", "fix: dev-01 save rate"), ("CRE-93", "feat(ds-02): add card"), ("CRE-٩", TITLE), ("CRE-93", "fix: ¿?¡!")]:
            with self.subTest(title=title), self.assertRaises(ValueError):
                make(ticket, title)

    def test_check_catches_mistakes(self):
        for branch, pr in [("fix/save-rate", PR), (BRANCH, TITLE), ("fix/CRE-94-x", PR),
                           ("feat/CRE-93-x", PR), (BRANCH, f"[DED-93] {TITLE}"), ("claude/CRE-93-x", PR)]:
            with self.subTest(branch=branch, pr=pr):
                self.assertTrue(check("CRE", branch, pr))

    def test_promotion_pr_needs_no_ticket(self):
        self.assertEqual(check("CRE", "staging", "chore(release): promote staging"), [])
        self.assertTrue(check("CRE", "staging", "promote"))


if __name__ == "__main__":
    unittest.main()
