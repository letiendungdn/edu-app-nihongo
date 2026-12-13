from __future__ import annotations

import hmac
import logging
import os
import re
import tempfile
import time
import unicodedata
from contextlib import asynccontextmanager
from functools import lru_cache
from pathlib import Path
from threading import Lock
from typing import Any, AsyncIterator

import joblib
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool
from prometheus_client import (
    CONTENT_TYPE_LATEST,
    Counter,
    Histogram,
    generate_latest,
)
from starlette.responses import Response

from app.model import rank_cards

MAX_AUDIO_BYTES = 5 * 1024 * 1024
MODEL_PATH = Path(os.environ.get("SRS_MODEL_PATH", "/app/models/srs-model.joblib"))
MODEL_DIR = Path(os.environ.get("SRS_MODEL_DIR", str(MODEL_PATH.parent))).resolve()
SERVICE_TOKEN = os.environ.get("ML_SERVICE_TOKEN", "")
WHISPER_SIZE = os.environ.get("WHISPER_MODEL_SIZE", "tiny")
logger = logging.getLogger(__name__)

ml_requests = Counter(
    "ml_requests_total",
    "ML service request count",
    ["endpoint", "status"],
)
ml_latency = Histogram(
    "ml_request_duration_seconds",
    "ML service request latency",
    ["endpoint"],
)


class Card(BaseModel):
    vocabId: int
    kana: str
    kanji: str | None = None
    meaning: str
    lessonNumber: int
    easeFactor: float = 2.5
    interval: int = 0
    repetitions: int = 0
    nextReviewAt: str | None = None
    lastReviewedAt: str | None = None
    correctCount: int = 0
    wrongCount: int = 0


class RecommendationRequest(BaseModel):
    cards: list[Card] = Field(max_length=100)
    modelVersion: str | None = None


class WhisperRecognizer:
    def __init__(self) -> None:
        self._model: Any = None
        self._lock = Lock()

    def transcribe(self, audio_path: str) -> tuple[str, str]:
        with self._lock:
            if self._model is None:
                from faster_whisper import WhisperModel

                self._model = WhisperModel(
                    WHISPER_SIZE,
                    device="cpu",
                    compute_type="int8",
                    download_root=os.environ.get("HF_HOME", "/app/model-cache"),
                )
            segments, info = self._model.transcribe(
                audio_path,
                language="ja",
                beam_size=1,
                vad_filter=True,
            )
            transcript = "".join(segment.text for segment in segments).strip()
            return transcript, info.language


recognizer = WhisperRecognizer()


@lru_cache(maxsize=8)
def _load_ranker(path: str) -> dict[str, Any]:
    artifact_path = Path(path)
    if not artifact_path.is_file():
        raise RuntimeError(f"SRS model artifact is missing: {artifact_path}")
    return joblib.load(artifact_path)


def load_ranker(version: str | None = None) -> dict[str, Any]:
    if version is None:
        return _load_ranker(str(MODEL_PATH))
    if not re.fullmatch(r"srs-logreg-v\d+-\d{8}T\d{6}Z", version):
        raise ValueError("Invalid SRS model version")
    artifact_path = (MODEL_DIR / f"{version}.joblib").resolve()
    if artifact_path.parent != MODEL_DIR:
        raise ValueError("Model path is outside the configured model directory")
    artifact = _load_ranker(str(artifact_path))
    if artifact.get("version") != version:
        raise ValueError("Requested model version does not match artifact metadata")
    return artifact


def require_service_token(x_ml_service_token: str | None = Header(default=None)) -> None:
    if not SERVICE_TOKEN or not x_ml_service_token or not hmac.compare_digest(
        SERVICE_TOKEN, x_ml_service_token
    ):
        raise HTTPException(status_code=401, detail="Invalid ML service token")


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    load_ranker()
    yield


app = FastAPI(title="Nihongo local ML service", version="1.0.0", lifespan=lifespan)


@app.middleware("http")
async def ml_metrics(request, call_next):
    started = time.perf_counter()
    response = await call_next(request)
    route = request.scope.get("route")
    endpoint = getattr(route, "path", "unmatched")
    ml_latency.labels(endpoint=endpoint).observe(time.perf_counter() - started)
    ml_requests.labels(endpoint=endpoint, status=str(response.status_code)).inc()
    return response


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/metrics")
def metrics() -> Response:
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)


