# Synthetic Dataset Specification

**Status:** Generated and checked into `data/mock_symptoms.csv`. This is a
small educational dataset created for this demo; it contains no patient
records and does not encode medically validated diagnostic rules.

## Dataset shape

| Property | Value |
|---|---:|
| Examples | 720 |
| Condition labels | 12 |
| Rows per label | 60 |
| Binary symptom features | 39 |
| CSV columns including target | 40 |
| Generator seed | 42 |
| CSV file size | 68,945 bytes |

Each row contains one `0`/`1` value for every symptom and a `prognosis` label.
Rows are balanced by construction; this is useful for a classroom model
comparison but does not represent real-world condition prevalence.

## Labels and example profiles

`core` symptoms are sampled with probability 0.78, `supporting` symptoms with
probability 0.42, and all other features with background probability 0.025.
These probabilities create overlap and variation; they are illustrative
generator settings, not clinical probabilities.

| Label | Core symptoms | Supporting symptoms |
|---|---|---|
| Common cold | runny nose, sore throat, cough, sneezing | fatigue, nasal congestion, headache |
| Seasonal allergies | sneezing, itchy eyes, runny nose, watery eyes | nasal congestion, cough, headache |
| Flu-like illness | fever, chills, body aches, fatigue | cough, headache, sore throat, nausea |
| Tension headache | headache, neck tension, stress | fatigue, light sensitivity, nausea |
| Migraine-like headache | headache, light sensitivity, sound sensitivity, nausea | visual disturbance, dizziness, fatigue |
| Indigestion | heartburn, bloating, stomach pain | nausea, vomiting, fatigue |
| Stomach bug | diarrhea, vomiting, stomach cramps, nausea | fever, fatigue, stomach pain |
| Skin irritation | itching, skin rash, redness, dry skin | nodal skin eruptions, scaling skin, fatigue |
| Eye irritation | eye redness, itchy eyes, watery eyes, eye discharge | headache, nasal congestion, fatigue |
| Urinary irritation | painful urination, frequent urination, lower abdominal pain | fever, fatigue, stomach pain |
| Sinus congestion | nasal congestion, facial pressure, headache, runny nose | cough, sore throat, fatigue |
| Muscle strain | muscle pain, limited movement, body aches | neck tension, fatigue, headache |

## Feature vocabulary

The CSV feature columns are snake_case forms of these symptom names:

```text
bloating, body_aches, chills, cough, diarrhea, dizziness, dry_skin,
eye_discharge, eye_redness, facial_pressure, fatigue, fever,
frequent_urination, headache, heartburn, itching, itchy_eyes,
light_sensitivity, limited_movement, lower_abdominal_pain, muscle_pain,
nasal_congestion, nausea, neck_tension, nodal_skin_eruptions,
painful_urination, redness, runny_nose, scaling_skin, skin_rash, sneezing,
sore_throat, sound_sensitivity, stomach_cramps, stomach_pain, stress,
visual_disturbance, vomiting, watery_eyes
```

## Observed distribution

The checked-in output has between 1 and 11 symptoms per row (median 5, mean
5.04), with no empty rows or duplicate symptom vectors. Most frequent features
are fatigue (41.9%), headache (37.5%), nausea (25.4%), and runny nose (21.8%).
Least frequent features are visual disturbance (5.0%), dizziness (5.7%), and
nodal skin eruptions (6.2%).

Feature frequencies are the outcome of this fixed-seed generator run, not
population-level symptom rates. The notebook includes charts for these
distributions and model evaluation; model comparison and resulting scores are
recorded in [`01_model_experiments.ipynb`](../notebooks/01_model_experiments.ipynb).
It also saves regenerable model artifacts under `model/artifacts/`.

## Reproducibility

The generator is implemented in `model/generate_dataset.py` using Python's
standard library. It writes the CSV to `data/mock_symptoms.csv`. A fixed seed
and sorted feature columns keep repeated runs stable. It guarantees each label
has the requested number of rows, every row has at least one symptom, and no
two rows share an identical symptom vector.

```powershell
python model/generate_dataset.py
python -m pytest tests/test_generate_dataset.py -v
```

## Limitations

- Labels and profiles are synthetic teaching examples, not clinical guidance.
- Equal class counts are artificial and do not reflect prevalence.
- Generated examples share the same profile rules; performance on this data
  cannot demonstrate real-world medical accuracy.
- The label set is intentionally limited and does not cover major diseases
  comprehensively.
- Model confidence values must not be interpreted as diagnostic certainty.
