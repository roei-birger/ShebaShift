from app.schemas.schedule import WeeklySchedulingRequest
from app.services.optimizer import solve_weekly_schedule


def test_solver_returns_partial_response_with_metrics() -> None:
    payload = WeeklySchedulingRequest.model_validate(
        {
            "employees": [
                {"id": "e1", "name": "נועה"},
                {"id": "e2", "name": "אורן", "is_religious": True},
                {"id": "e3", "name": "שירה"},
                {"id": "e4", "name": "איתי"},
                {"id": "e5", "name": "תמר"},
                {"id": "e6", "name": "מאיה"},
            ],
            "requirements": [
                {"day": day, "shift": shift, "position_code": "parking", "required_count": 1}
                for day in range(7)
                for shift in ["morning", "evening", "night"]
            ],
            "policy": {
                "min_rest_hours": 16,
                "min_shifts_per_employee": 3,
                "min_days_off": 1,
                "max_days_off": 2,
                "min_on_call_per_shift": 0,
                "hard_rules": {
                    "enforce_day_off_limits": False,
                },
            },
        }
    )

    result = solve_weekly_schedule(payload)

    assert result.status in {"optimal", "feasible", "partial"}
    assert len(result.metrics) == 6
    assert all(metric.employee_name for metric in result.metrics)
    assert all(hasattr(metric, "minimum_shifts_met") for metric in result.metrics)


def test_solver_accepts_attempt_count_and_relaxed_rules() -> None:
    payload = WeeklySchedulingRequest.model_validate(
        {
            "employees": [
                {"id": "e1", "name": "נועה", "blocked_slots": [[0, "morning"]]},
                {"id": "e2", "name": "אורן", "is_religious": True},
                {"id": "e3", "name": "שירה"},
            ],
            "requirements": [
                {"day": 0, "shift": "morning", "position_code": "general", "required_count": 2},
                {"day": 0, "shift": "evening", "position_code": "general", "required_count": 1},
            ],
            "attempt_count": 4,
            "policy": {
                "min_rest_hours": 16,
                "min_shifts_per_employee": 1,
                "min_days_off": 0,
                "max_days_off": 7,
                "min_on_call_per_shift": 0,
                "hard_rules": {
                    "enforce_rest_hours": False,
                    "enforce_blocked_slots": False,
                    "enforce_religious_restrictions": False,
                },
            },
        }
    )

    result = solve_weekly_schedule(payload)

    assert result.status in {"optimal", "feasible", "partial"}
    assert any("נסיונות חיפוש" in warning for warning in result.warnings)


def test_solver_prefers_religious_employee_for_friday_morning() -> None:
    payload = WeeklySchedulingRequest.model_validate(
        {
            "employees": [
                {"id": "e1", "name": "אורן", "is_religious": True},
                {"id": "e2", "name": "נועה"},
            ],
            "requirements": [
                {"day": 0, "shift": "morning", "position_code": "general", "required_count": 1},
                {"day": 5, "shift": "morning", "position_code": "general", "required_count": 1},
            ],
            "policy": {
                "min_rest_hours": 16,
                "min_shifts_per_employee": 1,
                "min_days_off": 0,
                "max_days_off": 7,
                "min_on_call_per_shift": 0,
            },
        }
    )

    result = solve_weekly_schedule(payload)

    assert result.status in {"optimal", "feasible", "partial"}
    assert any(
        assignment.employee_id == "e1" and assignment.day == 5 and assignment.shift == "morning"
        for assignment in result.assignments
    )


def test_solver_keeps_day_off_distribution_fair_when_minimum_cannot_be_met() -> None:
    payload = WeeklySchedulingRequest.model_validate(
        {
            "employees": [
                {"id": "e1", "name": "נועה"},
                {"id": "e2", "name": "אורן"},
                {"id": "e3", "name": "שירה"},
            ],
            "requirements": [
                {"day": day, "shift": "morning", "position_code": "general", "required_count": 1}
                for day in range(7)
            ]
            + [
                {"day": day, "shift": "evening", "position_code": "general", "required_count": 1}
                for day in range(6)
            ],
            "policy": {
                "min_rest_hours": 16,
                "min_shifts_per_employee": 1,
                "min_days_off": 1,
                "max_days_off": 2,
                "min_on_call_per_shift": 0,
            },
        }
    )

    result = solve_weekly_schedule(payload)

    assert result.status in {"feasible", "partial", "optimal"}
    day_off_counts = {metric.employee_name: metric.day_off_count for metric in result.metrics}
    if any(count < 1 for count in day_off_counts.values()):
        assert all(count <= 1 for count in day_off_counts.values())


def test_solver_returns_extended_metric_flags() -> None:
    payload = WeeklySchedulingRequest.model_validate(
        {
            "employees": [
                {"id": "e1", "name": "נועה"},
                {"id": "e2", "name": "אורן"},
            ],
            "requirements": [
                {"day": 0, "shift": "morning", "position_code": "general", "required_count": 1},
            ],
            "policy": {
                "min_rest_hours": 16,
                "min_shifts_per_employee": 0,
                "min_days_off": 1,
                "max_days_off": 6,
                "min_on_call_per_shift": 0,
            },
        }
    )

    result = solve_weekly_schedule(payload)

    assert result.metrics
    assert all(hasattr(metric, "minimum_days_off_met") for metric in result.metrics)
    assert all(hasattr(metric, "maximum_days_off_met") for metric in result.metrics)
    assert all(hasattr(metric, "overall_compliant") for metric in result.metrics)
