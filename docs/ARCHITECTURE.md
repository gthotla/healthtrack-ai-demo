# Architecture

**Status:** Partially implemented. Dataset generation and model experiments
exist; the web application and inference integration remain proposed.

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
  └── results / saved-results pages
          │ HTTP
          ▼
Flask application (healthtrack/)
  ├── routes: request/response orchestration
  ├── validation: normalize and validate submitted symptoms
  └── predictor: map known symptoms and call the loaded model
          │
          ├── model/artifacts/ (trained model + symptom/label metadata)
          └── saved results (local JSON files, server-generated IDs)

Synthetic data workflow (model/)
  ├── deterministic profile-based generator
  ├── data/ (generated, labeled CSV)
  └── notebooks/01_model_experiments.ipynb
       └── model comparison → model/artifacts/ + metrics report
```

## Main request flows

### Predict

1. The browser submits the selected symptom strings to the prediction route.
2. The route applies server-side validation; an empty request renders
   `Please enter at least one symptom`.
3. The prediction service maps inputs to the model's symptom vocabulary and
   builds the feature vector.
4. The model returns class probabilities; the service ranks them and formats
   condition/confidence pairs.
5. The results template renders the suggestions and the option to save them.
6. If model artifacts are unavailable or no prediction can be produced, show
   `Unable to predict conditions at this time` without exposing internals.

### Save and revisit

1. The browser submits the symptoms, not client-calculated condition scores.
2. The server validates and recomputes the prediction before saving.
3. The server creates the saved-result ID and writes a JSON record beneath the
   configured results directory.
4. The saved-results route lists only records matching the server's ID format.

The save implementation should fail visibly in logs or in a safe user-facing
error state if persistence fails; it must not report success when writing
failed.

## Training and evaluation flow

1. Generate the synthetic data from documented profiles using a fixed seed.
2. Validate columns, labels, class counts, and feature values.
3. Create a stratified holdout split.
4. Compare candidate classifiers using cross-validation on the training split.
5. Report each candidate's cross-validation and holdout metrics.
6. Select by the predeclared cross-validation metric, then save the selected
   model and its ordered symptom and label metadata.
7. The app loads those artifacts for inference; it does not train during a
   user request.

## Responsibilities by directory

| Location | Responsibility |
|---|---|
| `model/` | Synthetic data generation and saved model artifacts |
| `notebooks/` | Data checks, candidate comparison, evaluation, artifact export |
| `data/` | Generated example dataset; no patient records |
| `healthtrack/` | Flask app factory, routes, validation, prediction adapter |
| `templates/` | Server-rendered form, result, and saved-result views |
| `static/` | Small browser-side interactions and visual styling |
| `tests/` | Unit and Flask test-client acceptance coverage |
| `docs/` | Architecture and synthetic dataset specification |

## Intended safeguards

- Treat client-side checks as usability aids only; validate on the server.
- Recompute predictions server-side before saving.
- Use server-generated filenames and validate identifiers before reading files.
- Set a reasonable request-size limit.
- Escape user-provided text in rendered templates.
- Keep the medical disclaimer visible in the interface and documentation.
- Do not collect, transmit, or persist real patient information.

## Key trade-offs

- **Flask and server-rendered templates:** minimal setup and easy to explain;
  no separate frontend build system is needed.
- **Local JSON persistence:** simple for a single-user demo; not appropriate
  for production multi-user health data.
- **Synthetic training data:** transparent and reproducible for the assignment;
  it cannot establish clinical validity or real-world accuracy.
- **A small classifier comparison:** demonstrates model selection without
  turning a short build into an extensive ML research project.

Revisit this document if implementation reveals a material design change.
