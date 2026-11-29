# Architecture

**Status:** The dataset workflow, model artifacts, Flask JSON API, browser
interface, prediction integration, and SQLite result storage are implemented.

## Design goals

- Keep the demo small enough to explain in a short code walkthrough.
- Separate data generation, model training, prediction, HTTP handling, and
  presentation so each can be tested independently.
- Keep server-side validation and prediction authoritative.
- Make the synthetic dataset and evaluation reproducible.
- Avoid storing or sending real health information.

## Component map

```text
Browser
  ├── symptom form and client-side usability checks
  ├── ranked prediction results and confidence-score display
  └── explicit save and saved-result lookup
          │ HTTP
          ▼
Flask application (healthtrack/)
  ├── API routes: request/response orchestration
  ├── validation: normalize and validate submitted symptoms
  ├── predictor: map known symptoms and call the loaded model
  └── storage: persist explicitly saved results in SQLite
          │
          ├── model/artifacts/ (trained model + symptom/label metadata)
          └── instance/healthtrack.sqlite3 (server-generated result IDs)

Synthetic data workflow (model/)
  ├── deterministic profile-based generator
  ├── data/ (generated, labeled CSV)
  └── notebooks/01_model_experiments.ipynb
       ├── candidate comparison → select the Jaccard KNN approach
       └── model/train.py → fit selected approach on all rows → artifacts
```

## Main request flows

### Browser application

1. Flask serves `templates/index.html` and the local assets in `static/`.
2. The browser loads the supported symptom identifiers from `GET /api/symptoms`
   and renders selectable, searchable symptom groups.
3. Submitting an empty selection shows the required validation message without
   sending an unnecessary request.
4. A valid selection is sent to `POST /api/predictions`; returned condition
   names are rendered as text and scores are shown with accessible progress
   indicators.
5. Saving submits the selected symptoms to `POST /api/results`; opening a
   result ID fetches the saved record from `GET /api/results/<id>`.

### Predict

1. A client submits symptom identifiers to `POST /api/predictions`.
2. The route validates the JSON request and checks symptoms against the
   model's feature vocabulary.
3. The prediction service builds the feature vector and ranks the model's
   class probabilities.
4. The API returns up to five condition/confidence pairs as JSON.
5. If model artifacts are unavailable or no prediction can be produced, return
   `Unable to predict conditions at this time` without exposing internals.

### Save and revisit

1. A client submits the symptoms to `POST /api/results`; it does not submit
   client-calculated condition scores.
2. The server validates and recomputes the prediction before saving.
3. The server creates a UUID and stores the symptoms, predictions, and UTC
   timestamp in SQLite.
4. `GET /api/results/<id>` retrieves a single result with a valid UUID.

The save implementation should fail visibly in logs or in a safe user-facing
error state if persistence fails; it must not report success when writing
failed.

## Training and evaluation flow

1. Generate the synthetic data from documented profiles using a fixed seed.
2. Validate columns, labels, class counts, and feature values.
3. Create a stratified holdout split.
4. Compare candidate classifiers using cross-validation on the training split.
5. Compare the candidate classifiers using the notebook's declared
   cross-validation selection rule.
6. Run `python model/train.py` to fit the selected Jaccard KNN approach on all
   generated rows and write the model, ordered symptom and label metadata, and
   training metadata under `model/artifacts/`.
7. The app loads those artifacts for inference; it does not train during a
   user request.

## Responsibilities by directory

| Location | Responsibility |
|---|---|
| `model/` | Synthetic data generation, model training, and saved artifacts |
| `notebooks/` | Data checks, visualization, and candidate comparison |
| `data/` | Generated example dataset; no patient records |
| `healthtrack/` | Flask app factory, JSON routes, validation, prediction adapter, SQLite store |
| `templates/` | Server-rendered form, result, and saved-result views |
| `static/` | Small browser-side interactions and visual styling |
| `tests/` | Unit and Flask test-client acceptance coverage |
| `docs/` | Architecture and synthetic dataset specification |

## Intended safeguards

- Treat client-side checks as usability aids only; validate on the server.
- Recompute predictions server-side before saving.
- Use server-generated UUIDs and parameterized SQLite queries for saved results.
- Set a reasonable request-size limit.
- Render API-provided values as text, not executable HTML.
- Keep the medical disclaimer visible in the interface and documentation.
- Do not collect, transmit, or persist real patient information.

## Key trade-offs

- **Flask and server-rendered templates:** minimal setup and easy to explain;
  no separate frontend build system is needed.
- **Local SQLite persistence:** simple for a single-user demo; not appropriate
  for production multi-user health data.
- **Synthetic training data:** transparent and reproducible for the assignment;
  it cannot establish clinical validity or real-world accuracy.
- **A small classifier comparison:** demonstrates model selection without
  turning a short build into an extensive ML research project.

Revisit this document if implementation reveals a material design change.
