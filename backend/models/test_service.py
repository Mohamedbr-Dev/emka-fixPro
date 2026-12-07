"""The analysis service: internal, stateless, backed by a hosted model or a local Ollama.

Run from backend/models:  python -m unittest test_service
"""
import json
import os
import time
import unittest
from unittest.mock import Mock, patch

SIGNING_KEY = "test-signing-key-" + "x" * 40
os.environ["JWT_SIGNING_KEY"] = SIGNING_KEY
os.environ["OLLAMA_URL"] = "http://ollama.test:11434"
os.environ["OLLAMA_MODEL"] = "qwen2.5:7b"

import jwt
import requests
from fastapi.testclient import TestClient

import hosted
import main

PROBLEM = {"description": "fuite", "machine_name": "Presse", "machine_type": "Hydraulique", "language": "fr"}
RESULT = {
    "analysis": "a", "recommendations": "r", "estimated_time": "2 h",
    "potential_causes": ["c"], "severity": "high", "required_tools": ["t"],
}
TECH_RESULT = {"technician_analysis": "a", "technician_solutions": "s", "technician_precautions": "p"}


def token(token_type="service", key=SIGNING_KEY, ttl=60):
    return jwt.encode({"token_type": token_type, "exp": int(time.time()) + ttl}, key, algorithm="HS256")


def ollama(content, done_reason="stop", status=200):
    body = {"message": {"content": content if isinstance(content, str) else json.dumps(content)}, "done_reason": done_reason}
    return Mock(status_code=status, json=lambda: body, text="error")


class ServiceTestCase(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app)

    def post(self, kind="operator", body=None, auth=None):
        headers = {"Authorization": f"Bearer {token() if auth is None else auth}"}
        return self.client.post(f"/analyze/{kind}", json=PROBLEM if body is None else body, headers=headers)


class AuthTests(ServiceTestCase):
    def test_anonymous_is_rejected(self):
        for kind in ("operator", "technician"):
            self.assertEqual(self.client.post(f"/analyze/{kind}", json=PROBLEM).status_code, 401)

    def test_user_access_token_is_rejected(self):
        self.assertEqual(self.post(auth=token("access")).status_code, 401)

    def test_expired_token_is_rejected(self):
        self.assertEqual(self.post(auth=token(ttl=-10)).status_code, 401)

    def test_token_signed_with_another_key_is_rejected(self):
        self.assertEqual(self.post(auth=token(key="y" * 50)).status_code, 401)


class AnalysisTests(ServiceTestCase):
    @patch("ollama.requests.post")
    def test_operator_analysis(self, post):
        post.return_value = ollama(RESULT)
        resp = self.post()
        self.assertEqual(resp.status_code, 200, resp.text)
        self.assertEqual(resp.json(), RESULT)
        sent = post.call_args.kwargs["json"]
        self.assertEqual(post.call_args.args[0], "http://ollama.test:11434/api/chat")
        self.assertEqual(sent["model"], "qwen2.5:7b")
        self.assertEqual(sent["format"]["properties"]["severity"]["enum"], ["low", "medium", "high"])
        self.assertIn("French", json.dumps(sent["messages"]))

    @patch("ollama.requests.post")
    def test_arabic_is_requested_from_the_model(self, post):
        post.return_value = ollama(RESULT)
        self.post(body={**PROBLEM, "language": "ar"})
        self.assertIn("Arabic", json.dumps(post.call_args.kwargs["json"]["messages"]))

    @patch("ollama.requests.post")
    def test_technician_analysis_receives_operator_context(self, post):
        post.return_value = ollama(TECH_RESULT)
        resp = self.post("technician", {**PROBLEM, "operator_analysis": "joint suspect"})
        self.assertEqual(resp.json(), TECH_RESULT)
        self.assertIn("joint suspect", json.dumps(post.call_args.kwargs["json"]["messages"]))

    def test_unknown_language_is_rejected(self):
        self.assertEqual(self.post(body={**PROBLEM, "language": "xx"}).status_code, 422)

    @patch("ollama.requests.post")
    def test_truncated_answer_is_an_error(self, post):
        post.return_value = ollama('{"analysis": "abc', done_reason="length")
        self.assertEqual(self.post().status_code, 502)

    @patch("ollama.requests.post")
    def test_answer_missing_fields_is_an_error(self, post):
        post.return_value = ollama({"analysis": "only this"})
        self.assertEqual(self.post().status_code, 502)

    @patch("ollama.requests.post")
    def test_empty_answer_is_an_error(self, post):
        post.return_value = ollama({**RESULT, "analysis": "  "})
        self.assertEqual(self.post().status_code, 502)

    @patch("ollama.requests.post", side_effect=requests.ConnectionError("refused"))
    def test_ollama_down(self, post):
        self.assertEqual(self.post().status_code, 503)

    @patch("ollama.requests.post")
    def test_missing_model(self, post):
        post.return_value = ollama({}, status=404)
        self.assertEqual(self.post().status_code, 503)

    @patch("ollama.requests.post")
    def test_safety_rules_are_always_given(self, post):
        for kind, result in (("operator", RESULT), ("technician", TECH_RESULT)):
            post.return_value = ollama(result)
            self.post(kind)
            system = post.call_args.kwargs["json"]["messages"][0]["content"]
            self.assertIn("compressed air", system)
            self.assertIn("by hand", system)

    @patch("ollama.requests.post")
    def test_technician_is_not_given_the_operators_answer_again(self, post):
        post.return_value = ollama(TECH_RESULT)
        self.post("technician", {**PROBLEM, "operator_analysis": "joint suspect"})
        self.assertIn("do not repeat", post.call_args.kwargs["json"]["messages"][1]["content"].lower())


