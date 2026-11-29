"""Load model artifacts and return ranked condition probabilities."""

import json
from pathlib import Path
import pickle
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.exceptions import NotFittedError


class PredictionUnavailable(Exception):
    """Raised when the model cannot safely return usable predictions."""


class SymptomPredictor:
    def __init__(self, artifacts_dir: str | Path) -> None:
        self.artifacts_dir = Path(artifacts_dir)
        self._model: Any | None = None
        self._symptoms: list[str] | None = None
        self._labels: list[str] | None = None

    @property
    def symptoms(self) -> tuple[str, ...]:
        self._load_artifacts()
        return tuple(self._symptoms)

    def predict(self, symptoms: list[str]) -> list[dict[str, str | float]]:
        self._load_artifacts()
        symptom_set = set(symptoms)
        feature_vector = pd.DataFrame(
            [[name in symptom_set for name in self._symptoms]],
            columns=self._symptoms,
            dtype=bool,
        )

        try:
            probabilities = np.asarray(
                self._model.predict_proba(feature_vector)[0],
                dtype=float,
            )
        except (
            AttributeError,
            IndexError,
            NotFittedError,
            TypeError,
            ValueError,
        ) as error:
            raise PredictionUnavailable("Model inference failed") from error

        if (
            probabilities.ndim != 1
            or len(probabilities) != len(self._labels)
            or len(probabilities) < 3
            or not np.isfinite(probabilities).all()
            or (probabilities < 0).any()
            or (probabilities > 1).any()
            or not np.isclose(probabilities.sum(), 1.0, atol=1e-4)
        ):
            raise PredictionUnavailable("Model returned invalid probabilities")

        ranked_indices = np.argsort(probabilities)[::-1][:5]
        return [
            {
                "condition": self._labels[index],
                "confidence": round(float(probabilities[index]), 4),
            }
            for index in ranked_indices
        ]

    def _load_artifacts(self) -> None:
        if self._model is not None:
            return

        try:
            with (self.artifacts_dir / "symptoms.json").open(
                encoding="utf-8"
            ) as source:
                symptoms = json.load(source)
            with (self.artifacts_dir / "labels.json").open(
                encoding="utf-8"
            ) as source:
                labels = json.load(source)
            model = joblib.load(self.artifacts_dir / "model.joblib")
        except (
            AttributeError,
            EOFError,
            ImportError,
            OSError,
            pickle.UnpicklingError,
            TypeError,
            ValueError,
        ) as error:
            raise PredictionUnavailable("Model artifacts could not be loaded") from error

        if (
            not isinstance(symptoms, list)
            or not symptoms
            or any(not isinstance(item, str) for item in symptoms)
            or len(set(symptoms)) != len(symptoms)
            or not isinstance(labels, list)
            or len(labels) < 3
            or any(not isinstance(item, str) for item in labels)
            or not hasattr(model, "predict_proba")
            or not hasattr(model, "classes_")
        ):
            raise PredictionUnavailable("Model artifacts are incomplete")

        model_labels = [str(label) for label in model.classes_]
        if set(model_labels) != set(labels):
            raise PredictionUnavailable("Model labels do not match metadata")

        feature_count = getattr(model, "n_features_in_", len(symptoms))
        if feature_count != len(symptoms):
            raise PredictionUnavailable("Model features do not match metadata")

        self._model = model
        self._symptoms = symptoms
        self._labels = model_labels
