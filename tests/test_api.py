import uuid

import pytest

from healthtrack import create_app
from healthtrack.predictor import PredictionUnavailable


class StubPredictor:
    symptoms = ("cough", "fever", "headache")

    def __init__(self):
        self.received_symptoms = None
        self.unavailable = False

    def predict(self, symptoms):
        self.received_symptoms = symptoms
        if self.unavailable:
            raise PredictionUnavailable("model unavailable")
        return [
            {"condition": "Flu-like illness", "confidence": 0.72},
            {"condition": "Common cold", "confidence": 0.18},
            {"condition": "Sinus congestion", "confidence": 0.10},
        ]


@pytest.fixture
def predictor():
    return StubPredictor()


@pytest.fixture
def app(tmp_path, predictor):
    return create_app(
        {
            "TESTING": True,
            "DATABASE_PATH": str(tmp_path / "results.sqlite3"),
            "PREDICTOR": predictor,
        }
    )


@pytest.fixture
def client(app):
    return app.test_client()


def assert_api_error(response, status_code, error_code, message=None):
    assert response.status_code == status_code
    assert response.is_json
    assert response.json["error"]["code"] == error_code
    if message is not None:
        assert response.json["error"]["message"] == message


def test_health_endpoint_returns_json_status(client):
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json == {"status": "ok"}
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["Cache-Control"] == "no-store"


def test_home_page_serves_accessible_app_shell(client):
    response = client.get("/")

    assert response.status_code == 200
    assert response.mimetype == "text/html"
    assert 'name="viewport"' in response.get_data(as_text=True)
    assert 'id="symptom-form"' in response.get_data(as_text=True)
    assert "HealthTrack AI" in response.get_data(as_text=True)


def test_home_page_serves_frontend_assets(client):
    stylesheet = client.get("/static/app.css")
    script = client.get("/static/app.js")

    assert stylesheet.status_code == 200
    assert stylesheet.mimetype == "text/css"
    assert script.status_code == 200
    assert script.mimetype in ("application/javascript", "text/javascript")


def test_symptoms_endpoint_returns_sorted_model_features(client):
    response = client.get("/api/symptoms")

    assert response.status_code == 200
    assert response.json == {"symptoms": ["cough", "fever", "headache"]}


def test_prediction_endpoint_returns_ranked_conditions(client, predictor):
    response = client.post(
        "/api/predictions",
        json={"symptoms": [" FEVER ", "headache"]},
    )

    assert response.status_code == 200
    assert response.json["predictions"][0]["condition"] == "Flu-like illness"
    assert len(response.json["predictions"]) >= 3
    assert all(
        0 <= item["confidence"] <= 1
        for item in response.json["predictions"]
    )
    assert predictor.received_symptoms == ["fever", "headache"]


def test_prediction_endpoint_rejects_empty_symptoms(client):
    response = client.post("/api/predictions", json={"symptoms": []})

    assert_api_error(
        response,
        422,
        "validation_error",
        "Please enter at least one symptom",
    )


def test_prediction_endpoint_rejects_unknown_symptoms(client):
    response = client.post(
        "/api/predictions",
        json={"symptoms": ["fever", "unknown_symptom"]},
    )

    assert_api_error(response, 422, "unknown_symptoms")
    assert response.json["error"]["details"]["unknownSymptoms"] == [
        "unknown_symptom"
    ]


def test_prediction_endpoint_requires_json(client):
    response = client.post(
        "/api/predictions",
        data="symptoms=fever",
        content_type="text/plain",
    )

    assert_api_error(response, 415, "unsupported_media_type")


def test_prediction_endpoint_reports_malformed_json(client):
    response = client.post(
        "/api/predictions",
        data='{"symptoms":',
        content_type="application/json",
    )

    assert_api_error(response, 400, "bad_request")


def test_prediction_endpoint_handles_unavailable_model(client, predictor):
    predictor.unavailable = True

    response = client.post(
        "/api/predictions",
        json={"symptoms": ["fever"]},
    )

    assert_api_error(
        response,
        503,
        "prediction_unavailable",
        "Unable to predict conditions at this time",
    )


def test_save_endpoint_rejects_empty_symptoms(client):
    response = client.post("/api/results", json={"symptoms": []})

    assert_api_error(
        response,
        422,
        "validation_error",
        "Please enter at least one symptom",
    )


def test_save_endpoint_does_not_save_when_prediction_is_unavailable(
    client, predictor
):
    predictor.unavailable = True

    response = client.post("/api/results", json={"symptoms": ["fever"]})

    assert_api_error(
        response,
        503,
        "prediction_unavailable",
        "Unable to predict conditions at this time",
    )


def test_save_endpoint_recomputes_instead_of_trusting_client_predictions(client):
    response = client.post(
        "/api/results",
        json={
            "symptoms": ["fever"],
            "predictions": [
                {"condition": "Client-supplied result", "confidence": 1.0}
            ],
        },
    )

    assert response.status_code == 201
    assert response.json["predictions"][0]["condition"] == "Flu-like illness"
    assert all(
        prediction["condition"] != "Client-supplied result"
        for prediction in response.json["predictions"]
    )


def test_save_and_retrieve_endpoints_use_sqlite(client, app):
    saved_response = client.post(
        "/api/results",
        json={"symptoms": ["fever", "headache"]},
    )

    assert saved_response.status_code == 201
    saved = saved_response.json
    uuid.UUID(saved["id"])
    assert saved["symptoms"] == ["fever", "headache"]
    assert len(saved["predictions"]) == 3
    assert saved["createdAt"].endswith("Z")

    reloaded_app = create_app(
        {
            "TESTING": True,
            "DATABASE_PATH": app.config["DATABASE_PATH"],
            "PREDICTOR": StubPredictor(),
        }
    )
    retrieved_response = reloaded_app.test_client().get(
        f"/api/results/{saved['id']}"
    )

    assert retrieved_response.status_code == 200
    assert retrieved_response.json == saved


def test_retrieve_endpoint_returns_not_found_for_unknown_id(client):
    response = client.get(f"/api/results/{uuid.uuid4()}")

    assert_api_error(response, 404, "not_found")


def test_retrieve_endpoint_rejects_malformed_id(client):
    response = client.get("/api/results/not-a-uuid")

    assert_api_error(response, 404, "not_found")


def test_symptom_catalog_returns_safe_error_when_artifacts_are_missing(tmp_path):
    app = create_app(
        {
            "TESTING": True,
            "DATABASE_PATH": str(tmp_path / "results.sqlite3"),
            "ARTIFACTS_DIR": str(tmp_path / "missing-artifacts"),
        }
    )

    response = app.test_client().get("/api/symptoms")

    assert_api_error(
        response,
        503,
        "prediction_unavailable",
        "Unable to predict conditions at this time",
    )


def test_history_page_returns_html(client):
    response = client.get("/history")

    assert response.status_code == 200
    assert response.mimetype == "text/html"
    assert "Recent symptom queries" in response.get_data(as_text=True)
    assert 'id="history-list-page"' in response.get_data(as_text=True)


def test_frontend_serves_split_history_asset(client):
    script = client.get("/static/history.js")

    assert script.status_code == 200
    assert script.mimetype in ("application/javascript", "text/javascript")
    assert "stitch-history-card" in script.get_data(as_text=True)