def chat(content, finish_reason="stop", status=200):
    body = {"choices": [{"finish_reason": finish_reason,
                         "message": {"content": content if isinstance(content, str) else json.dumps(content)}}]}
    return Mock(status_code=status, json=lambda: body, text="error")


@patch.multiple("hosted", API_KEY="secret-key", BASE_URL="https://llm.test/v1", MODEL="big-model")
class HostedTests(ServiceTestCase):
    @patch("requests.post")
    def test_the_hosted_model_is_used_when_there_is_a_key(self, post):
        post.return_value = chat(RESULT)
        resp = self.post()
        self.assertEqual(resp.json(), RESULT)
        self.assertEqual(post.call_args.args[0], "https://llm.test/v1/chat/completions")
        self.assertEqual(post.call_args.kwargs["headers"]["Authorization"], "Bearer secret-key")
        sent = post.call_args.kwargs["json"]
        self.assertEqual(sent["model"], "big-model")
        self.assertEqual(sent["response_format"], {"type": "json_object"})
        self.assertIn("potential_causes", json.dumps(sent["messages"]))

    @patch("requests.post")
    def test_an_unusable_answer_is_asked_again_once(self, post):
        post.side_effect = [chat({"analysis": "only this"}), chat(RESULT)]
        self.assertEqual(self.post().json(), RESULT)
        self.assertEqual(post.call_count, 2)

    @patch("requests.post")
    def test_ollama_answers_when_the_hosted_model_cannot(self, post):
        for failure in (chat({}, status=429), chat({}, status=500), requests.ConnectionError("down"),
                        [chat("nonsense"), chat("nonsense")]):
            with self.subTest(failure):
                post.reset_mock(side_effect=True)
                post.side_effect = [*(failure if isinstance(failure, list) else [failure]), ollama(RESULT)]
                resp = self.post()
                self.assertEqual(resp.json(), RESULT)
                self.assertIn("ollama.test", post.call_args.args[0])

    @patch("requests.post")
    def test_the_key_is_never_shown(self, post):
        post.side_effect = [chat({}, status=401), requests.ConnectionError("down")]
        with self.assertLogs("uvicorn.error") as logs:
            resp = self.post()
        self.assertEqual(resp.status_code, 503)
        self.assertNotIn("secret-key", resp.text + "".join(logs.output))

    @patch("requests.post")
    def test_without_ollama_the_failure_is_reported(self, post):
        post.return_value = chat({}, status=429)
        with patch("ollama.OLLAMA_URL", ""):
            self.assertEqual(self.post().status_code, 503)
        self.assertEqual(post.call_count, 1)

    @patch("requests.post")
    def test_markdown_around_the_json_is_accepted(self, post):
        post.return_value = chat("```json\n" + json.dumps(RESULT) + "\n```")
        self.assertEqual(self.post().json(), RESULT)


if __name__ == "__main__":
    unittest.main()
