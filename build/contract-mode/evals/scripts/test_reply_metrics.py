"""Test of reply_metrics.py on a small transcript."""

import unittest

import reply_metrics

TRANSCRIPT = """## Turn 1 · User

start

## Turn 1 · Agent

Mode: contract · specification · stage: proposals
Needed from you: 3 decisions.

- **1** · One · `1A` other
- **2** · Two

goal words here

### 1. One

### 2. Two

## Turn 2 · User

yes

## Turn 2 · Agent

Mode: contract · specification · stage: review

goal words here

Do you confirm?

## Turn 3 · User

yes

## Turn 3 · Agent

Mode: contract · decomposition · stage: approved
"""


class ReplyMetrics(unittest.TestCase):
    def test_counts_until_approval(self):
        got = reply_metrics.measure(TRANSCRIPT)
        self.assertEqual(got["numbers"], [[1, 2], []])
        self.assertEqual(got["answers"], 2)
        self.assertEqual(got["to_ask"], [7, 10])  # the status line; everything before the question
        self.assertEqual(got["to_all_decisions"][0], 23)  # the end of the digest, not the last heading
        self.assertEqual(got["repeated_pct"][1], round(100 * 3 / 13))


if __name__ == "__main__":
    unittest.main()
