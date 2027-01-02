"""Unit tests for backend.app.problem_statements tiered prompts and starters."""

from app.problem_statements import (
    PROBLEM_STATEMENTS,
    STARTER_CODES,
    get_problem_statement,
    get_starter_code,
    get_step_info,
)


def test_all_five_doors_have_statements_and_starter_templates():
    expected = {"classification", "regression", "clustering", "anomaly", "mystery"}
    assert expected == set(PROBLEM_STATEMENTS.keys())
    assert expected == set(STARTER_CODES.keys())


def test_tiered_step_info_clamps_bounds_and_defines_expected_functions():
    s1 = get_step_info("classification", step=0)
    assert s1["step"] == 1
    assert "def clean_data" in s1["starter_code"]

    s2 = get_step_info("regression", step=2)
    assert s2["step"] == 2
    assert "def preprocess_features" in s2["starter_code"]

    s3_cls = get_step_info("classification", step=9)
    assert s3_cls["step"] == 3
    assert "def predict" in s3_cls["starter_code"]
    assert "def cluster" in get_starter_code("clustering", step=3)
    assert "def detect" in get_starter_code("anomaly", step=3)
    assert "STEP 1" in get_problem_statement("anomaly", step=1)
