from unittest.mock import Mock, patch

import jwt
import requests
from django.conf import settings
from django.test import SimpleTestCase, override_settings

from rap_pro.ai_client import AIServiceError, analyze


@override_settings(AI_SERVICE_URL="http://ai.test:8001")
class AiClientTests(SimpleTestCase):
    @patch("rap_pro.ai_client.requests.post")
    def test_sends_a_service_token_and_returns_the_result(self, post):
        post.return_value = Mock(status_code=200, json=lambda: {"analysis": "x"})
        self.assertEqual(analyze("operator", {"description": "d"}), {"analysis": "x"})
        self.assertEqual(post.call_args.args[0], "http://ai.test:8001/analyze/operator")
        token = post.call_args.kwargs["headers"]["Authorization"].removeprefix("Bearer ")
        claims = jwt.decode(token, settings.SIMPLE_JWT["SIGNING_KEY"], algorithms=["HS256"])
        self.assertEqual(claims["token_type"], "service")

    @patch("rap_pro.ai_client.requests.post", side_effect=requests.ConnectionError("refused"))
    def test_unreachable_service(self, post):
        with self.assertRaises(AIServiceError):
            analyze("operator", {})

    @patch("rap_pro.ai_client.requests.post")
    def test_error_status(self, post):
        post.return_value = Mock(status_code=502, text="bad model output")
        with self.assertRaises(AIServiceError):
            analyze("operator", {})

    @patch("rap_pro.ai_client.requests.post")
    def test_non_json_answer(self, post):
        post.return_value = Mock(status_code=200, json=Mock(side_effect=ValueError("no json")))
        with self.assertRaises(AIServiceError):
            analyze("operator", {})
