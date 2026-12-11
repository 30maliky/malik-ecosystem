"""
Single JSON-over-stdio dispatcher for Malik Ecosystem Python engines.

Protocol:
  stdin  -> {"engine": "system" | "pdf" | ..., "action": "...", "payload": {...}}
  stdout -> {"ok": true, "data": ...} or {"ok": false, "error": "..."}
"""

from __future__ import annotations

import json
import platform
import sys
from typing import Any


def handle_system(action: str, payload: dict[str, Any]) -> dict[str, Any]:
    if action == "ping":
        return {
            "ok": True,
            "data": {
                "pong": True,
                "python": platform.python_version(),
                "platform": platform.system(),
                "echo": payload,
            },
        }
    return {"ok": False, "error": f"Bilinmeyen system aksiyonu: {action}"}


def dispatch(request: dict[str, Any]) -> dict[str, Any]:
    engine = str(request.get("engine", "")).strip()
    action = str(request.get("action", "")).strip()
    payload = request.get("payload")
    if not isinstance(payload, dict):
        payload = {}

    if engine == "system":
        return handle_system(action, payload)

    return {"ok": False, "error": f"Kayıtlı olmayan Python motoru: {engine}"}


def main() -> None:
    try:
        raw = sys.stdin.read()
        if not raw.strip():
            result = {"ok": False, "error": "Boş istek gövdesi."}
        else:
            request = json.loads(raw)
            if not isinstance(request, dict):
                result = {"ok": False, "error": "İstek bir JSON nesnesi olmalıdır."}
            else:
                result = dispatch(request)
    except Exception as exc:  # noqa: BLE001
        result = {"ok": False, "error": str(exc)}

    sys.stdout.write(json.dumps(result, ensure_ascii=False))
    sys.stdout.flush()


if __name__ == "__main__":
    main()
