import importlib.util
import os
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
# Loading the module would leave scripts/ci/__pycache__ in the checkout (it was committed once).
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("failure_report", os.path.join(HERE, "failure_report.py"))
fr = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fr)


class Redact(unittest.TestCase):
    def test_strips_secrets_and_identifiers(self):
        text = "\n".join([
            "arn:aws:iam::123456789012:role/x acct 123456789012",
            "mail user@example.invalid",
            "key AKIAABCDEFGHIJKLMNOP",  # secret-scan-allow: fake key, the redaction test input
            "tok ghp_abcdefghijklmnopqrstuvwxyz0123",
            "Authorization: Bearer abcdef123456",
            "blob " + "A" * 48,
            "\x1b[31mred\x1b[0m done",
        ])
        out = fr.redact(text)
        for leaked in ("123456789012", "user@example.invalid", "AKIA" + "ABCDEFGHIJKLMNOP", "ghp_abcdef", "abcdef123456", "A" * 48, "\x1b"):
            self.assertNotIn(leaked, out)
        self.assertIn("red done", out)

    def test_keeps_repo_source_paths_but_not_bare_blobs(self):
        path = "packages/ui/src/components/calendar/__tests__/AttendanceMonthHeat.test.tsx"
        out = fr.redact(f" FAIL  {path} > removed\nblob {'a/' * 25}x")
        self.assertIn(path, out)
        self.assertIn("[redacted-long-string]", out)

    def test_tail_lifts_early_failure_lines(self):
        with tempfile.TemporaryDirectory() as d:
            log = os.path.join(d, "g.log")
            with open(log, "w") as fh:
                fh.write("src/a.ts(3,1): error TS2322: bad\n" + "ok\n" * 200)
            out = fr.tail(log)
        self.assertIn("error TS2322", out)
        self.assertIn("(last lines)", out)

    def test_strips_tenant_and_service_identifiers(self):
        text = "\n".join([
            "tenant 3f2b9c1e-8a4d-4c1b-9e2f-0a1b2c3d4e5f failed",
            "GET https://abc123def4.execute-api.ap-south-1.amazonaws.com/prod/x",
            "login https://pilot.auth.ap-south-1.amazoncognito.com/oauth2",
            "pool ap-south-1_AbCdEf123",
            "jwt eyJhbGciOiJI.eyJzdWIiOiIx.sig",
            "site https://alderridge.edforge.app/dashboard and https://www.edforge.app/",
            "cdn d111111abcdef8.cloudfront.net",
        ])
        out = fr.redact(text)
        for leaked in ("3f2b9c1e", "execute-api", "amazoncognito", "ap-south-1_AbCdEf123", "eyJhbGci", "alderridge", "cloudfront"):
            self.assertNotIn(leaked, out)
        self.assertIn("www.edforge.app", out)

    def test_keeps_repository_paths(self):
        line = "FAIL  apps/shell/src/pages/__tests__/attendance-month-heat.test.tsx > removed"
        self.assertEqual(fr.redact(line), line)
        self.assertIn("[redacted-long-string]", fr.redact("key ghxzAbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdef"))

    def test_keeps_ordinary_failure_lines(self):
        line = "FAIL server/lib/x.spec.ts > does a thing (12 ms)"
        self.assertEqual(fr.redact(line), line)


