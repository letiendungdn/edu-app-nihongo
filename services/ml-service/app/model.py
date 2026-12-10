from __future__ import annotations

from datetime import datetime, timezone
from math import log1p
from typing import Any


FEATURE_NAMES = (
    "log_interval",
    "wrong_ratio",
    "log_repetitions",
    "ease_factor",
    "overdue_days",
    "days_since_review",
)


def _date(value: str | None) -> datetime | None:
    if not value:
        return None
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed


def card_features(card: dict[str, Any], now: datetime) -> list[float]:
    next_review_at = _date(card.get("nextReviewAt"))
    last_reviewed_at = _date(card.get("lastReviewedAt"))
    correct = max(0, int(card.get("correctCount", 0)))
    wrong = max(0, int(card.get("wrongCount", 0)))
    total_reviews = correct + wrong
    wrong_ratio = wrong / total_reviews if total_reviews else 0.0
    overdue_days = (
        max(0.0, (now - next_review_at).total_seconds() / 86_400)
        if next_review_at
        else 0.0
    )
    days_since_review = (
        max(0.0, (now - last_reviewed_at).total_seconds() / 86_400)
        if last_reviewed_at
        else 0.0
    )
    return [
        log1p(max(0, int(card.get("interval", 0)))),
        wrong_ratio,
        log1p(max(0, int(card.get("repetitions", 0)))),
        float(card.get("easeFactor", 2.5)),
        overdue_days,
        days_since_review,
    ]


def rank_cards(
    cards: list[dict[str, Any]], estimator: Any, now: datetime
) -> list[dict[str, Any]]:
    if not cards:
        return []

    probabilities = estimator.predict_proba(
        [card_features(card, now) for card in cards]
    )[:, 1]
    ranked = []
    for card, probability in zip(cards, probabilities, strict=True):
        risk = float(probability)
        overdue_days = card_features(card, now)[4]
        ranked.append(
            {
                **card,
                "recallRisk": round(risk, 4),
                "priority": round(risk * 100 + min(overdue_days, 30) * 0.25, 2),
                "reason": (
                    "Ôn sớm để giảm nguy cơ quên"
                    if risk >= 0.65
                    else "Thẻ đến hạn theo lịch ôn"
                ),
            }
        )
    return sorted(ranked, key=lambda item: item["priority"], reverse=True)
