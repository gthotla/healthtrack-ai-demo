# HealthTrack AI Demo

A learning prototype that turns selected symptoms into ranked condition
suggestions using a locally loaded model. It is intended to help organize
symptoms before speaking with a healthcare professional; it is not a diagnosis
or a replacement for medical care.

## Project status

The synthetic dataset workflow, Flask JSON API, browser symptom form, prediction
results, and saved-result lookup are implemented.

## Quick start

From the project root, install the dependencies:

```powershell
python -m pip install -r requirements.txt
```

Train the model artifacts used by the API:

```powershell
python model/train.py
```

The script fits the Jaccard KNN selected in the model notebook using the
complete synthetic dataset and writes the model and metadata under
`model/artifacts/`. Metrics (5-fold CV, 720 rows): `knn_jaccard 0.953` > `random_forest 0.934` > `logistic_regression 0.939` > `multinomial_nb 0.941` > `rbf_svc 0.948` (holdout macro-F1 0.938); see `model/artifacts/metrics.json` and `notebooks/01_model_experiments.ipynb`. To recreate the dataset first, run
`python model/generate_dataset.py`. The notebook is for comparing model
approaches and reviewing the data; running it is not required to start the API.

Start the application:

```powershell
python -m flask --app healthtrack run --debug
```

Open `http://127.0.0.1:5000` to use the browser app. Type a symptom (autocomplete suggests matching symptoms below), press Enter or click **Add** for each symptom, then choose
**Analyze symptoms** to view the top three suggestions. Use **Save results** to store a result locally; view past queries on **History** at `http://127.0.0.1:5000/history` — each entry expands with a ∨/∧ dropdown to show its three probabilities. The API is also available at the endpoints below.

Saved results are stored locally in `instance/healthtrack.sqlite3`. Both model
artifacts and the SQLite database are generated locally and ignored by Git.

## API

All endpoints use JSON. Prediction requests must send
`Content-Type: application/json`.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Check that the API process is responding |
| `GET` | `/api/symptoms` | Return the supported symptom identifiers |
| `POST` | `/api/predictions` | Return ranked condition suggestions |
| `POST` | `/api/results` | Recompute and save a result in SQLite |
| `GET` | `/api/results/<id>` | Retrieve one saved result |

Prediction request:

```json
{
  "symptoms": ["fever", "headache"]
}
```

Example prediction response shape (scores vary by submitted symptoms):

```json
{
  "predictions": [
    {"condition": "Flu-like illness", "confidence": 0.72},
    {"condition": "Common cold", "confidence": 0.18},
    {"condition": "Sinus congestion", "confidence": 0.10}
  ]
}
```

The API returns up to five ranked suggestions, but the browser renders the top three. Confidence values are model class
probabilities between `0` and `1`; they are not a diagnosis or a measure of
clinical certainty. Errors use one JSON
shape with a machine-readable code and a safe message. Empty symptom input
returns `Please enter at least one symptom`; prediction failures return
`Unable to predict conditions at this time`.

The browser app loads its symptom list from `GET /api/symptoms`, submits
predictions to `POST /api/predictions`, and uses the save/retrieve endpoints
when the user chooses to persist or reopen a result. Browser-side validation
improves usability; the API remains responsible for validating symptoms and
recomputes predictions before saving.

To try a request from PowerShell while the server is running:

```powershell
$body = @{ symptoms = @('fever', 'headache') } | ConvertTo-Json
Invoke-RestMethod -Uri 'http://127.0.0.1:5000/api/predictions' `
  -Method Post -ContentType 'application/json' -Body $body
