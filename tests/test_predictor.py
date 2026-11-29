import json
import warnings

import joblib
import numpy as np
from sklearn.exceptions import DataConversionWarning
from sklearn.neighbors import KNeighborsClassifier

from healthtrack.predictor import SymptomPredictor


def test_jaccard_prediction_uses_boolean_features_without_conversion_warnings(
    tmp_path,
):
    model = KNeighborsClassifier(n_neighbors=1, metric="jaccard")
    model.fit(
        np.array([[1, 0], [0, 1], [1, 1]], dtype=bool),
        np.array(["Condition A", "Condition B", "Condition C"]),
    )
    joblib.dump(model, tmp_path / "model.joblib")
    (tmp_path / "symptoms.json").write_text(
        json.dumps(["cough", "fever"]),
        encoding="utf-8",
    )
    (tmp_path / "labels.json").write_text(
        json.dumps(["Condition A", "Condition B", "Condition C"]),
        encoding="utf-8",
    )
    predictor = SymptomPredictor(tmp_path)

    with warnings.catch_warnings(record=True) as captured:
        warnings.simplefilter("always")
        predictions = predictor.predict(["cough"])

    assert len(predictions) == 3
    assert not any(
        issubclass(warning.category, DataConversionWarning)
        for warning in captured
    )
