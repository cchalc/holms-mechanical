"""Offline tests for scripts/leak-scan.sh.

Run with `python3 -m unittest discover -s scripts -p 'test_*.py'` (wired into `just check`).
Each test copies the script into a fresh temporary git repository, writes one untracked file and
runs the scan there, so the real repository is never scanned. Credential-shaped strings are built
at runtime so this file itself never matches a pattern.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "leak-scan.sh"


def run_scan(content: str, files: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        subprocess.run(["git", "init", "-q", str(root)], check=True)
        (root / "scripts").mkdir()
        shutil.copy(SCRIPT, root / "scripts" / "leak-scan.sh")
        (root / "page.md").write_text(content + "\n")
        for name, text in (files or {}).items():
            (root / name).write_text(text + "\n")
        env = {k: v for k, v in os.environ.items() if k != "HM_LEAK_TERMS_REQUIRED"}
        return subprocess.run(
            ["bash", str(root / "scripts" / "leak-scan.sh")],
            capture_output=True,
            text=True,
            env=env,
        )


class FizzyTokenPattern(unittest.TestCase):
    def test_flags_a_fizzy_personal_access_token(self) -> None:
        token = "fizzy" + "_pat_" + "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0"
        result = run_scan(f"FIZZY_API_TOKEN={token}")
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn("possible credential", result.stdout)

    def test_flags_a_fizzy_token_with_dashes_or_underscores(self) -> None:
        token = "fizzy" + "_pat_" + "Ab3-de_fghijklmnopqrstuvwxyz0123"
        result = run_scan(f"FIZZY_API_TOKEN={token}")
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)


class SkKeyPattern(unittest.TestCase):
    def test_flags_a_key_shaped_token(self) -> None:
        key = "s" + "k-" + "A1b2C3d4E5f6G7h8I9j0K1l2"
        result = run_scan(f"OPENAI_API_KEY={key}")
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn("possible credential", result.stdout)

    def test_flags_a_key_at_the_start_of_a_line(self) -> None:
        key = "s" + "k-ant-" + "A1b2C3d4E5f6G7h8I9j0K1l2"
        result = run_scan(key)
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)

    def test_ignores_sk_inside_a_hyphenated_word(self) -> None:
        # "eye-mask-buyer-..." contains "sk-" after a letter: prose, not a key.
        phrase = "eye-mas" + "k-buyer-becomes-Premium-subscriber"
        result = run_scan(f"The {phrase} path is hinted in the deck.")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_ignores_risk_and_desk_compounds(self) -> None:
        text = "a ris" + "k-assessment-framework-for-shops and a des" + "k-booking-workflow-for-fleets"
        result = run_scan(text)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()


# A private term that is also a substring of a public npm scope. Built at runtime so this file
# never contains it.
TERM = "isa" + "ac"
SCOPE = "@" + TERM + "s/"


def terms(lock: str | None = None) -> dict[str, str]:
    """The private term list (gitignored, as in the real repo) and an optional lockfile."""
    files = {".gitignore": ".leak-terms.local", ".leak-terms.local": TERM}
    if lock is not None:
        files["pnpm-lock.yaml"] = lock
    return files


class PublicLockScopes(unittest.TestCase):
    def test_skips_the_scope_in_the_lockfile(self) -> None:
        lock = f"  '{SCOPE}nonrecursive-glob-match@1.1.0': {{}}"
        result = run_scan("ok", terms(lock=lock))
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_still_flags_the_term_elsewhere_in_the_lockfile(self) -> None:
        lock = f"  '@acme/{TERM}-tools@1.0.0': {{}}"
        result = run_scan("ok", terms(lock=lock))
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn("pnpm-lock.yaml:1:", result.stdout)

    def test_still_flags_the_scope_outside_the_lockfile(self) -> None:
        result = run_scan(f"see {SCOPE}glob", terms())
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn("page.md:1:", result.stdout)
