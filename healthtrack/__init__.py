"""Flask application factory for the HealthTrack API."""

from collections.abc import Mapping
from pathlib import Path

from flask import Flask, jsonify, render_template
from werkzeug.exceptions import HTTPException, InternalServerError

from .api import api
from .errors import APIError
from .predictor import PredictionUnavailable, SymptomPredictor
from .storage import ResultStoreUnavailable, SQLiteResultStore


def create_app(test_config: Mapping[str, object] | None = None) -> Flask:
    """Create and configure the Flask application."""
    project_root = Path(__file__).resolve().parents[1]
    app = Flask(
        __name__,
        instance_relative_config=True,
        template_folder=str(project_root / "templates"),
        static_folder=str(project_root / "static"),
    )
    app.config.from_mapping(
        DATABASE_PATH=str(Path(app.instance_path) / "healthtrack.sqlite3"),
        ARTIFACTS_DIR=str(project_root / "model" / "artifacts"),
        MAX_CONTENT_LENGTH=16 * 1024,
    )
    if test_config:
        app.config.update(test_config)

    Path(app.instance_path).mkdir(parents=True, exist_ok=True)
    Path(app.config["DATABASE_PATH"]).parent.mkdir(parents=True, exist_ok=True)

    result_store = SQLiteResultStore(app.config["DATABASE_PATH"])
    result_store.initialize()
    predictor = app.config.get("PREDICTOR")
    if predictor is None:
        predictor = SymptomPredictor(app.config["ARTIFACTS_DIR"])

    app.extensions["healthtrack_result_store"] = result_store
    app.extensions["healthtrack_predictor"] = predictor
    app.register_blueprint(api)

    @app.get("/")
    def index():
        return render_template("index.html")

    @app.get("/history")
    def history_page():
        return render_template("history.html")

    @app.errorhandler(APIError)
    def handle_api_error(error):
        body = {"code": error.code, "message": error.message}
        if error.details is not None:
            body["details"] = error.details
        return jsonify({"error": body}), error.status_code

    @app.errorhandler(PredictionUnavailable)
    def handle_prediction_unavailable(error):
        app.logger.error("Prediction service unavailable: %s", error)
        return (
            jsonify(
                {
                    "error": {
                        "code": "prediction_unavailable",
                        "message": "Unable to predict conditions at this time",
                    }
                }
            ),
            503,
        )

    @app.errorhandler(ResultStoreUnavailable)
    def handle_result_store_unavailable(error):
        app.logger.error("Saved-result storage unavailable: %s", error)
        return (
            jsonify(
                {
                    "error": {
                        "code": "storage_unavailable",
                        "message": "Saved results are temporarily unavailable",
                    }
                }
            ),
            503,
        )

    @app.errorhandler(HTTPException)
    def handle_http_error(error):
        error_details = {
            400: ("bad_request", "Malformed JSON request"),
            404: ("not_found", "Resource not found"),
            405: ("method_not_allowed", "Method not allowed"),
            413: ("request_too_large", "Request body is too large"),
            415: ("unsupported_media_type", "Content-Type must be application/json"),
        }
        status_code = error.code or 500
        code, message = error_details.get(
            status_code,
            ("http_error", "The request could not be completed"),
        )
        return jsonify({"error": {"code": code, "message": message}}), status_code

    @app.errorhandler(InternalServerError)
    def handle_internal_error(_error):
        return (
            jsonify(
                {
                    "error": {
                        "code": "internal_error",
                        "message": "An internal server error occurred",
                    }
                }
            ),
            500,
        )

    @app.after_request
    def add_api_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault("Cache-Control", "no-store")
        return response

    return app
