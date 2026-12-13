from __future__ import annotations

import argparse
import json
import unicodedata
from pathlib import Path
from typing import Iterable


def characters(text: str) -> list[str]:
    normalized = unicodedata.normalize("NFKC", text)
    return [character for character in normalized if not character.isspace()]


def edit_distance(reference: Iterable[str], hypothesis: Iterable[str]) -> int:
    ref = list(reference)
    hyp = list(hypothesis)
    previous = list(range(len(hyp) + 1))
    for row, ref_word in enumerate(ref, start=1):
        current = [row]
        for column, hyp_word in enumerate(hyp, start=1):
            current.append(
                min(
                    current[-1] + 1,
                    previous[column] + 1,
                    previous[column - 1] + (ref_word != hyp_word),
                )
            )
        previous = current
    return previous[-1]


def benchmark(rows: list[dict[str, str]]) -> dict[str, float | int]:
    total_errors = reference_words = 0
    for row in rows:
        ref = characters(row["reference"])
        hyp = characters(row["hypothesis"])
        reference_words += len(ref)
        total_errors += edit_distance(ref, hyp)
    cer = total_errors / max(reference_words, 1)
    exact = sum(
        characters(row["reference"]) == characters(row["hypothesis"])
        for row in rows
    )
    return {
        "sampleCount": len(rows),
        "exactMatchRate": exact / max(len(rows), 1),
        "characterErrorRate": cer,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Benchmark Japanese ASR transcripts.")
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--max-cer", type=float, default=0.35)
    args = parser.parse_args()
    rows = json.loads(args.input.read_text(encoding="utf-8"))
    report = benchmark(rows)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    raise SystemExit(1 if report["characterErrorRate"] > args.max_cer else 0)


if __name__ == "__main__":
    main()
