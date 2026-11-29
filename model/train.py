"""Train the symptom model used by the Flask API."""

from __future__ import annotations

import json
from pathlib import Path
from typing import TypedDict

import joblib
import numpy as np
import pandas as pd
from sklearn.neighbors import KNeighborsClassifier

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATASET_PATH = PROJECT_ROOT / "data" / "mock_symptoms.csv"
ARTIFACTS_DIR = PROJECT_ROOT / "model" / "artifacts"
TARGET_COLUMN = "prognosis"
MODEL_PARAMETERS = {
    "n_neighbors": 5,
    "weights": "distance",
    "metric": "jaccard",
    "algorithm": "brute",
}


class TrainingSummary(TypedDict):
    model: str
    training_rows: int
    symptom_count: int
    condition_count: int


def train_model(
    dataset_path: str | Path = DATASET_PATH,
    artifacts_dir: str | Path = ARTIFACTS_DIR,
) -> TrainingSummary:
    """Fit the selected classifier and write artifacts consumed by the API."""
    dataset_path = Path(dataset_path)
    artifacts_dir = Path(artifacts_dir)
    if not dataset_path.is_file():
        raise FileNotFoundError(
            f"Training data not found at {dataset_path}. "
            "Generate it with `python model/generate_dataset.py`."
        )

    data = pd.read_csv(dataset_path)
    if TARGET_COLUMN not in data.columns:
        raise ValueError(f"Training data must include a {TARGET_COLUMN!r} column")
    if data.empty or data.isna().any().any():
        raise ValueError("Training data must contain rows without missing values")

    feature_names = [column for column in data.columns if column != TARGET_COLUMN]
    if not feature_names:
        raise ValueError("Training data must include at least one symptom feature")

    feature_data = data[feature_names]
    if not np.isin(feature_data.to_numpy(), [0, 1]).all():
        raise ValueError("Symptom features must contain only binary 0/1 values")
    if not feature_data.astype(bool).any(axis=1).all():
        raise ValueError("Each training row must include at least one symptom")

    labels = data[TARGET_COLUMN].astype(str).str.strip()
    if labels.eq("").any():
        raise ValueError("Condition labels must be non-empty")
    condition_names = sorted(labels.unique().tolist())
    if len(condition_names) < 3:
        raise ValueError("Training data must include at least three conditions")
    if len(data) < MODEL_PARAMETERS["n_neighbors"]:
        raise ValueError(
            f"Training data must include at least "
            f"{MODEL_PARAMETERS['n_neighbors']} rows"
        )

    model = KNeighborsClassifier(**MODEL_PARAMETERS)
    model.fit(feature_data.astype(bool), labels)

    artifacts_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, artifacts_dir / "model.joblib")
    (artifacts_dir / "symptoms.json").write_text(
        json.dumps(feature_names, indent=2) + "\n",
        encoding="utf-8",
    )
    (artifacts_dir / "labels.json").write_text(
        json.dumps(condition_names, indent=2) + "\n",
        encoding="utf-8",
    )
    metadata = {
        "model": "knn_jaccard",
        "parameters": MODEL_PARAMETERS,
        "training_rows": int(len(data)),
        "symptom_count": len(feature_names),
        "condition_count": len(condition_names),
        "condition_counts": {
            condition: int(count)
            for condition, count in labels.value_counts().sort_index().items()
        },
    }
    (artifacts_dir / "training_metadata.json").write_text(
        json.dumps(metadata, indent=2) + "\n",
        encoding="utf-8",
    )

    return {
        "model": "knn_jaccard",
        "training_rows": int(len(data)),
        "symptom_count": len(feature_names),
        "condition_count": len(condition_names),
    }


if __name__ == "__main__":
    summary = train_model()
    print(
        "Trained {model} on {training_rows} rows, {symptom_count} symptoms, "
        "and {condition_count} conditions.".format(**summary)
    )
    print(f"Artifacts written to {ARTIFACTS_DIR}")
