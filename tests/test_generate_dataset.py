import csv

import pytest

from model.generate_dataset import (
    CONDITIONS,
    DATASET_PATH,
    RANDOM_SEED,
    SYMPTOMS,
    generate_rows,
    write_dataset,
)


def test_generated_dataset_has_the_planned_balanced_schema():
    rows = generate_rows()

    assert len(rows) == 720
    assert len(SYMPTOMS) == 39
    assert len(CONDITIONS) == 12
    assert {row["prognosis"] for row in rows} == set(CONDITIONS)
    assert all(
        sum(row["prognosis"] == condition for row in rows) == 60
        for condition in CONDITIONS
    )


def test_generated_symptoms_are_binary_and_each_row_has_a_symptom():
    rows = generate_rows()

    assert all(
        row[symptom] in (0, 1)
        for row in rows
        for symptom in SYMPTOMS
    )
    assert all(any(row[symptom] for symptom in SYMPTOMS) for row in rows)


def test_generated_rows_have_no_duplicate_symptom_vectors():
    rows = generate_rows()
    vectors = [tuple(row[symptom] for symptom in SYMPTOMS) for row in rows]

    assert len(vectors) == len(set(vectors))


def test_generation_is_reproducible_for_the_same_seed():
    assert generate_rows(seed=RANDOM_SEED) == generate_rows(seed=RANDOM_SEED)
    assert generate_rows(seed=1) != generate_rows(seed=2)


def test_write_dataset_creates_csv_with_stable_column_order(tmp_path):
    output = write_dataset(tmp_path / "mock.csv", rows_per_condition=2)

    with output.open(newline="", encoding="utf-8") as source:
        reader = csv.DictReader(source)
        rows = list(reader)

    assert output.name == "mock.csv"
    assert reader.fieldnames == [*SYMPTOMS, "prognosis"]
    assert len(rows) == len(CONDITIONS) * 2
    assert all(row["prognosis"] in CONDITIONS for row in rows)


def test_write_dataset_defaults_to_project_data_directory():
    assert DATASET_PATH.name == "mock_symptoms.csv"
    assert DATASET_PATH.parent.name == "data"


def test_generation_rejects_non_positive_class_size():
    with pytest.raises(ValueError, match="at least 1"):
        generate_rows(rows_per_condition=0)
