"""Generate the reproducible synthetic dataset used by the demo."""

from __future__ import annotations

import csv
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATASET_PATH = ROOT / "data" / "mock_symptoms.csv"
RANDOM_SEED = 42
ROWS_PER_CONDITION = 60
CORE_PROBABILITY = 0.78
SUPPORTING_PROBABILITY = 0.42
BACKGROUND_PROBABILITY = 0.025

PROFILES: dict[str, dict[str, tuple[str, ...]]] = {
    "Common cold": {
        "core": ("runny_nose", "sore_throat", "cough", "sneezing"),
        "supporting": ("fatigue", "nasal_congestion", "headache"),
    },
    "Seasonal allergies": {
        "core": ("sneezing", "itchy_eyes", "runny_nose", "watery_eyes"),
        "supporting": ("nasal_congestion", "cough", "headache"),
    },
    "Flu-like illness": {
        "core": ("fever", "chills", "body_aches", "fatigue"),
        "supporting": ("cough", "headache", "sore_throat", "nausea"),
    },
    "Tension headache": {
        "core": ("headache", "neck_tension", "stress"),
        "supporting": ("fatigue", "light_sensitivity", "nausea"),
    },
    "Migraine-like headache": {
        "core": ("headache", "light_sensitivity", "sound_sensitivity", "nausea"),
        "supporting": ("visual_disturbance", "dizziness", "fatigue"),
    },
    "Indigestion": {
        "core": ("heartburn", "bloating", "stomach_pain"),
        "supporting": ("nausea", "vomiting", "fatigue"),
    },
    "Stomach bug": {
        "core": ("diarrhea", "vomiting", "stomach_cramps", "nausea"),
        "supporting": ("fever", "fatigue", "stomach_pain"),
    },
    "Skin irritation": {
        "core": ("itching", "skin_rash", "redness", "dry_skin"),
        "supporting": ("nodal_skin_eruptions", "scaling_skin", "fatigue"),
    },
    "Eye irritation": {
        "core": ("eye_redness", "itchy_eyes", "watery_eyes", "eye_discharge"),
        "supporting": ("headache", "nasal_congestion", "fatigue"),
    },
    "Urinary irritation": {
        "core": ("painful_urination", "frequent_urination", "lower_abdominal_pain"),
        "supporting": ("fever", "fatigue", "stomach_pain"),
    },
    "Sinus congestion": {
        "core": ("nasal_congestion", "facial_pressure", "headache", "runny_nose"),
        "supporting": ("cough", "sore_throat", "fatigue"),
    },
    "Muscle strain": {
        "core": ("muscle_pain", "limited_movement", "body_aches"),
        "supporting": ("neck_tension", "fatigue", "headache"),
    },
}

CONDITIONS = tuple(PROFILES)
SYMPTOMS = tuple(
    sorted(
        {
            symptom
            for profile in PROFILES.values()
            for symptom_group in profile.values()
            for symptom in symptom_group
        }
    )
)


def generate_rows(
    rows_per_condition: int = ROWS_PER_CONDITION,
    seed: int = RANDOM_SEED,
) -> list[dict[str, int | str]]:
    """Return balanced binary symptom rows generated from the profiles."""
    if rows_per_condition < 1:
        raise ValueError("rows_per_condition must be at least 1")

    rng = random.Random(seed)
    rows: list[dict[str, int | str]] = []
    seen_vectors: set[tuple[int, ...]] = set()

    for condition, profile in PROFILES.items():
        core = set(profile["core"])
        supporting = set(profile["supporting"])
        for _ in range(rows_per_condition):
            while True:
                row: dict[str, int | str] = {}
                for symptom in SYMPTOMS:
                    if symptom in core:
                        probability = CORE_PROBABILITY
                    elif symptom in supporting:
                        probability = SUPPORTING_PROBABILITY
                    else:
                        probability = BACKGROUND_PROBABILITY
                    row[symptom] = int(rng.random() < probability)

                if not any(row.values()):
                    row[rng.choice(profile["core"])] = 1

                vector = tuple(int(row[symptom]) for symptom in SYMPTOMS)
                if vector not in seen_vectors:
                    seen_vectors.add(vector)
                    break

            row["prognosis"] = condition
            rows.append(row)

    return rows


def write_dataset(
    path: Path = DATASET_PATH,
    rows_per_condition: int = ROWS_PER_CONDITION,
    seed: int = RANDOM_SEED,
) -> Path:
    """Write generated rows as CSV and return the output path."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fieldnames = [*SYMPTOMS, "prognosis"]

    with path.open("w", newline="", encoding="utf-8") as output:
        writer = csv.DictWriter(output, fieldnames=fieldnames, lineterminator="\n")
        writer.writeheader()
        writer.writerows(generate_rows(rows_per_condition, seed))

    return path


if __name__ == "__main__":
    output_path = write_dataset()
    print(
        f"Generated {len(CONDITIONS) * ROWS_PER_CONDITION} rows "
        f"({len(CONDITIONS)} labels, {len(SYMPTOMS)} symptoms) at {output_path}"
    )
