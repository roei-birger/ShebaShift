from typing import Literal

from pydantic import BaseModel, Field, computed_field

from app.schemas.common import PositionCode, ShiftType

DayIndex = Literal[0, 1, 2, 3, 4, 5, 6]


class EmployeeInput(BaseModel):
    id: str
    name: str
    notes: str = ""
    is_religious: bool = False
    blocked_slots: list[tuple[DayIndex, ShiftType]] = Field(default_factory=list)
    preferred_slots: list[tuple[DayIndex, ShiftType]] = Field(default_factory=list)
    preferred_shift_types: list[ShiftType] = Field(default_factory=list)


class ShiftRequirement(BaseModel):
    day: DayIndex
    shift: ShiftType
    position_code: PositionCode
    required_count: int = Field(ge=0)


class HardRuleSettings(BaseModel):
    enforce_rest_hours: bool = True
    enforce_blocked_slots: bool = True
    enforce_religious_restrictions: bool = True
    enforce_min_shifts: bool = True
    enforce_day_off_limits: bool = True
    enforce_on_call_coverage: bool = True


class SchedulePolicy(BaseModel):
    min_rest_hours: int = 16
    min_shifts_per_employee: int = 4
    min_days_off: int = 1
    max_days_off: int = 2
    min_on_call_per_shift: int = 1
    hard_rules: HardRuleSettings = Field(default_factory=HardRuleSettings)


class WeeklySchedulingRequest(BaseModel):
    employees: list[EmployeeInput]
    requirements: list[ShiftRequirement]
    policy: SchedulePolicy = Field(default_factory=SchedulePolicy)
    attempt_count: int = Field(default=1, ge=1, le=100)


class AssignmentResult(BaseModel):
    employee_id: str
    employee_name: str
    day: DayIndex
    shift: ShiftType
    position_code: PositionCode


class OnCallResult(BaseModel):
    employee_id: str
    employee_name: str
    day: DayIndex
    shift: ShiftType


class RuleViolation(BaseModel):
    code: str
    message: str
    day: DayIndex | None = None
    shift: ShiftType | None = None
    position_code: str | None = None


class EmployeeMetric(BaseModel):
    employee_id: str
    employee_name: str
    total_shifts: int
    day_off_count: int
    assigned_preferred_slots: int
    assigned_against_preference_count: int
    position_diversity_ok: bool
    minimum_shifts_met: bool
    minimum_days_off_met: bool
    maximum_days_off_met: bool
    overall_compliant: bool
    weekend_shift_count: int


class WeeklySchedulingResponse(BaseModel):
    status: Literal["optimal", "feasible", "partial", "infeasible"]
    assignments: list[AssignmentResult]
    on_call_assignments: list[OnCallResult]
    unfilled_requirements: list[RuleViolation]
    metrics: list[EmployeeMetric]
    warnings: list[str] = Field(default_factory=list)

    @computed_field
    @property
    def total_assignments(self) -> int:
        return len(self.assignments)
