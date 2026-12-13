from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
from datetime import datetime, timezone
from pathlib import Path
from random import Random
from typing import Any

import joblib
import numpy as np
import psycopg
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    brier_score_loss,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from app.model import FEATURE_NAMES


MIN_REAL_EVENTS = 200
MIN_REAL_LEARNERS = 5


def _sigmoid(value: float) -> float:
    return 1 / (1 + np.exp(-value))


def synthetic_rows(seed: int = 2026, count: int = 4000) -> tuple[list[list[float]], list[int]]:
    rng = Random(seed)
    features: list[list[float]] = []
    labels: list[int] = []
    for _ in range(count):
        interval = rng.randint(0, 180)
        wrong_ratio = rng.random()
        repetitions = rng.randint(0, 20)
        ease_factor = rng.uniform(1.3, 3.2)
        overdue_days = rng.uniform(0, 45)
        days_since_review = rng.uniform(0, 120)
        row = [
            np.log1p(interval),
            wrong_ratio,
            np.log1p(repetitions),
            ease_factor,
            overdue_days,
            days_since_review,
        ]
        logit = (
            -2.0
            + 0.28 * row[0]
            + 1.35 * wrong_ratio
            - 0.42 * row[2]
            - 0.55 * (ease_factor - 2.0)
            + 0.025 * overdue_days
            + 0.012 * days_since_review
        )
        features.append(row)
        labels.append(int(rng.random() < _sigmoid(logit)))
    return features, labels


def consented_database_rows(database_url: str) -> tuple[list[list[float]], list[int], int]:
    query = """
        SELECT e."intervalBefore", e."wrongCountBefore",
               e."correctCountBefore", e."repetitionsBefore",
               e."easeFactorBefore", e."overdueDaysBefore",
               e."daysSinceReviewBefore", e."quality", e."userId"
        FROM "MlStudyEvent" e
        JOIN "MlConsent" c ON c."userId" = e."userId"
        WHERE c."enabled" = TRUE
        ORDER BY e."occurredAt", e."id"
    """
    with psycopg.connect(database_url) as connection:
        rows = connection.execute(query).fetchall()
    learner_count = len({row[8] for row in rows})
    if len(rows) < MIN_REAL_EVENTS or learner_count < MIN_REAL_LEARNERS:
        raise ValueError(
            f"Need at least {MIN_REAL_EVENTS} opted-in reviews from "
            f"{MIN_REAL_LEARNERS} learners; found {len(rows)} reviews "
            f"from {learner_count} learners."
        )

    features = []
    labels = []
    for interval, wrong, correct, repetitions, ease, overdue, elapsed, quality, _ in rows:
        total_reviews = wrong + correct
        features.append(
            [
                np.log1p(max(0, interval)),
                wrong / total_reviews if total_reviews else 0.0,
                np.log1p(max(0, repetitions)),
                ease,
                overdue,
                elapsed,
            ]
        )
        labels.append(int(quality < 3))
    return features, labels, learner_count


def train_and_save(
    features: list[list[float]],
    labels: list[int],
    output: Path,
    source: str,
    learner_count: int | None = None,
) -> dict[str, Any]:
    split = int(len(labels) * 0.8)
    if split < 2 or len(set(labels[:split])) < 2 or len(set(labels[split:])) < 2:
        raise ValueError("Both chronological train and evaluation splits need both outcomes.")

    estimator = make_pipeline(
        StandardScaler(),
        LogisticRegression(max_iter=1000, class_weight="balanced", random_state=2026),
    )
    estimator.fit(features[:split], labels[:split])
    predictions = estimator.predict_proba(features[split:])[:, 1]
    predicted_labels = (predictions >= 0.5).astype(int)
    metrics = {
        "roc_auc": round(float(roc_auc_score(labels[split:], predictions)), 4),
        "accuracy": round(float(accuracy_score(labels[split:], predicted_labels)), 4),
        "precision": round(float(precision_score(labels[split:], predicted_labels, zero_division=0)), 4),
        "recall": round(float(recall_score(labels[split:], predicted_labels, zero_division=0)), 4),
        "brier_score": round(float(brier_score_loss(labels[split:], predictions)), 4),
        "train_samples": split,
        "evaluation_samples": len(labels) - split,
    }
    trained_at = datetime.now(timezone.utc)
    artifact = {
        "estimator": estimator,
        "features": list(FEATURE_NAMES),
        "version": f"srs-logreg-v1-{trained_at.strftime('%Y%m%dT%H%M%SZ')}",
        "source": source,
        "dataset_hash": hashlib.sha256(
            json.dumps(
                {"features": features, "labels": labels},
                separators=(",", ":"),
            ).encode("utf-8")
        ).hexdigest(),
        "trained_at": trained_at.isoformat(),
        "learner_count": learner_count,
        "metrics": metrics,
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(artifact, output)
    versioned_output = output.parent / f"{artifact['version']}.joblib"
    if versioned_output != output:
        temporary_versioned = versioned_output.with_suffix(".joblib.tmp")
        shutil.copyfile(output, temporary_versioned)
        temporary_versioned.replace(versioned_output)
    output.with_suffix(".metrics.json").write_text(
        json.dumps({key: value for key, value in artifact.items() if key != "estimator"}, indent=2)
        + "\n",
        encoding="utf-8",
    )
    return artifact


def main() -> None:
    parser = argparse.ArgumentParser(description="Train the SRS recall-risk ranker.")
    parser.add_argument("--source", choices=("synthetic", "consented-db"), default="synthetic")
    parser.add_argument("--output", type=Path, default=Path("models/srs-model.joblib"))
    args = parser.parse_args()

    learner_count = None
    if args.source == "synthetic":
        features, labels = synthetic_rows()
    else:
        database_url = os.environ.get("DATABASE_URL")
        if not database_url:
            raise ValueError("DATABASE_URL is required for --source consented-db.")
        features, labels, learner_count = consented_database_rows(database_url)

    artifact = train_and_save(
        features, labels, args.output, args.source, learner_count=learner_count
    )
    print(json.dumps({key: value for key, value in artifact.items() if key != "estimator"}, indent=2))


if __name__ == "__main__":
    main()
