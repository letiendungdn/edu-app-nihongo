import io
import wave

import pytest
from fastapi.testclient import TestClient

from app import main


def _client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setattr(
        main,
        "load_ranker",
        lambda version=None: {
            "estimator": object(),
            "version": version or "srs-logreg-v1-20261213T000000Z",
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


def test_model_validation_requires_internal_token(monkeypatch: pytest.MonkeyPatch) -> None:
    with _client(monkeypatch) as client:
        response = client.post("/models/srs-logreg-v1-20261213T000000Z/validate")
    assert response.status_code == 401


def test_model_version_path_rejects_traversal() -> None:
    with pytest.raises(ValueError, match="Invalid SRS model version"):
        main.load_ranker("../outside")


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


def test_asr_benchmark_report_is_deterministic() -> None:
    from app.benchmark_asr import benchmark

    report = benchmark([
        {"reference": "これは 日本語です", "hypothesis": "これは 日本語です"},
        {"reference": "おはよう", "hypothesis": "おはよ"},
    ])
    assert report["sampleCount"] == 2
    assert report["exactMatchRate"] == 0.5
    assert 0 <= report["characterErrorRate"] <= 1
