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
import os
import platform
import sys
import urllib.error
import urllib.parse
import urllib.request
import wave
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


GOOGLE_SPEECH_URL = "https://www.google.com/speech-api/v2/recognize"
# Public Chromium Web Speech API client token; overridable via MALIK_GOOGLE_SPEECH_KEY / GOOGLE_SPEECH_CLIENT_KEY
_CHROMIUM_PUBLIC_SPEECH_TOKEN = (
    base64.b64decode("QUl6YVN5Qk90aTRtTS02eDlXRG5aSWpJZXlFVTIxT3BCWHFXQmd3").decode("ascii")
)
MAX_WAV_BASE64_CHARS = 8 * 1024 * 1024


def resolve_speech_client_key() -> str:
    env_key = (
        os.environ.get("MALIK_GOOGLE_SPEECH_KEY")
        or os.environ.get("GOOGLE_SPEECH_CLIENT_KEY")
        or ""
    ).strip()
    return env_key or _CHROMIUM_PUBLIC_SPEECH_TOKEN


def handle_speech(action: str, payload: dict[str, Any]) -> dict[str, Any]:
    if action != "recognize":
        return {"ok": False, "error": f"Bilinmeyen speech aksiyonu: {action}"}

    wav_b64 = str(payload.get("wavBase64", "")).strip()
    lang = str(payload.get("lang", "fa-IR")).strip() or "fa-IR"
    if not wav_b64:
        return {"ok": False, "error": "Ses verisi boş."}
    if len(wav_b64) > MAX_WAV_BASE64_CHARS:
        return {"ok": False, "error": "Ses kaydı çok uzun; daha kısa bir kayıt ile tekrar dene."}

    try:
        wav_bytes = base64.b64decode(wav_b64)
        with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
            sample_rate = wf.getframerate() or 16000
            sampwidth = wf.getsampwidth()
            if sampwidth != 2:
                return {"ok": False, "error": "Desteklenmeyen WAV bit derinliği (16-bit PCM bekleniyor)."}
            pcm_bytes = wf.readframes(wf.getnframes())

        if not pcm_bytes:
            return {"ok": False, "error": "Ses kaydı boş, mikrofona konuşup tekrar dene."}

        query = urllib.parse.urlencode(
            {
                "client": "chromium",
                "lang": lang,
                "key": resolve_speech_client_key(),
            }
        )
        req = urllib.request.Request(
            f"{GOOGLE_SPEECH_URL}?{query}",
            data=pcm_bytes,
            headers={"Content-Type": f"audio/l16; rate={sample_rate}"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=20) as resp:
            body = resp.read().decode("utf-8", errors="replace")

        alternatives: list[str] = []
        for line in body.splitlines():
            line = line.strip()
            if not line:
                continue
            try:
                parsed = json.loads(line)
            except Exception:  # noqa: BLE001
                continue
            results = parsed.get("result")
            if not isinstance(results, list):
                continue
            for res in results:
                if not isinstance(res, dict):
                    continue
                for alt in res.get("alternative", []):
                    if not isinstance(alt, dict):
                        continue
                    tr = str(alt.get("transcript", "")).strip()
                    if tr and tr not in alternatives:
                        alternatives.append(tr)

        if not alternatives:
            return {"ok": False, "error": "Ses algılanamadı, daha net söyleyip tekrar dene."}

        return {
            "ok": True,
            "data": {
                "transcript": alternatives[0],
                "alternatives": alternatives[:5],
            },
        }
    except urllib.error.URLError as exc:
        return {"ok": False, "error": f"Ses tanıma servisine ulaşılamadı: {exc.reason}"}
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "error": f"Ses tanıma hatası: {exc}"}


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
