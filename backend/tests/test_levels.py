"""Unit tests for backend.app.levels difficulty configuration."""

from app.levels import LEVELS, DoorConfig, get_level_config


def test_defined_levels_contain_all_four_core_doors():
    expected_doors = {"classification", "regression", "clustering", "anomaly"}
    for level_num, cfg in LEVELS.items():
        assert cfg.level == level_num
        assert expected_doors <= set(cfg.doors.keys())
        for door_cfg in cfg.doors.values():
            assert isinstance(door_cfg, DoorConfig)
            assert door_cfg.dataset_rows > 0
            assert 0.0 <= door_cfg.noise_level <= 1.0
            assert door_cfg.time_limit_seconds > 0
            assert door_cfg.max_attempts >= 1


def test_difficulty_ramps_up_from_level_1_to_3():
    l1, l2, l3 = get_level_config(1), get_level_config(2), get_level_config(3)
    for door in ("classification", "clustering", "anomaly"):
        assert l1.doors[door].dataset_rows < l2.doors[door].dataset_rows < l3.doors[door].dataset_rows
        assert l1.doors[door].noise_level < l2.doors[door].noise_level < l3.doors[door].noise_level
        assert l1.doors[door].target_metric < l2.doors[door].target_metric < l3.doors[door].target_metric
        assert l1.doors[door].time_limit_seconds > l2.doors[door].time_limit_seconds > l3.doors[door].time_limit_seconds
        assert l1.doors[door].max_attempts > l2.doors[door].max_attempts > l3.doors[door].max_attempts


def test_unknown_high_level_clamps_to_highest_defined():
    highest = max(LEVELS.keys())
    assert get_level_config(99) is LEVELS[highest]
    assert get_level_config(42).level == highest
