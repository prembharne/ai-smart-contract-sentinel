"""Contract analyzer powered by OpenRouter (OpenAI-compatible).

This replaces the previous Gemini integration.
"""

from __future__ import annotations

import json
from typing import Any, Dict, Optional

from ai_engine.openrouter_client import get_openrouter_client, resolve_openrouter_model

SYSTEM_PROMPT = (
    "You are Guardian Angel AI. Analyze this smart contract snippet. "
    "Identify vulnerabilities, explain the attack path, and provide a secure patch."
)


def analyze_contract_code(code: str, *, api_key: Optional[str] = None, model: Optional[str] = None) -> Dict[str, Any]:
    """Analyze Solidity code using OpenRouter.

    Args:
        code: Solidity snippet.
        api_key: Optional override for OpenRouter API key.
        model: Optional override for OpenRouter model id.
    """
    if not code.strip():
        raise ValueError("Code snippet is required for analysis")

    client = get_openrouter_client(api_key=api_key)
    model_name = resolve_openrouter_model(model)

    resp = client.chat.completions.create(
        model=model_name,
        temperature=0.2,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    "Contract snippet:\n```solidity\n"
                    f"{code}\n"
                    "```\n\n"
                    "Return a JSON object with keys: vulnerabilities, attack_path, patch."
                ),
            },
        ],
    )

    content = (resp.choices[0].message.content or "").strip()
    if not content:
        raise RuntimeError("Language model returned empty response") 

    try:
        return json.loads(content)
    except json.JSONDecodeError:
        return {"report": content}
