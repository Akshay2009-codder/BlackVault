"""Unit tests for backend.app.schemas Pydantic models."""

import pytest
from pydantic import ValidationError

from app.schemas import (
    DoorPuzzleRequest,
    LevelProgressResponse,
    SubmitAttemptResponse,
    SubmitCodeRequest,
)


def test_door_puzzle_request_validates_types():
    req = DoorPuzzleRequest(level=2, door_type="regression")
    assert req.level == 2
    assert req.door_type == "regression"

    with pytest.raises(ValidationError):
        DoorPuzzleRequest(level="not-an-int", door_type="classification")


def test_submit_code_request_defaults_step_to_one():
    req = SubmitCodeRequest(puzzle_id="L1-cls-1", code="pass", time_remaining_seconds=120)
    assert req.step == 1


def test_response_schema_defaults():
    resp = SubmitAttemptResponse(
        passed=True,
        score=0.88,
        target=0.65,
        attempts_used=1,
        attempts_remaining=4,
        door_type="classification",
        stars=3,
    )
    assert resp.higher_is_better is True
    assert resp.step == 1

    prog = LevelProgressResponse(
        level=1,
        doors_cleared=["classification"],
        stars_by_door={"classification": 3},
        level_complete=False,
    )
    assert prog.stars_by_door["classification"] == 3
