"""
Single JSON-over-stdio dispatcher for Malik Ecosystem Python engines.

Protocol:
  stdin  -> {"engine": "system" | "speech" | ..., "action": "...", "payload": {...}}
  stdout -> {"ok": true, "data": ...} or {"ok": false, "error": "..."}
"""

from __future__ import annotations

import base64
import io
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


def handle_speech(action: str, payload: dict[str, Any]) -> dict[str, Any]:
    if action != "recognize":
        return {"ok": False, "error": f"Bilinmeyen speech aksiyonu: {action}"}

    wav_b64 = str(payload.get("wavBase64", "")).strip()
    lang = str(payload.get("lang", "fa-IR")).strip() or "fa-IR"
    if not wav_b64:
        return {"ok": False, "error": "Ses verisi boş."}

    try:
        import speech_recognition as sr  # type: ignore
    except Exception:
        return {
            "ok": False,
            "error": "Python SpeechRecognition paketi kurulu değil (pip install SpeechRecognition).",
        }

    try:
        wav_bytes = base64.b64decode(wav_b64)
        recognizer = sr.Recognizer()
        with sr.AudioFile(io.BytesIO(wav_bytes)) as source:
            audio_data = recognizer.record(source)

        raw = recognizer.recognize_google(audio_data, language=lang, show_all=True)
        alternatives: list[str] = []
        if isinstance(raw, dict):
            for entry in raw.get("alternative", []):
                tr = str(entry.get("transcript", "")).strip()
                if tr and tr not in alternatives:
                    alternatives.append(tr)
        elif isinstance(raw, str) and raw.strip():
            alternatives.append(raw.strip())

        if not alternatives:
            return {"ok": False, "error": "Ses algılanamadı, daha net söyleyip tekrar dene."}

        return {
            "ok": True,
            "data": {
                "transcript": alternatives[0],
                "alternatives": alternatives[:5],
            },
        }
    except Exception as exc:  # noqa: BLE001
        msg = str(exc)
        if "UnknownValueError" in type(exc).__name__:
            return {"ok": False, "error": "Ses anlaşılamadı, biraz daha net söyleyip tekrar dene."}
        if "RequestError" in type(exc).__name__:
            return {"ok": False, "error": f"Ses tanıma servisine ulaşılamadı: {msg}"}
        return {"ok": False, "error": f"Ses tanıma hatası: {msg}"}


def dispatch(request: dict[str, Any]) -> dict[str, Any]:
    engine = str(request.get("engine", "")).strip()
    action = str(request.get("action", "")).strip()
    payload = request.get("payload")
    if not isinstance(payload, dict):
        payload = {}

    if engine == "system":
        return handle_system(action, payload)
    if engine == "speech":
        return handle_speech(action, payload)

    return {"ok": False, "error": f"Kayıtlı olmayan Python motoru: {engine}"}


def main() -> None:
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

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

    sys.stdout.write(json.dumps(result, ensure_ascii=True))
    sys.stdout.flush()


if __name__ == "__main__":
    main()