@app.post("/recommendations", dependencies=[Depends(require_service_token)])
def recommendations(request: RecommendationRequest) -> dict[str, Any]:
    try:
        artifact = load_ranker(request.modelVersion)
    except (RuntimeError, ValueError) as error:
        logger.exception("Requested SRS model artifact could not be loaded")
        raise HTTPException(
            status_code=503, detail="Requested SRS model is unavailable"
        ) from error
    cards = [card.model_dump() for card in request.cards]
    from datetime import datetime, timezone

    ranked = rank_cards(cards, artifact["estimator"], datetime.now(timezone.utc))
    return {
        "modelVersion": artifact["version"],
        "modelSource": artifact["source"],
        "metrics": artifact["metrics"],
        "recommendations": ranked,
    }


@app.post("/models/{version}/validate", dependencies=[Depends(require_service_token)])
def validate_model(version: str) -> dict[str, Any]:
    try:
        artifact = load_ranker(version)
    except (RuntimeError, ValueError) as error:
        raise HTTPException(status_code=404, detail="Model artifact is unavailable") from error
    return {
        "valid": True,
        "version": artifact["version"],
        "source": artifact["source"],
        "datasetHash": artifact.get("dataset_hash"),
        "metrics": artifact["metrics"],
    }


def normalize_japanese(text: str) -> str:
    normalized = unicodedata.normalize("NFKC", text).lower()
    normalized = "".join(
        chr(ord(character) - 0x60)
        if 0x30A1 <= ord(character) <= 0x30F6
        else character
        for character in normalized
    )
    return re.sub(r"[\s、。,.!?！？・「」『』（）()]+", "", normalized)


def character_similarity(reference: str, hypothesis: str) -> float:
    reference = normalize_japanese(reference)
    hypothesis = normalize_japanese(hypothesis)
    if not reference:
        return 0.0
    previous = list(range(len(hypothesis) + 1))
    for row_index, ref_char in enumerate(reference, start=1):
        current = [row_index]
        for column_index, hyp_char in enumerate(hypothesis, start=1):
            current.append(
                min(
                    current[-1] + 1,
                    previous[column_index] + 1,
                    previous[column_index - 1] + (ref_char != hyp_char),
                )
            )
        previous = current
    return max(0.0, 1.0 - previous[-1] / len(reference))


@app.post("/pronunciation/assess", dependencies=[Depends(require_service_token)])
async def assess_pronunciation(
    target: str = Form(...),
    audio: UploadFile = File(...),
) -> dict[str, Any]:
    if not target.strip() or len(target) > 100:
        raise HTTPException(status_code=400, detail="Target text must be 1-100 characters")
    content_type = (audio.content_type or "").split(";", 1)[0].strip().lower()
    if content_type not in {
        "audio/webm",
        "audio/mp4",
        "audio/ogg",
        "audio/wav",
        "audio/x-wav",
        "audio/mpeg",
    }:
        raise HTTPException(status_code=415, detail="Unsupported audio format")
    payload = await audio.read(MAX_AUDIO_BYTES + 1)
    if not payload or len(payload) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Audio must be between 1 byte and 5 MiB")

    suffix = {
        "audio/webm": ".webm",
        "audio/mp4": ".mp4",
        "audio/ogg": ".ogg",
        "audio/wav": ".wav",
        "audio/x-wav": ".wav",
        "audio/mpeg": ".mp3",
    }[content_type]
    temporary_path: str | None = None
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as temporary_file:
            temporary_file.write(payload)
            temporary_path = temporary_file.name
        transcript, language = await run_in_threadpool(
            recognizer.transcribe, temporary_path
        )
    except Exception as error:
        logger.exception("Whisper transcription failed")
        raise HTTPException(status_code=503, detail="Local speech model failed to transcribe audio") from error
    finally:
        if temporary_path:
            Path(temporary_path).unlink(missing_ok=True)

    similarity = character_similarity(target, transcript)
    return {
        "transcript": transcript,
        "language": language,
        "transcriptMatch": round(similarity, 4),
        "model": f"faster-whisper-{WHISPER_SIZE}",
        "feedback": (
            "Bản nhận dạng gần với câu mẫu."
            if similarity >= 0.8
            else "Hãy nghe lại mẫu và thử đọc chậm, rõ hơn."
        ),
        "limitation": "Đây là độ khớp bản chép lời, không phải đánh giá ngữ âm hay cao độ.",
    }
