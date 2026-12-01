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

| Method   | Path                  | Purpose                                  |
| -------- | --------------------- | ---------------------------------------- |
| `GET`  | `/api/health`       | Check that the API process is responding |
| `GET`  | `/api/symptoms`     | Return the supported symptom identifiers |
| `POST` | `/api/predictions`  | Return ranked condition suggestions      |
| `POST` | `/api/results`      | Recompute and save a result in SQLite    |
| `GET`  | `/api/results/<id>` | Retrieve one saved result                |

Prediction request — real output from the trained model:
```json
{
  "symptoms": ["runny_nose", "sneezing", "nasal_congestion"]
}
```
Response:
```json
{
  "predictions": [
    {"condition": "Seasonal allergies", "confidence": 0.4375},
    {"condition": "Common cold", "confidence": 0.4062},
    {"condition": "Sinus congestion", "confidence": 0.1562}
  ]
}
```

The API returns three ranked suggestions. Confidence values are model class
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
$body = @{ symptoms = @('runny_nose', 'sneezing', 'nasal_congestion') } | ConvertTo-Json
Invoke-RestMethod -Uri 'http://127.0.0.1:5000/api/predictions' `
  -Method Post -ContentType 'application/json' -Body $body
```

## Model overview

**Why Jaccard KNN:** Compared 5 models in `notebooks/01_model_experiments.ipynb` on 576 train / 144 holdout (seed 42). 5-fold CV mean accuracy:
`knn_jaccard 0.953 (std 0.015)` > `rbf_svc 0.948 (0.008)` > `logistic_regression 0.939 (0.016)` > `multinomial_nb 0.941 (0.006)` > `random_forest 0.934 (0.009)` — see `model/artifacts/metrics.json:33`. Jaccard fits binary symptom sets (`|A∩B|/|A∪B|`, `n_neighbors=5, weights=distance, algorithm=brute` `model/train.py:18`): no scaling, captures set overlap, simple to explain, and best CV. Holdout macro-F1: knn 0.938 vs NB 0.923. SVC slightly higher holdout (0.951) but heavier and less interpretable for a demo.

**How confidence is computed:** `healthtrack/predictor.py:32` builds a 1×39 bool vector, calls `model.predict_proba()` → 12 probabilities summing to 1. Validates `0≤p≤1`, finite, sum≈1; `np.argsort(...)[::-1][:3]` ranks, `round(p,4)` → `{"condition","confidence"}`; browser shows `Math.round(c*100)%` with a bar. API returns exactly 3 (was 5, now limited per requirement); UI shows 3.

**Evaluation:** Balanced 720 rows (12×60), 39 symptoms. Metrics are synthetic-only and do not imply clinical accuracy (`evaluation_note` in `metrics.json`). See `training_metadata.json` and notebook plots.

## Key decisions

- **Synthetic data, Kaggle-inspired:** Referenced Kaggle “Disease Prediction Using Mock Symptoms” structure, then built own balanced profiles `model/generate_dataset.py:17` (e.g., `Common cold` core `runny_nose,sore_throat,cough,sneezing`, `supporting` `fatigue,nasal_congestion,headache`, probabilities 0.78/0.42/0.025) to stay reproducible, private, and balanced — avoids real patient data.
- **Plain HTML + Flask vs React:** Demo scope, no build step, server-rendered `templates/index.html` + `templates/history.html` served by Flask; keeps setup `pip install + flask run` simple for 10-min walkthrough. React would add bundler complexity not needed for a 3-top list.
- **Jaccard KNN vs NB/LogReg:** Chosen on CV as above; set distance matches binary symptoms better than NB independence assumption.
- **Recompute before saving:** `POST /api/results` `healthtrack/api.py:86` re-validates symptoms and re-runs `predictor.predict()` server-side, never trusts client predictions (`tests/test_api.py:194`), stores with UUID + param SQL `storage.py:44`.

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
