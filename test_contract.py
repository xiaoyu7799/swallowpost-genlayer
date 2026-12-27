"""Exercise synthetic model responses offline. The host double does not emulate GenVM."""
import json
import sys
import unittest

from types import ModuleType, SimpleNamespace



class Return:
    def __init__(self, result):
        self.calldata = result


def consensus(leader, validator):
    proposed = leader()
    assert validator(Return(proposed))
    assert not validator(Return("null"))
    assert not validator(ValueError())
    return proposed


host = ModuleType("genlayer")
host.gl = SimpleNamespace(
    Contract=object,
    public=SimpleNamespace(view=lambda f: f, write=lambda f: f),
    vm=SimpleNamespace(UserError=ValueError, Return=Return, run_nondet_unsafe=consensus),
    nondet=SimpleNamespace(),
    message=SimpleNamespace(sender_address=SimpleNamespace()),
)
host.TreeMap = dict
host.u32 = int
sys.modules["genlayer"] = host
import contract as c


class Behavior(unittest.TestCase):
    def setUp(self):
        self.app = c.SwallowPost()
        self.app.archive = {}
        self.sign("a")

    def sign(self, name):
        host.gl.message.sender_address.as_hex = name

    def output(self, **fields):
        host.gl.nondet.exec_prompt = lambda *args, **kwargs: fields

    def record(self):
        return json.loads(self.app.inspect(1))

    def test_invalid_ballot(self):
        for value in [{}, {"x": True}, {"x": "yes", "extra": 1}]:
            self.output(**value)
            with self.assertRaises(ValueError):
                c.ballot("", {}, {"x": ["yes"]})

    def test_validator_divergence(self):
        values = iter([{"x": "yes"}, {"x": "no"}])
        host.gl.nondet.exec_prompt = lambda *args, **kwargs: next(values)
        with self.assertRaises(AssertionError):
            c.ballot("", {}, {"x": ["yes", "no"]})


    def test_incremental(self):
        self.app.post("Meet", "When?", "Where?")
        with self.assertRaises(ValueError):
            self.app.reply(1, 0, "noon")
        self.sign("b")
        self.output(first="DIRECT", second="ABSENT")
        self.app.reply(1, 0, "noon")
        self.assertEqual(self.record()["state"], "PARTIAL")
        with self.assertRaises(ValueError):
            self.app.reply(1, 0, "there")
        self.output(first="DIRECT", second="DIRECT")
        self.app.reply(1, 1, "one at home")
        self.assertEqual(self.record()["answers"], [0, 1])
        with self.assertRaises(ValueError):
            self.app.reply(1, 2, "never")

    def test_limit(self):
        self.app.post("Meet", "When?", "Where?")
        self.sign("b")
        self.output(first="INCOMPLETE", second="UNKNOWN")
        for i in range(12):
            self.app.reply(1, i, str(i))
        self.assertEqual(self.record()["state"], "EXPIRED")
        with self.assertRaises(ValueError):
            self.app.reply(1, 12, "later")

    def test_duplicate(self):
        with self.assertRaises(ValueError):
            self.app.post("Meet", "When?", " when? ")
