"""JSON routes for symptom prediction and saved results."""

from datetime import datetime, timezone
import uuid

from flask import Blueprint, current_app, jsonify, request

from .errors import APIError
from .predictor import PredictionUnavailable
from .storage import ResultStoreUnavailable

api = Blueprint("api", __name__)


def _validated_symptoms() -> list[str]:
    if not request.is_json:
        raise APIError(
            415,
            "unsupported_media_type",
            "Content-Type must be application/json",
        )

    payload = request.get_json()
    if not isinstance(payload, dict):
        raise APIError(422, "validation_error", "Request body must be a JSON object")

    raw_symptoms = payload.get("symptoms")
    if raw_symptoms is None or raw_symptoms == []:
        raise APIError(
            422,
            "validation_error",
            "Please enter at least one symptom",
        )
    if not isinstance(raw_symptoms, list):
        raise APIError(422, "validation_error", "Symptoms must be an array")
    if any(not isinstance(item, str) or not item.strip() for item in raw_symptoms):
        raise APIError(
            422,
            "validation_error",
            "Each symptom must be a non-empty string",
        )

    symptoms = list(dict.fromkeys(item.strip().lower() for item in raw_symptoms))
    known_symptoms = set(
        current_app.extensions["healthtrack_predictor"].symptoms
    )
    unknown_symptoms = sorted(set(symptoms) - known_symptoms)
    if unknown_symptoms:
        raise APIError(
            422,
            "unknown_symptoms",
            "One or more symptoms are not supported",
            {"unknownSymptoms": unknown_symptoms},
        )

    return symptoms


def _make_predictions(symptoms: list[str]) -> list[dict[str, str | float]]:
    predictor = current_app.extensions["healthtrack_predictor"]
    predictions = predictor.predict(symptoms)
    if not isinstance(predictions, list) or len(predictions) < 3:
        raise PredictionUnavailable("The model returned fewer than three predictions")
    return predictions[:5]


@api.get("/api/health")
def health():
    """Return liveness status without exposing local configuration."""
    return jsonify({"status": "ok"})


@api.get("/api/symptoms")
def symptoms():
    predictor = current_app.extensions["healthtrack_predictor"]
    return jsonify({"symptoms": sorted(predictor.symptoms)})


@api.post("/api/predictions")
def predict():
    selected_symptoms = _validated_symptoms()
    predictions = _make_predictions(selected_symptoms)
    return jsonify({"predictions": predictions})


@api.post("/api/results")
def save_result():
    selected_symptoms = _validated_symptoms()
    predictions = _make_predictions(selected_symptoms)
    saved_result = {
        "id": str(uuid.uuid4()),
        "symptoms": selected_symptoms,
        "predictions": predictions,
        "createdAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
    }

    result_store = current_app.extensions["healthtrack_result_store"]
    try:
        result_store.save(saved_result)
    except ResultStoreUnavailable as error:
        current_app.logger.exception("Could not save result")
        raise APIError(
            503,
            "storage_unavailable",
            "Saved results are temporarily unavailable",
        ) from error

    return jsonify(saved_result), 201


@api.get("/api/results/<result_id>")
def get_result(result_id):
    try:
        canonical_id = str(uuid.UUID(result_id))
    except (ValueError, AttributeError):
        raise APIError(404, "not_found", "Saved result was not found") from None

    result_store = current_app.extensions["healthtrack_result_store"]
    try:
        saved_result = result_store.get(canonical_id)
    except ResultStoreUnavailable as error:
        current_app.logger.exception("Could not retrieve saved result")
        raise APIError(
            503,
            "storage_unavailable",
            "Saved results are temporarily unavailable",
        ) from error

    if saved_result is None:
        raise APIError(404, "not_found", "Saved result was not found")
    return jsonify(saved_result)
