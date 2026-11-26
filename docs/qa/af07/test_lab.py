import json, unittest
from lab import parse_tap, parse_markers, plan_metrics, sqlstate, CHECKS, as_owner, insert

class Gates(unittest.TestCase):
    def test_tap_pass(self): self.assertEqual(parse_tap('1..2\nok 1 - a\nok 2 - b',2),2)
    def test_tap_fail(self):
        with self.assertRaises(RuntimeError): parse_tap('1..2\nok 1\nnot ok 2',2)
    def test_tap_skip(self):
        with self.assertRaises(RuntimeError): parse_tap('1..1\nok 1 # SKIP reason',1)
    def test_tap_todo(self):
        with self.assertRaises(RuntimeError): parse_tap('1..1\nok 1 # TODO later',1)
    def test_tap_wrong_plan(self):
        with self.assertRaises(RuntimeError): parse_tap('1..2\nok 1',1)
    def test_tap_duplicate(self):
        with self.assertRaises(RuntimeError): parse_tap('1..2\nok 1\nok 1',2)
    def test_markers(self): self.assertEqual(parse_markers('\n'.join('AF07:'+c for c in CHECKS)),CHECKS)
    def test_missing_marker(self):
        with self.assertRaises(RuntimeError): parse_markers('AF07:'+CHECKS[0])
    def test_state(self): self.assertEqual(sqlstate('ERROR:  23505: private message'),'23505')
    def test_unknown_state(self): self.assertEqual(sqlstate('some private message'),'UNKNOWN')
    def plan(self): return [{'Plan':{'Node Type':'Limit','Actual Rows':20,'Actual Loops':1,'Shared Hit Blocks':5,'Plans':[{'Node Type':'Index Scan','Index Name':'example'}]},'Execution Time':0.25,'Planning Time':0.1}]
    def test_plan(self): self.assertEqual(plan_metrics(json.dumps(self.plan()),20)[0]['indexes'],['example'])
    def test_plan_wrong_rows(self):
        with self.assertRaises(RuntimeError): plan_metrics(json.dumps(self.plan()),19)
    def test_plan_nonfinite(self):
        p=self.plan(); p[0]['Execution Time']=float('nan')
        with self.assertRaises(RuntimeError): plan_metrics(json.dumps(p),20)
    def test_fixture_guard(self):
        with self.assertRaises(RuntimeError): insert(1)
    def test_owner_uuid(self): self.assertRegex(as_owner(10001),r"[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}")

if __name__=='__main__': unittest.main(verbosity=2)
