# HealthTrack AI Demo

A learning prototype for exploring symptom-to-condition suggestions with a
small, reproducible synthetic dataset. It is intended to help a user organize
symptoms before speaking with a healthcare professional; it is not a diagnosis
or a replacement for medical care.

> **Project status:** The synthetic dataset generator and its tests are
> implemented. The web application and prediction-model training are still
> pending.

## Planned project structure

```text
healthtrack-ai-demo/
├── data/          # Generated synthetic dataset
├── healthtrack/   # Flask application and prediction integration
├── model/         # Dataset generation, training, and evaluation
├── static/        # CSS and browser JavaScript
├── templates/     # Server-rendered HTML templates
├── tests/         # Unit and route acceptance tests
├── docs/          # Architecture and dataset documentation
└── README.md      # Project overview and eventual run instructions
```

## Project documents

- [Architecture](./docs/ARCHITECTURE.md) — proposed components and data flows.
- [Dataset specification](./docs/DATASET.md) — schema, generation rules, and observed distribution.

## Planned implementation sequence

1. Define and generate the synthetic dataset. **Done.**
2. Validate and document the data distribution. **Done.**
3. Train and compare simple classifiers; record reproducible metrics.
4. Implement the prediction service and Flask routes.
5. Build the symptom form, results, and save flow.
6. Add remaining acceptance tests, improve the UI, and verify the full flow.




## Safety and data

The dataset is synthetic and documented. Do not include real patient records
or claim the model is clinically validated. Any future prediction scores will
describe model fit to synthetic examples only.


