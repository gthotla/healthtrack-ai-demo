import json

from healthtrack.predictor import SymptomPredictor
from model.generate_dataset import DATASET_PATH
from model.train import train_model


def test_training_script_exports_artifacts_usable_by_predictor(tmp_path):
    summary = train_model(DATASET_PATH, tmp_path)

    assert summary == {
        "model": "knn_jaccard",
        "training_rows": 720,
        "symptom_count": 39,
        "condition_count": 12,
    }
    assert (tmp_path / "model.joblib").is_file()
    assert (tmp_path / "symptoms.json").is_file()
    assert (tmp_path / "labels.json").is_file()

    metadata = json.loads(
        (tmp_path / "training_metadata.json").read_text(encoding="utf-8")
    )
    assert metadata["model"] == "knn_jaccard"
    assert metadata["parameters"]["metric"] == "jaccard"
    assert metadata["parameters"]["n_neighbors"] == 5

    predictions = SymptomPredictor(tmp_path).predict(["fever", "headache"])

    assert len(predictions) == 3
    assert all(0 <= item["confidence"] <= 1 for item in predictions)

