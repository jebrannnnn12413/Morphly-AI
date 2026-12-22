import json
import time

import httpx

from ..config import env
from ..storage import Problem


def configured():
    return (
        "Gemini" if env("GEMINI_API_KEY") else ("Ollama" if env("OLLAMA_URL") else None)
    )


class Provider:
    """Stateless model calls. Return only the final answer, never model thoughts."""

    def __init__(self):
        self.calls = 0
        self.kind = configured()

    def ask(self, instruction, data, schema=None):
        if not self.kind:
            raise Problem(
                "Configure Gemini or Ollama to use generative AI. Local search and file tools remain available."
            )
        self.calls += 1
        if self.calls > int(env("MAX_AI_CALLS", "16")):
            raise Problem("AI call budget reached. Try fewer pages.")
        prompt = json.dumps(data, ensure_ascii=False)
        headers = {}
        if self.kind == "Gemini":
            endpoint = "https://generativelanguage.googleapis.com/v1beta/interactions"
            headers = {
                "x-goog-api-key": env("GEMINI_API_KEY"),
                "Api-Revision": "2026-05-20",
            }
            body = {
                "model": env("AI_MODEL", "gemini-3.8-flash"),
                "store": False,
                "system_instruction": instruction,
                "input": prompt,
            }
            if schema:
                body["response_format"] = {
                    "type": "text",
                    "mime_type": "application/json",
                    "schema": schema,
                }
        else:
            endpoint = env("OLLAMA_URL").rstrip("/") + "/api/chat"
            body = {
                "model": env("OLLAMA_MODEL", "llama3.2"),
                "stream": False,
                "messages": [
                    {"role": "system", "content": instruction},
                    {"role": "user", "content": prompt},
                ],
            }
            if schema:
                body["format"] = schema
        for attempt in range(2):
            try:
                response = httpx.post(endpoint, headers=headers, json=body, timeout=65)
                if response.status_code in (401, 403, 400, 404):
                    raise Problem(
                        "AI request rejected. Check the API key, model and provider settings."
                    )
                if response.status_code == 429:
                    raise Problem(
                        "AI quota reached. Wait before retrying or switch to local mode."
                    )
                response.raise_for_status()
                raw = response.json()
                if self.kind == "Gemini":
                    answer = "".join(
                        part["text"]
                        for step in raw["steps"]
                        if step["type"] == "model_output"
                        for part in step["content"]
                        if part["type"] == "text"
                    )
                else:
                    answer = raw["message"]["content"]
                if not answer.strip():
                    raise Problem("Empty AI response. Try a different request.")
                return json.loads(answer) if schema else answer.strip()
            except (KeyError, ValueError, TypeError):
                raise Problem("Invalid AI response. Try again with a simpler request.")
            except httpx.HTTPError:
                if attempt:
                    raise Problem(
                        "AI service unavailable. Check your connection or use local tools."
                    )
                time.sleep(1)
