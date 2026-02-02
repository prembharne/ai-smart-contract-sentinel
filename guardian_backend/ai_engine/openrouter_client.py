"""OpenRouter API client using httpx for reliable auth.

The OpenAI SDK sometimes fails to send Authorization headers correctly
when the base_url is changed. Using httpx directly ensures the Bearer
token is always sent properly.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx
from dotenv import load_dotenv


def _load_env() -> None:
    """Load .env.local from the backend directory, regardless of cwd."""
    # Find the backend directory (where this file lives)
    backend_dir = Path(__file__).resolve().parent.parent
    env_local = backend_dir / ".env.local"
    env_file = backend_dir / ".env"
    
    if env_local.exists():
        load_dotenv(env_local, override=True)
    if env_file.exists():
        load_dotenv(env_file, override=False)


# Load env immediately
_load_env()


OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
DEFAULT_MODEL = "deepseek/deepseek-r1-0528:free"


def get_api_key() -> str:
    """Get OpenRouter API key from environment."""
    key = os.getenv("OPENROUTER_API_KEY", "").strip()
    if not key:
        raise RuntimeError(
            "OPENROUTER_API_KEY not set. Add it to guardian_backend/.env.local"
        )
    return key


def get_model() -> str:
    """Get model name from environment or use default free model."""
    return os.getenv("OPENROUTER_MODEL", DEFAULT_MODEL).strip() or DEFAULT_MODEL


def chat_completion(
    messages: List[Dict[str, str]],
    *,
    model: Optional[str] = None,
    temperature: float = 0.7,
    max_tokens: Optional[int] = None,
) -> Dict[str, Any]:
    """Send chat completion request to OpenRouter.
    
    Uses httpx directly with explicit Authorization header to avoid
    the "No cookie auth credentials found" error that can occur when
    the OpenAI SDK doesn't properly forward the API key.
    
    Args:
        messages: List of message dicts with 'role' and 'content'
        model: Model identifier (default: deepseek free model)
        temperature: Sampling temperature
        max_tokens: Max tokens in response (optional)
    
    Returns:
        OpenAI-compatible response dict
    
    Raises:
        RuntimeError: If API key missing or request fails
    """
    api_key = get_api_key()
    model_name = model or get_model()
    
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "HTTP-Referer": os.getenv("OPENROUTER_SITE_URL", "https://guardian-angel.local"),
        "X-Title": os.getenv("OPENROUTER_APP_NAME", "Guardian Angel"),
    }
    
    payload = {
        "model": model_name,
        "messages": messages,
        "temperature": temperature,
    }
    
    if max_tokens:
        payload["max_tokens"] = max_tokens
    
    try:
        with httpx.Client(timeout=120.0) as client:
            resp = client.post(
                f"{OPENROUTER_BASE_URL}/chat/completions",
                headers=headers,
                json=payload,
            )
            
            if resp.status_code != 200:
                error_detail = resp.text
                try:
                    error_json = resp.json()
                    error_detail = error_json.get("error", {}).get("message", resp.text)
                except Exception:
                    pass
                raise RuntimeError(f"OpenRouter error ({resp.status_code}): {error_detail}")
            
            return resp.json()
    
    except httpx.RequestError as e:
        raise RuntimeError(f"OpenRouter request failed: {e}") from e


def get_chat_response(user_message: str, system_prompt: str = "") -> str:
    """Simple helper to get a chat response string.
    
    Args:
        user_message: The user's message
        system_prompt: Optional system prompt
    
    Returns:
        The assistant's response text
    """
    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": user_message})
    
    result = chat_completion(messages)
    
    # Extract content from OpenAI-format response
    choices = result.get("choices", [])
    if not choices:
        raise RuntimeError("OpenRouter returned empty response")
    
    content = choices[0].get("message", {}).get("content", "")
    return content.strip()


# Legacy compatibility - some code imports these
def resolve_openrouter_api_key(explicit_api_key: Optional[str] = None) -> str:
    return explicit_api_key or get_api_key()


def resolve_openrouter_model(explicit_model: Optional[str] = None) -> str:
    return explicit_model or get_model()


# Fake OpenAI client wrapper for backward compatibility
class _OpenRouterClient:
    """Mimics OpenAI client interface but uses httpx internally."""
    
    class _Completions:
        def create(self, model: str, messages: list, temperature: float = 0.7, **kwargs):
            result = chat_completion(messages, model=model, temperature=temperature)
            # Return object-like response
            return _OpenRouterResponse(result)
    
    class _Chat:
        def __init__(self):
            self.completions = _OpenRouterClient._Completions()
    
    def __init__(self):
        self.chat = self._Chat()


class _OpenRouterResponse:
    """Mimics OpenAI response object."""
    
    def __init__(self, data: dict):
        self._data = data
        self.choices = [_Choice(c) for c in data.get("choices", [])]


class _Choice:
    def __init__(self, data: dict):
        self.message = _Message(data.get("message", {}))


class _Message:
    def __init__(self, data: dict):
        self.content = data.get("content", "")
        self.role = data.get("role", "assistant")


def get_openrouter_client():
    """Return a client that mimics OpenAI interface."""
    # Validate key exists
    get_api_key()
    return _OpenRouterClient()
