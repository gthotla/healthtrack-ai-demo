# HealthTrack AI Demo

A learning prototype for exploring symptom-to-condition suggestions with a
small, reproducible synthetic dataset. It is intended to help a user organize
symptoms before speaking with a healthcare professional; it is not a diagnosis
or a replacement for medical care.

> **Project status:** The synthetic data generator, data checks, and model
> experiment notebook are implemented. The Flask application and prediction
> integration are still pending.

## Planned project structure

```text
healthtrack-ai-demo/
├── data/          # Generated synthetic dataset
├── healthtrack/   # Flask application and prediction integration
├── model/         # Dataset generation, training, and evaluation
├── notebooks/     # Interactive model experiment and evaluation
├── static/        # CSS and browser JavaScript
├── templates/     # Server-rendered HTML templates
├── tests/         # Unit and route acceptance tests
├── docs/          # Architecture and dataset documentation
└── README.md      # Project overview and eventual run instructions
```

## Project documents

- [Architecture](./docs/ARCHITECTURE.md) — proposed components and data flows.
- [Dataset specification](./docs/DATASET.md) — schema, generation rules, and
  observed distribution.
- [Model experiments](./notebooks/01_model_experiments.ipynb) — data checks,
  distribution charts, candidate comparison, evaluation charts, and artifact
  export.

## Run the data and model workflow

From the project root, install the dependencies and regenerate the CSV:

```powershell
python -m pip install -r requirements.txt
python model/generate_dataset.py
```

Open `notebooks/01_model_experiments.ipynb` in VS Code or Jupyter and run all
cells. To execute it from the terminal and save the outputs:

```powershell
jupyter nbconvert --to notebook --execute --inplace --ExecutePreprocessor.timeout=300 notebooks/01_model_experiments.ipynb
```

The notebook writes the selected model and metrics under `model/artifacts/`.
Those generated artifacts are ignored by Git and can be recreated by rerunning
the notebook.

## Planned implementation sequence

1. Define and generate the synthetic dataset. **Done.**
2. Validate and document the data distribution. **Done.**
3. Train and compare simple classifiers; record reproducible metrics. **Done in
   the experiment notebook.**
4. Implement the prediction service and Flask routes.
5. Build the symptom form, results, and save flow.
6. Add remaining acceptance tests, improve the UI, and verify the full flow.
## Safety and data

The dataset is synthetic and documented. Do not include real patient records
or claim the model is clinically validated. Scores in the experiment notebook
describe model fit to synthetic examples only.


