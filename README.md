# HealthTrack AI Demo

A learning prototype for exploring symptom-to-condition suggestions with a
small, reproducible synthetic dataset. It is intended to help a user organize
symptoms before speaking with a healthcare professional; it is not a diagnosis
or a replacement for medical care.

> **Project status:** This folder is a fresh scaffold. The application,
> dataset, model, and tests have not been implemented here yet. The public
> documentation below describes the proposed design and verification approach.

## Planned project structure

```text
healthtrack-ai-demo/
├── data/          # Generated synthetic dataset
├── healthtrack/   # Flask application and prediction integration
├── model/         # Dataset generation, training, and evaluation
├── static/        # CSS and browser JavaScript
├── templates/     # Server-rendered HTML templates
├── tests/         # Unit and route acceptance tests
├── docs/          # Architecture, model, and test documentation
└── README.md      # Project overview and eventual run instructions
```

## Project documents

- [Architecture](./docs/ARCHITECTURE.md) — proposed components and data flows.
- [Model card](./docs/MODEL_CARD.md) — dataset plan, evaluation, and limitations.
- [Test plan](./docs/TEST_PLAN.md) — requirement-to-test traceability.

## Planned implementation sequence

1. Define and generate the synthetic dataset.
2. Validate and explore the data distribution.
3. Train and compare simple classifiers; record reproducible metrics.
4. Implement the prediction service and Flask routes.
5. Build the symptom form, results, and save flow.
6. Add focused tests, improve the UI, and verify the acceptance criteria.




## Safety and data

The training data is to be synthetic and clearly documented. Do not include
real patient records or claim the model is clinically validated. Prediction
scores will describe the model's fit to the synthetic examples only.


