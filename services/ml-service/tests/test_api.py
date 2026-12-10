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
