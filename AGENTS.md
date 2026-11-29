# Agent Guide

## Project purpose

HealthTrack AI Demo is a local learning prototype for entering symptoms and
viewing ranked health-condition suggestions. It is not a diagnosis tool. Do not
use or store real patient information.

## Current build

- Synthetic symptom data and the model experiment notebook are present.
- The Flask JSON API predicts conditions and stores explicitly saved results
  in a local SQLite database.
- The browser app provides symptom selection, model suggestions, local save,
  and saved-result lookup.

## Stack and commands

- Python with Flask, scikit-learn, pandas, and SQLite (`sqlite3` from the
  standard library).
- Install dependencies: `python -m pip install -r requirements.txt`
- Generate the dataset when needed: `python model/generate_dataset.py`
- Train the API model and create its artifacts: `python model/train.py`
- Run `notebooks/01_model_experiments.ipynb` to compare candidate models and
  inspect data visualizations.
- Start the local app: `python -m flask --app healthtrack run --debug`
- Open `http://127.0.0.1:5000` for the browser interface.
- Run tests: `python -m pytest tests/ -v`

The API loads `model/artifacts/model.joblib`, `symptoms.json`, and `labels.json`.
The standalone training script fits the Jaccard KNN model chosen from the
notebook's candidate comparison. Do not train the model during a request. If
artifacts are missing or invalid, return the documented service error without
exposing local paths or tracebacks.
Keep the candidate configuration in `model/train.py` aligned with the KNN
configuration in the notebook; update both if the selected approach changes.

## API contract

All API routes return JSON. Requests with a body use
`Content-Type: application/json`.

| Method | Path | Contract |
|---|---|---|
| `GET` | `/api/health` | Returns `{"status":"ok"}` when the process is responding. |
| `GET` | `/api/symptoms` | Returns the supported symptom identifiers. |
| `POST` | `/api/predictions` | Accepts `{"symptoms":["fever","headache"]}` and returns up to five ranked suggestions. |
| `POST` | `/api/results` | Recomputes a prediction and saves it; returns `201` with the result ID, symptoms, suggestions, and UTC creation time. |
| `GET` | `/api/results/<id>` | Returns one saved result for a valid result ID. |

Each suggestion contains a condition and a confidence value between `0` and
`1`. These values are model probabilities, not diagnostic certainty.

Errors use this shape:

```json
{
  "error": {
    "code": "validation_error",
    "message": "Please enter at least one symptom"
  }
}
```

Use `400` for malformed JSON, `415` for a non-JSON request, `422` for invalid
or unknown symptoms, `404` for an unavailable result, and `503` when prediction
or saved-result storage is unavailable. Keep the empty-input message
`Please enter at least one symptom` and prediction failure message
`Unable to predict conditions at this time`.

## Implementation rules

- Validate and normalize all client input at the API boundary. Only accept
  symptom identifiers from the model feature list.
- Keep prediction and persistence logic server-side. Never accept client-
  calculated predictions when saving a result.
- Use the Flask application factory in `healthtrack/__init__.py`; inject
  temporary database paths and stub predictors in tests.
- Store saved results in SQLite at `instance/healthtrack.sqlite3` by default.
  Use parameterized SQL and server-generated UUIDs. Do not add a route that
  lists all saved health results.
- Keep errors consistent and safe: do not return exception details, file paths,
  or stack traces to API clients. Do not log submitted symptoms.
- Keep API JSON field names consistent with the existing camelCase fields such
  as `createdAt`; symptom identifiers remain the model's snake_case feature
  names.
- Ask before changing the API contract, persistence format, or adding a
  dependency.
- Follow the existing Python style, use type hints for public functions, and
  keep validation at request boundaries.

## Tests

Add Flask test-client coverage for each new endpoint, including success,
validation, not-found, and unavailable-service cases as applicable. Use
temporary SQLite files so tests do not alter the local application database.
Run `python -m pytest tests/ -v` before completing backend changes.
Keep the browser interface in the top-level `templates/` and `static/`
directories. Use the existing API contracts; keep DOM rendering safe by using
text nodes rather than inserting API-provided values as HTML. Include loading,
empty, and error states, keep the synthetic-data disclaimer visible, and do not
add external scripts or transmit health data to third parties.

