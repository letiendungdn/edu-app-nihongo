from datetime import datetime, timezone

import numpy as np
from sklearn.linear_model import LogisticRegression

from app.main import character_similarity, normalize_japanese
from app.model import card_features, rank_cards
from app.train import synthetic_rows, train_and_save


def test_features_handle_new_card_and_utc_dates() -> None:
    now = datetime(2026, 1, 10, tzinfo=timezone.utc)
    features = card_features(
        {
            "interval": 0,
            "repetitions": 0,
            "easeFactor": 2.5,
            "correctCount": 0,
            "wrongCount": 0,
            "lastReviewedAt": None,
            "nextReviewAt": None,
        },
        now,
    )
    assert features == [0.0, 0.0, 0.0, 2.5, 0.0, 0.0]


def test_rank_cards_places_high_risk_first() -> None:
    estimator = LogisticRegression().fit(
        [[0.0], [1.0], [2.0], [3.0]], [0, 0, 1, 1]
    )

    class OneFeatureEstimator:
        def predict_proba(self, rows: list[list[float]]) -> np.ndarray:
            return estimator.predict_proba([[row[0]] for row in rows])

    now = datetime(2026, 1, 10, tzinfo=timezone.utc)
    cards = [
        {
            "vocabId": 1,
            "interval": 0,
            "repetitions": 0,
            "easeFactor": 2.5,
            "correctCount": 0,
            "wrongCount": 0,
        },
        {
            "vocabId": 2,
            "interval": 20,
            "repetitions": 10,
            "easeFactor": 2.5,
            "correctCount": 1,
            "wrongCount": 9,
        },
    ]
    ranked = rank_cards(cards, OneFeatureEstimator(), now)
    assert ranked[0]["vocabId"] == 2
    assert 0 <= ranked[0]["recallRisk"] <= 1


def test_transcript_similarity_normalizes_japanese_punctuation() -> None:
    assert normalize_japanese(" こんにちは。 ") == "こんにちは"
    assert character_similarity("こんにちは。", "こんにちは") == 1.0
    assert character_similarity("こんにちは", "こんばんは") < 1.0


def test_synthetic_training_writes_metrics_and_versioned_artifact(tmp_path) -> None:
    features, labels = synthetic_rows(seed=12, count=500)
    artifact = train_and_save(
        features,
        labels,
        tmp_path / "srs-model.joblib",
        source="synthetic",
    )
    assert artifact["version"].startswith("srs-logreg-v1-")
    assert artifact["metrics"]["evaluation_samples"] == 100
    assert (tmp_path / "srs-model.metrics.json").is_file()