```

## Tests

Run the complete test suite from the project root:

```powershell
python -m pytest tests/ -v
```

The API tests use Flask's test client and a temporary SQLite database.

## Project documents

- [Agent guide](./AGENTS.md) — project context, API contract, commands, and
  implementation boundaries for coding agents.
- [Changelog](./CHANGELOG.md) — user-visible project changes.
- [Architecture](./docs/ARCHITECTURE.md) — components and data flows.
- [Dataset specification](./docs/DATASET.md) — synthetic data schema and
  generation rules.
- [Model experiments](./notebooks/01_model_experiments.ipynb) — data checks,
  plots, and candidate model comparison.

## AI usage

This project used AI tools with human verification for every AI-assisted change. All AI-generated code was run, tested, and edited before committing.

- **Stitch by Google (UI/UX designs):** Used for the Stitch `healthtrack_ai_symptom_checker` specs (`symptom_input_form`, `prediction_results`, `error_validation_states` HTML/Tailwind snapshots). Applied tokens (primary `#005147`, secondary-container `#C6E7DE`, error `#BA1A1A`, Inter) and layouts (header, input+Add, chips, severity, History panel/card, error alerts). Verified/changed: removed `cdn.tailwindcss.com` external script and Google Fonts CDN, rewrote as local `static/app.css` with no external requests; kept exact required messages `Please enter at least one symptom` / `Unable to predict conditions at this time`; wired specs to real `GET /api/symptoms` + `POST /api/predictions` + `POST /api/results` instead of Stitch mock `CONDITION_PROFILES`; kept DOM rendering safe via `textContent` and kept synthetic-data disclaimer visible.

- **Claude AI (research & brainstorming):** Used for problem-statement research, brainstorming flows, finding relevant resources and prior work, and comparing presentation of ranked conditions vs diagnosis. Verified: cross-checked `docs/DATASET.md`/`docs/ARCHITECTURE.md` and `SPEC.md` Must/Should items; kept equal-class synthetic data and explicit non-diagnosis disclaimer per `AGENTS.md`.

- **GitHub Copilot (GPT/Luna model) (initial setup & configuration, model training help):** Used for initial repo scaffold, `requirements.txt` setup, `model/generate_dataset.py` and `model/train.py` Jaccard KNN drafting (`n_neighbors=5, weights=distance, metric=jaccard, algorithm=brute`). Verified/changed: aligned `MODEL_PARAMETERS` in `model/train.py:18` with `notebooks/01_model_experiments.ipynb` candidate, ensured `model.joblib`/`symptoms.json`/`labels.json` load in `healthtrack/predictor.py:78`, ran `python model/generate_dataset.py` + `python model/train.py` and `python -m pytest tests/test_train_model.py`.

- **OpenCode (Muse Spark 1.2 Contributor) (application development — majority of current build):** Developed the full Flask application and frontend integration:
  * Backend: `healthtrack/__init__.py` app factory + `GET /` + `GET /history`, `healthtrack/api.py` validation/normalization (`_validated_symptoms`, exact error codes 400/415/422/503), `healthtrack/predictor.py` Jaccard feature vectors + `PredictionUnavailable` handling without leaking paths, `healthtrack/storage.py` SQLite with parameterized SQL + UUIDs, security headers `X-Content-Type-Options`/`X-Frame-Options`.
  * Frontend: rewrote `templates/index.html` + `templates/history.html` and `static/app.css`/`static/app.js` to Stitch spec — added live autocomplete dropdown (`symptom-suggestions` filtered on `GET /api/symptoms`), multi-symptom chips, quick-add chips, severity group, moved `Recent queries` to dedicated `/history` page with expandable `∨/∧` cards showing 3 probability bars (replaced `Load query` button), limited display to top 3 (`slice(0,3)`), preserved exact error messages and synthetic disclaimer.
  * Testing & hygiene: added/updated `tests/test_api.py` (Flask test client, success/validation/404/503 + recompute-save), `test_predictor.py`, `test_generate_dataset.py`; ran `python -m pytest tests/ -v` (26 passed), manual `curl`/`Invoke-RestMethod` checks for `/api/health`/`/api/predictions`/`/api/results`, verified no symptom logging and safe error shapes. All AI-generated changes were reviewed, edited for `AGENTS.md` contract compliance, and tested before commit (e.g., fixed single-symptom restriction, ensured `git status` keeps `model/artifacts/` ignored and regenerable).

No real patient data was used; all training data is synthetic from `model/generate_dataset.py` (seed 42).

## Safety and data

The dataset and model are synthetic teaching examples, not clinical guidance.
Do not submit or store real patient information. This local demo has no user
accounts and is not designed for public deployment or multi-user health data.
