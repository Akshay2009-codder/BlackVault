"""Unit tests for the mystery boss door generator."""

from app.generators import generate_puzzle, mystery
from app.levels import get_level_config


def test_mystery_generator_wraps_valid_core_task():
    puzzle = mystery.generate(rows=100, noise_level=0.15, target_metric=0.65, seed=23)
    assert puzzle["type"] == "mystery"
    assert puzzle["real_type"] in {"classification", "regression", "clustering", "anomaly"}
    assert "CORE PROTOCOL" in puzzle["dataset_preview"]["hint"]


def test_generate_puzzle_dispatch_adds_metadata():
    cfg = get_level_config(1).doors["classification"]
    puzzle = generate_puzzle("classification", level=1, door_cfg=cfg, seed=99)
    assert puzzle["level"] == 1
    assert puzzle["door_type"] == "classification"
    assert puzzle["time_limit_seconds"] == cfg.time_limit_seconds
    assert puzzle["max_attempts"] == cfg.max_attempts
    assert puzzle["attempts_used"] == 0
