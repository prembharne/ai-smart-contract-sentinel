"""Patch generation module.

Uses OpenRouter (OpenAI-compatible) to output ONLY a patched Solidity contract.
Saves patched output into `patched_contracts/`.
"""

from __future__ import annotations

import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict

from ai_engine.openrouter_client import get_openrouter_client, resolve_openrouter_model

BASE_DIR = Path(__file__).resolve().parent
PATCH_DIR = BASE_DIR / "patched_contracts"
PATCH_DIR.mkdir(exist_ok=True)

SYSTEM = (
    "You are Guardian Angel AI. You are a Solidity security engineer. "
    "Given a Solidity contract and a vulnerability context, output ONLY the patched Solidity code. "
    "Do not include markdown fences, explanations, or extra text."
)


def _utc_stamp() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def generate_patch(code: str, context: str, model: str | None = None) -> Dict[str, Any]:
    """Generate a patched version of a Solidity contract.

    Returns:
        {"patched_code": str, "file": str}
    """
    if not code.strip():
        raise ValueError("code is required")
    if not context.strip():
        raise ValueError("context is required")

    client = get_openrouter_client()
    model_name = resolve_openrouter_model(model)

    resp = client.chat.completions.create(
        model=model_name,
        temperature=0.1,
        messages=[
            {"role": "system", "content": SYSTEM},
            {
                "role": "user",
                "content": (
                    "Vulnerability context:\n"
                    f"{context}\n\n"
                    "Original Solidity code:\n"
                    f"{code}\n\n"
                    "Return ONLY the patched Solidity code."
                ),
            },
        ],
    )

    patched = (resp.choices[0].message.content or "").strip()
    patched = patched.strip()

    # Defensive cleanup in case the model wraps output
    patched = re.sub(r"^```[a-zA-Z0-9_-]*\n", "", patched)
    patched = re.sub(r"\n```$", "", patched)
    patched = patched.strip()

    if not patched:
        raise RuntimeError("Empty patched code returned")

    file_path = PATCH_DIR / f"patched_{_utc_stamp()}.sol"
    file_path.write_text(patched, encoding="utf-8")

    return {"patched_code": patched, "file": str(file_path)}
