import io
import wave

import pytest
from fastapi.testclient import TestClient

from app import main


def _client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setattr(
        main,
        "load_ranker",
        lambda: {
            "estimator": object(),
            "version": "test-v1",
            "source": "synthetic",
            "metrics": {},
        },
    )
    monkeypatch.setattr(main, "SERVICE_TOKEN", "test-token")
    return TestClient(main.app)


def test_recommendations_require_internal_token(monkeypatch: pytest.MonkeyPatch) -> None:
    with _client(monkeypatch) as client:
        response = client.post("/recommendations", json={"cards": []})
    assert response.status_code == 401


def test_pronunciation_rejects_unsupported_upload_type(monkeypatch: pytest.MonkeyPatch) -> None:
    with _client(monkeypatch) as client:
        response = client.post(
            "/pronunciation/assess",
            headers={"X-ML-Service-Token": "test-token"},
            data={"target": "あれ"},
            files={"audio": ("voice.3gp", b"audio", "audio/3gpp")},
        )
    assert response.status_code == 415


def test_faster_whisper_decodes_wav_audio() -> None:
    from faster_whisper.audio import decode_audio

    audio = io.BytesIO()
    with wave.open(audio, "wb") as wav:
        wav.setparams((1, 2, 16000, 16000, "NONE", "not compressed"))
        wav.writeframes(b"\0\0" * 16000)

    audio.seek(0)
    decoded = decode_audio(audio)
    assert decoded.size == 16000


def test_character_similarity_treats_katakana_and_hiragana_as_equivalent() -> None:
    assert main.character_similarity("カタカナ", "かたかな") == 1.0