class Report(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()

    def write(self, gate, rc, log):
        with open(os.path.join(self.dir, f"{gate}.rc"), "w") as fh:
            fh.write(str(rc))
        with open(os.path.join(self.dir, f"{gate}.log"), "w") as fh:
            fh.write(log)

    def run_main(self, env=None):
        base = {"CI_CAPTURE_DIR": self.dir}
        base.update(env or {})
        with mock.patch.dict(os.environ, base, clear=True):
            return fr.main()

    def test_exit_codes(self):
        self.assertEqual(self.run_main(), 2)
        self.write("a", 0, "ok")
        self.assertEqual(self.run_main(), 0)
        self.write("b", 3, "boom")
        self.assertEqual(self.run_main(), 1)

    def test_a_gate_with_no_result_counts_as_failed(self):
        self.write("a", 0, "ok")
        self.assertEqual(self.run_main({"EXPECTED_GATES": "a,b"}), 1)
        self.assertEqual(fr.collect(self.dir, ["a", "b"]), [("a", 0), ("b", 127)])

    def test_comment_is_redacted_and_bounded(self):
        self.write("b", 1, "\n".join(f"line {i} user@example.invalid" for i in range(500)))
        body = fr.build_comment([("b", 1, fr.tail(os.path.join(self.dir, "b.log")))], "a" * 40, "build-1234567")
        self.assertIn(fr.MARKER, body)
        self.assertNotIn("user@example.invalid", body)
        self.assertLessEqual(len(body), fr.MAX_COMMENT_CHARS)
        self.assertIn("line 499", body)
        self.assertNotIn("line 100 ", body)

    def test_posts_once_then_updates(self):
        calls = []

        def fake(method, path, token, payload=None):
            calls.append((method, path))
            if method == "GET":
                got = len([c for c in calls if c[0] == "GET"])
                return [{"id": 7, "body": fr.MARKER + " old", "user": {"login": "bot"}}, {"id": 8, "body": fr.MARKER + " forged", "user": {"login": "someone"}}] if got > 1 else []
            return {}

        with mock.patch.object(fr, "github", fake):
            self.assertIn("posted", fr.post("o/r", "5", "t", fr.MARKER + " x", "bot"))
            self.assertIn("updated", fr.post("o/r", "5", "t", fr.MARKER + " x", "bot"))
        self.assertIn(("POST", "/repos/o/r/issues/5/comments"), calls)
        self.assertIn(("PATCH", "/repos/o/r/issues/comments/7"), calls)

    def test_a_green_build_rewrites_the_failure_comment(self):
        self.write("a", 0, "ok")
        calls = []

        def fake(method, path, token, payload=None):
            calls.append((method, path, payload))
            return [{"id": 7, "body": fr.MARKER + " failed", "user": {"login": "bot"}}] if method == "GET" and "/comments" in path else {}

        env = {"PR_NUMBER": "5", "REPO": "o/r", "GH_TOKEN": "t", "GH_LOGIN": "bot", "COMMIT_SHA": "a" * 40, "BUILD_ID": "build-1234567"}
        with mock.patch.object(fr, "github", fake):
            self.assertEqual(self.run_main(env), 0)
        patched = [c for c in calls if c[0] == "PATCH"]
        self.assertEqual([c[1] for c in patched], ["/repos/o/r/issues/comments/7"])
        self.assertIn("CI gates passed", patched[0][2]["body"])
        self.assertIn(fr.MARKER, patched[0][2]["body"])
        self.assertNotIn("POST", [c[0] for c in calls])

    def test_a_green_build_with_no_failure_comment_stays_silent(self):
        self.write("a", 0, "ok")
        calls = []

        def fake(method, path, token, payload=None):
            calls.append(method)
            return [] if "/comments" in path else {}

        with mock.patch.object(fr, "github", fake):
            self.assertEqual(self.run_main({"PR_NUMBER": "5", "REPO": "o/r", "GH_TOKEN": "t", "GH_LOGIN": "bot"}), 0)
        self.assertEqual(set(calls), {"GET"})

    def test_a_build_of_an_old_commit_leaves_the_comment_alone(self):
        calls = []

        def fake(method, path, token, payload=None):
            calls.append((method, path))
            return {"head": {"sha": "b" * 40}} if path == "/repos/o/r/pulls/5" else []

        env = {"PR_NUMBER": "5", "REPO": "o/r", "GH_TOKEN": "t", "GH_LOGIN": "bot", "COMMIT_SHA": "a" * 40}
        for rc, verdict in ((1, 1), (0, 0)):
            self.write("a", rc, "log")
            with mock.patch.object(fr, "github", fake):
                self.assertEqual(self.run_main(env), verdict)
        self.assertEqual({m for m, _ in calls}, {"GET"})
        self.write("a", 1, "log")
        with mock.patch.object(fr, "github", fake):
            self.assertEqual(self.run_main(dict(env, COMMIT_SHA="b" * 40)), 1)
        self.assertIn(("POST", "/repos/o/r/issues/5/comments"), calls)

    def test_finds_its_comment_beyond_the_first_hundred(self):
        other = [{"id": i, "body": "chat", "user": {"login": "someone"}} for i in range(100)]
        calls = []

        def fake(method, path, token, payload=None):
            calls.append((method, path))
            if method != "GET":
                return {}
            return other if path.endswith("page=1") else [{"id": 900, "body": fr.MARKER, "user": {"login": "bot"}}]

        with mock.patch.object(fr, "github", fake):
            self.assertIn("updated", fr.post("o/r", "5", "t", fr.MARKER + " x", "bot"))
        self.assertIn(("PATCH", "/repos/o/r/issues/comments/900"), calls)
        self.assertNotIn("POST", [m for m, _ in calls])

    def test_github_error_never_changes_the_verdict(self):
        self.write("b", 1, "boom")
        env = {"PR_NUMBER": "5", "REPO": "o/r", "GH_TOKEN": "t", "GH_LOGIN": "bot"}
        with mock.patch.object(fr, "github", side_effect=RuntimeError("down")):
            self.assertEqual(self.run_main(env), 1)
            self.write("b", 0, "fine")
            self.assertEqual(self.run_main(env), 0)

    def test_no_token_no_post(self):
        self.write("b", 1, "boom")
        with mock.patch.object(fr, "github") as gh, mock.patch.object(fr.shutil, "which", return_value=None):
            self.assertEqual(self.run_main({"PR_NUMBER": "5", "REPO": "o/r"}), 1)
            gh.assert_not_called()

    def test_finds_the_pr_from_the_branch_when_no_number(self):
        self.write("b", 1, "boom")
        calls = []
        def fake(method, path, token, payload=None):
            calls.append((method, path))
            return [{"number": 42}] if "/pulls?" in path else []
        env = {"PR_NUMBER": "", "HEAD_BRANCH": "claude/x", "REPO": "o/r", "GH_TOKEN": "t", "GH_LOGIN": "bot"}
        with mock.patch.object(fr, "github", side_effect=fake):
            self.assertEqual(self.run_main(env), 1)
        self.assertIn(("GET", "/repos/o/r/pulls?state=open&head=o:claude%2Fx"), calls)
        self.assertIn(("POST", "/repos/o/r/issues/42/comments"), calls)

    def test_find_pr_rejects_a_hostile_branch(self):
        with mock.patch.object(fr, "github") as gh:
            self.assertEqual(fr.find_pr("o/r", "../x", "t"), "")
            gh.assert_not_called()

    def test_write_token_only_mints_read_permissions(self):
        with mock.patch.dict(os.environ, {"REPO": "o/r"}, clear=True), mock.patch.object(fr, "app_token") as at:
            self.assertEqual(fr.write_token(os.path.join(self.dir, "t"), "o/r", "contents:write"), 2)
            at.assert_not_called()

    def test_secret_without_gcloud_or_project_reads_nothing(self):
        with mock.patch.dict(os.environ, {}, clear=True), mock.patch.object(fr.shutil, "which", return_value=None):
            self.assertEqual(fr.secret("edforge-ci-app-id"), "")

    def test_rejects_a_hostile_repo_or_pr(self):
        self.write("b", 1, "boom")
        with mock.patch.object(fr, "github") as gh:
            self.assertEqual(self.run_main({"PR_NUMBER": "5/../x", "REPO": "o/r", "GH_TOKEN": "t"}), 1)
            self.assertEqual(self.run_main({"PR_NUMBER": "5", "REPO": "o/r/../../x", "GH_TOKEN": "t"}), 1)
            gh.assert_not_called()


class Capture(unittest.TestCase):
    def test_capture_always_exits_zero_and_records_rc(self):
        with tempfile.TemporaryDirectory() as d:
            script = os.path.join(HERE, "gate-capture.sh")
            env = dict(os.environ, CI_CAPTURE_DIR=d)
            ok = subprocess.run(["bash", script, "okgate", "--", "bash", "-c", "echo hi"], env=env, capture_output=True, text=True)
            bad = subprocess.run(["bash", script, "badgate", "--", "bash", "-c", "echo oops; exit 7"], env=env, capture_output=True, text=True)
            self.assertEqual((ok.returncode, bad.returncode), (0, 0))
            self.assertEqual(open(os.path.join(d, "okgate.rc")).read().strip(), "0")
            self.assertEqual(open(os.path.join(d, "badgate.rc")).read().strip(), "7")
            self.assertIn("oops", open(os.path.join(d, "badgate.log")).read())

    def test_capture_cuts_off_a_hung_gate(self):
        d = tempfile.mkdtemp()
        env = dict(os.environ, CI_CAPTURE_DIR=d, GATE_TIMEOUT="1")
        r = subprocess.run(["bash", os.path.join(os.path.dirname(__file__), "gate-capture.sh"), "slow", "--", "sleep", "30"], env=env, timeout=20)
        self.assertEqual(r.returncode, 0)
        self.assertEqual(open(os.path.join(d, "slow.rc")).read().strip(), "124")

    def test_capture_rejects_a_bad_gate_id(self):
        r = subprocess.run(["bash", os.path.join(HERE, "gate-capture.sh"), "../x", "--", "true"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 2)


if __name__ == "__main__":
    unittest.main()
