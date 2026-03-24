from collections import defaultdict
from random import Random

from ortools.sat.python import cp_model

from app.schemas.schedule import (
    AssignmentResult,
    EmployeeMetric,
    OnCallResult,
    RuleViolation,
    WeeklySchedulingRequest,
    WeeklySchedulingResponse,
)

SHIFT_ORDER = ["morning", "evening", "night"]
SHIFT_START_HOUR = {"morning": 7, "evening": 15, "night": 23}
SHIFT_END_HOUR = {"morning": 15, "evening": 23, "night": 31}
WEEKEND_REWARDED_SLOTS = {(5, "evening"), (5, "night"), (6, "morning"), (6, "evening"), (6, "night")}
RELIGIOUS_BLOCKED_SLOTS = {(5, "evening"), (5, "night"), (6, "morning"), (6, "evening")}
RELIGIOUS_PREFERRED_SLOTS = {(5, "morning"), (6, "night")}
GENERAL_POSITION_CODE = "general"


def solve_weekly_schedule(payload: WeeklySchedulingRequest) -> WeeklySchedulingResponse:
    if not payload.employees:
        return WeeklySchedulingResponse(
            status="infeasible",
            assignments=[],
            on_call_assignments=[],
            unfilled_requirements=[],
            metrics=[],
            warnings=["לא הוזנו עובדים לבניית שיבוץ."],
        )

    if not payload.requirements:
        return WeeklySchedulingResponse(
            status="infeasible",
            assignments=[],
            on_call_assignments=[],
            unfilled_requirements=[],
            metrics=[],
            warnings=["לא הוגדרו תקני איוש יומיים לשבוע."],
        )

    best_response: WeeklySchedulingResponse | None = None
    for attempt_index in range(payload.attempt_count):
        response = _solve_single_attempt(payload, attempt_index)
        if best_response is None or _response_rank(response) < _response_rank(best_response):
            best_response = response

    if best_response is None:
        return WeeklySchedulingResponse(
            status="infeasible",
            assignments=[],
            on_call_assignments=[],
            unfilled_requirements=[],
            metrics=[],
            warnings=["לא נמצא פתרון חוקי לנתונים שסופקו."],
        )

    if payload.attempt_count > 1:
        best_response.warnings.append(f"נבחר הלוז הטוב ביותר מתוך {payload.attempt_count} נסיונות חיפוש.")
    return best_response


def _solve_single_attempt(payload: WeeklySchedulingRequest, attempt_index: int) -> WeeklySchedulingResponse:
    employees = payload.employees
    employee_count = len(employees)
    slots = [(day, shift) for day in range(7) for shift in SHIFT_ORDER]
    position_codes = sorted({requirement.position_code for requirement in payload.requirements}) or [GENERAL_POSITION_CODE]
    requirement_map = {
        (requirement.day, requirement.shift, requirement.position_code): requirement.required_count
        for requirement in payload.requirements
    }

    model = cp_model.CpModel()
    work: dict[tuple[int, int, str], cp_model.IntVar] = {}
    assign: dict[tuple[int, int, str, str], cp_model.IntVar] = {}
    oncall: dict[tuple[int, int, str], cp_model.IntVar] = {}
    off: dict[tuple[int, int], cp_model.IntVar] = {}
    under_min_shifts: dict[int, cp_model.IntVar] = {}
    days_off_shortfall: dict[int, cp_model.IntVar] = {}
    day_off_shortfall_flags: dict[int, cp_model.IntVar] = {}
    days_off_excess: dict[int, cp_model.IntVar] = {}
    uncovered_requirements: dict[tuple[int, str, str], cp_model.IntVar] = {}
    uncovered_oncall: dict[tuple[int, str], cp_model.IntVar] = {}
    objective_terms: list[cp_model.LinearExpr] = []
    total_off_by_employee: dict[int, cp_model.LinearExpr] = {}

    for employee_index in range(employee_count):
        under_min_shifts[employee_index] = model.NewIntVar(0, payload.policy.min_shifts_per_employee, f"under_min_shifts_e{employee_index}")
        days_off_shortfall[employee_index] = model.NewIntVar(0, payload.policy.min_days_off, f"days_off_shortfall_e{employee_index}")
        day_off_shortfall_flags[employee_index] = model.NewBoolVar(f"days_off_shortfall_flag_e{employee_index}")
        days_off_excess[employee_index] = model.NewIntVar(0, 7, f"days_off_excess_e{employee_index}")

        for day in range(7):
            off[(employee_index, day)] = model.NewBoolVar(f"off_e{employee_index}_d{day}")
            for shift in SHIFT_ORDER:
                work[(employee_index, day, shift)] = model.NewBoolVar(f"work_e{employee_index}_d{day}_{shift}")
                oncall[(employee_index, day, shift)] = model.NewBoolVar(f"oncall_e{employee_index}_d{day}_{shift}")
                for position_code in position_codes:
                    assign[(employee_index, day, shift, position_code)] = model.NewBoolVar(f"assign_e{employee_index}_d{day}_{shift}_{position_code}")

    for day, shift, position_code in requirement_map:
        uncovered_requirements[(day, shift, position_code)] = model.NewIntVar(0, requirement_map[(day, shift, position_code)], f"uncovered_{day}_{shift}_{position_code}")

    for day, shift in slots:
        uncovered_oncall[(day, shift)] = model.NewIntVar(0, payload.policy.min_on_call_per_shift, f"uncovered_oncall_{day}_{shift}")

    for employee_index, employee in enumerate(employees):
        for day in range(7):
            works_that_day = [work[(employee_index, day, shift)] for shift in SHIFT_ORDER]
            oncall_that_day = [oncall[(employee_index, day, shift)] for shift in SHIFT_ORDER]
            model.Add(sum(works_that_day) <= 1)
            model.Add(sum(oncall_that_day) <= 1)
            model.Add(off[(employee_index, day)] + sum(works_that_day) + sum(oncall_that_day) == 1)

            for shift in SHIFT_ORDER:
                model.Add(sum(assign[(employee_index, day, shift, position_code)] for position_code in position_codes) == work[(employee_index, day, shift)])
                model.Add(work[(employee_index, day, shift)] + oncall[(employee_index, day, shift)] <= 1)

        total_work = sum(work[(employee_index, day, shift)] for day, shift in slots)
        total_off = sum(off[(employee_index, day)] for day in range(7))
        total_off_by_employee[employee_index] = total_off
        model.Add(total_work + under_min_shifts[employee_index] >= payload.policy.min_shifts_per_employee)
        model.Add(total_off + days_off_shortfall[employee_index] >= payload.policy.min_days_off)
        model.Add(total_off - days_off_excess[employee_index] <= payload.policy.max_days_off)
        model.Add(days_off_shortfall[employee_index] >= 1).OnlyEnforceIf(day_off_shortfall_flags[employee_index])
        model.Add(days_off_shortfall[employee_index] == 0).OnlyEnforceIf(day_off_shortfall_flags[employee_index].Not())

        blocked_slots = set(employee.blocked_slots)
        if employee.is_religious:
            for day, shift in RELIGIOUS_BLOCKED_SLOTS:
                violation = model.NewBoolVar(f"religious_soft_e{employee_index}_{day}_{shift}")
                model.Add(violation >= work[(employee_index, day, shift)])
                model.Add(violation >= oncall[(employee_index, day, shift)])
                objective_terms.append(((-5000) if payload.policy.hard_rules.enforce_religious_restrictions else 0) * violation)

        for day, shift in blocked_slots:
            violation = model.NewBoolVar(f"blocked_soft_e{employee_index}_{day}_{shift}")
            model.Add(violation >= work[(employee_index, day, shift)])
            model.Add(violation >= oncall[(employee_index, day, shift)])
            objective_terms.append(((-5000) if payload.policy.hard_rules.enforce_blocked_slots else 0) * violation)

    if payload.policy.hard_rules.enforce_day_off_limits:
        for employee_index in range(employee_count):
            for shortfall_employee_index in range(employee_count):
                if employee_index == shortfall_employee_index:
                    continue
                model.Add(total_off_by_employee[employee_index] <= payload.policy.min_days_off).OnlyEnforceIf(
                    day_off_shortfall_flags[shortfall_employee_index]
                )

    for day, shift, position_code in requirement_map:
        model.Add(sum(assign[(employee_index, day, shift, position_code)] for employee_index in range(employee_count)) + uncovered_requirements[(day, shift, position_code)] == requirement_map[(day, shift, position_code)])

    for day, shift in slots:
        model.Add(sum(oncall[(employee_index, day, shift)] for employee_index in range(employee_count)) + uncovered_oncall[(day, shift)] == payload.policy.min_on_call_per_shift)

    for employee_index in range(employee_count):
        for first_slot, second_slot in _build_incompatible_pairs(payload.policy.min_rest_hours):
            violation = model.NewBoolVar(f"rest_soft_e{employee_index}_{first_slot[0]}_{first_slot[1]}_{second_slot[0]}_{second_slot[1]}")
            model.Add(violation <= work[(employee_index, first_slot[0], first_slot[1])])
            model.Add(violation <= work[(employee_index, second_slot[0], second_slot[1])])
            model.Add(violation >= work[(employee_index, first_slot[0], first_slot[1])] + work[(employee_index, second_slot[0], second_slot[1])] - 1)
            objective_terms.append(((-6000) if payload.policy.hard_rules.enforce_rest_hours else 0) * violation)

    objective_terms.extend(-4000 * variable for variable in uncovered_requirements.values())
    objective_terms.extend(((-3500) if payload.policy.hard_rules.enforce_on_call_coverage else 0) * variable for variable in uncovered_oncall.values())
    objective_terms.extend(((-3000) if payload.policy.hard_rules.enforce_min_shifts else 0) * variable for variable in under_min_shifts.values())
    objective_terms.extend(((-2500) if payload.policy.hard_rules.enforce_day_off_limits else 0) * variable for variable in days_off_shortfall.values())
    objective_terms.extend(((-1200) if payload.policy.hard_rules.enforce_day_off_limits else 0) * variable for variable in days_off_excess.values())

    noise = Random(10_000 + attempt_index)
    for employee_index, employee in enumerate(employees):
        preferred_slots = set(employee.preferred_slots)
        preferred_shift_types = set(employee.preferred_shift_types)
        preferred_days = {day for day, _shift in preferred_slots}

        total_days_off = sum(off[(employee_index, day)] for day in range(7))
        second_day_off = model.NewBoolVar(f"second_day_off_e{employee_index}")
        model.Add(total_days_off >= 2).OnlyEnforceIf(second_day_off)
        model.Add(total_days_off <= 1).OnlyEnforceIf(second_day_off.Not())

        weekend_worker = model.NewBoolVar(f"weekend_worker_e{employee_index}")
        weekend_work_total = sum(work[(employee_index, day, shift)] for day, shift in WEEKEND_REWARDED_SLOTS)
        model.Add(weekend_work_total >= 1).OnlyEnforceIf(weekend_worker)
        model.Add(weekend_work_total == 0).OnlyEnforceIf(weekend_worker.Not())

        weekend_bonus_off = model.NewBoolVar(f"weekend_bonus_off_e{employee_index}")
        model.AddBoolAnd([second_day_off, weekend_worker]).OnlyEnforceIf(weekend_bonus_off)
        model.AddBoolOr([second_day_off.Not(), weekend_worker.Not()]).OnlyEnforceIf(weekend_bonus_off.Not())

        objective_terms.append(50 * second_day_off)
        objective_terms.append(80 * weekend_bonus_off)

        if employee.is_religious:
            objective_terms.extend(-12 * off[(employee_index, day)] for day in range(5))
            objective_terms.extend(40 * work[(employee_index, day, shift)] for day, shift in RELIGIOUS_PREFERRED_SLOTS)

        for day, shift in slots:
            if (day, shift) in preferred_slots:
                objective_terms.append(20 * work[(employee_index, day, shift)])
            if shift in preferred_shift_types:
                objective_terms.append(8 * work[(employee_index, day, shift)])
            if day in preferred_days and (day, shift) not in preferred_slots:
                objective_terms.append(-10 * work[(employee_index, day, shift)])
            objective_terms.append(noise.randint(0, 4) * work[(employee_index, day, shift)])

    model.Maximize(sum(objective_terms))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = max(5, min(20, 4 + payload.attempt_count))
    solver.parameters.num_search_workers = 1
    solver.parameters.random_seed = 10_000 + attempt_index

    status = solver.Solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return WeeklySchedulingResponse(
            status="infeasible",
            assignments=[],
            on_call_assignments=[],
            unfilled_requirements=[],
            metrics=[],
            warnings=["לא נמצא פתרון חוקי לנתונים שסופקו."],
        )

    assignments: list[AssignmentResult] = []
    on_call_assignments: list[OnCallResult] = []
    for employee_index, employee in enumerate(employees):
        for day in range(7):
            for shift in SHIFT_ORDER:
                if solver.Value(oncall[(employee_index, day, shift)]) == 1:
                    on_call_assignments.append(OnCallResult(employee_id=employee.id, employee_name=employee.name, day=day, shift=shift))

                for position_code in position_codes:
                    if solver.Value(assign[(employee_index, day, shift, position_code)]) == 1:
                        assignments.append(
                            AssignmentResult(
                                employee_id=employee.id,
                                employee_name=employee.name,
                                day=day,
                                shift=shift,
                                position_code=position_code,
                            )
                        )
    assignments = _fill_uncovered_slots(payload, assignments)
    violations = _collect_final_violations(payload, assignments, on_call_assignments)
    metrics = _build_employee_metrics(payload, assignments)

    coverage_gaps = sum(1 for violation in violations if violation.code in {"UNFILLED_POSITION", "UNFILLED_ONCALL"})
    employee_rule_gaps = len(violations) - coverage_gaps
    warnings: list[str] = []
    if coverage_gaps > 0:
        warnings.append(f"חסר כוח אדם: נותרו {coverage_gaps} פערי איוש פתוחים המחייבים טיפול ידני.")
    if employee_rule_gaps > 0:
        warnings.append(f"נמצאו {employee_rule_gaps} חריגות פעילות בשיבוץ הנוכחי.")

    response_status = "feasible" if status == cp_model.FEASIBLE else "optimal"
    if violations:
        response_status = "partial"

    return WeeklySchedulingResponse(
        status=response_status,
        assignments=sorted(assignments, key=lambda item: (item.day, item.shift, item.employee_name)),
        on_call_assignments=sorted(on_call_assignments, key=lambda item: (item.day, item.shift, item.employee_name)),
        unfilled_requirements=violations,
        metrics=metrics,
        warnings=warnings,
    )


def _collect_rest_relaxations(employees: list, assignments: list[AssignmentResult], min_rest_hours: int) -> list[RuleViolation]:
    violations: list[RuleViolation] = []
    for employee in employees:
        employee_assignments = sorted([assignment for assignment in assignments if assignment.employee_id == employee.id], key=lambda item: (item.day, SHIFT_ORDER.index(item.shift)))
        for index, assignment in enumerate(employee_assignments[:-1]):
            next_assignment = employee_assignments[index + 1]
            if _rest_hours_between(assignment, next_assignment) < min_rest_hours:
                violations.append(RuleViolation(code="REST_HOURS_BROKEN", message=f"הופרה מנוחה מינימלית עבור {employee.name}", day=next_assignment.day, shift=next_assignment.shift, position_code=next_assignment.position_code))
    return violations


def _fill_uncovered_slots(payload: WeeklySchedulingRequest, assignments: list[AssignmentResult]) -> list[AssignmentResult]:
    filled_assignments = list(assignments)
    sorted_requirements = sorted(payload.requirements, key=lambda requirement: (requirement.day, SHIFT_ORDER.index(requirement.shift), requirement.position_code))

    for requirement in sorted_requirements:
        while _count_slot_assignments(filled_assignments, requirement.day, requirement.shift, requirement.position_code) < requirement.required_count:
            candidate = _pick_best_candidate(payload, filled_assignments, requirement.day, requirement.shift, requirement.position_code)
            if candidate is None:
                break

            filled_assignments.append(
                AssignmentResult(
                    employee_id=candidate.id,
                    employee_name=candidate.name,
                    day=requirement.day,
                    shift=requirement.shift,
                    position_code=requirement.position_code,
                )
            )

    return sorted(filled_assignments, key=lambda item: (item.day, SHIFT_ORDER.index(item.shift), item.position_code, item.employee_name))


def _pick_best_candidate(payload: WeeklySchedulingRequest, assignments: list[AssignmentResult], day: int, shift: str, position_code: str):
    ranked_candidates: list[tuple[tuple[int, int, int, int, int, str], object]] = []

    for employee in payload.employees:
        reasons = _evaluate_employee_assignment_violations(payload, employee, assignments, day, shift)
        if reasons:
            continue
        ranked_candidates.append((_candidate_rank(payload, employee, assignments, day, shift), employee))

    if not ranked_candidates:
        return None

    ranked_candidates.sort(key=lambda item: item[0])
    return ranked_candidates[0][1]


def _candidate_rank(payload: WeeklySchedulingRequest, employee, assignments: list[AssignmentResult], day: int, shift: str) -> tuple[int, int, int, int, int, str]:
    day_off_count = _count_employee_day_offs(employee.id, assignments)
    total_shifts = _count_employee_shifts(employee.id, assignments)
    slot_preferred = (day, shift) in set(employee.preferred_slots) or (employee.is_religious and (day, shift) in RELIGIOUS_PREFERRED_SLOTS)

    return (
        0 if day_off_count > payload.policy.max_days_off else 1,
        0 if total_shifts < payload.policy.min_shifts_per_employee else 1,
        -day_off_count,
        total_shifts,
        0 if slot_preferred else 1,
        employee.name,
    )


def _evaluate_employee_assignment_violations(payload: WeeklySchedulingRequest, employee, assignments: list[AssignmentResult], day: int, shift: str) -> list[str]:
    reasons: list[str] = []
    candidate = AssignmentResult(employee_id=employee.id, employee_name=employee.name, day=day, shift=shift, position_code=GENERAL_POSITION_CODE)

    if any(assignment.employee_id == employee.id and assignment.day == day for assignment in assignments):
        reasons.append("העובד כבר משובץ באותו יום")

    if payload.policy.hard_rules.enforce_religious_restrictions and employee.is_religious and (day, shift) in RELIGIOUS_BLOCKED_SLOTS:
        reasons.append("מגבלת דת")

    if payload.policy.hard_rules.enforce_blocked_slots and (day, shift) in set(employee.blocked_slots):
        reasons.append("אילוץ אישי")

    if payload.policy.hard_rules.enforce_rest_hours and any(
        assignment.employee_id == employee.id and _rest_hours_between(assignment, candidate) < payload.policy.min_rest_hours
        for assignment in assignments
    ):
        reasons.append("מנוחה מינימלית")

    if payload.policy.hard_rules.enforce_day_off_limits:
        current_day_off_count = _count_employee_day_offs(employee.id, assignments)
        if not any(assignment.employee_id == employee.id and assignment.day == day for assignment in assignments) and current_day_off_count <= payload.policy.min_days_off:
            reasons.append("פגיעה במינימום ימי חופש")

    return reasons


def _collect_final_violations(payload: WeeklySchedulingRequest, assignments: list[AssignmentResult], on_call_assignments: list[OnCallResult]) -> list[RuleViolation]:
    violations: list[RuleViolation] = []

    for requirement in payload.requirements:
        assigned_count = _count_slot_assignments(assignments, requirement.day, requirement.shift, requirement.position_code)
        uncovered = max(0, requirement.required_count - assigned_count)
        if uncovered > 0:
            violations.append(
                RuleViolation(
                    code="UNFILLED_POSITION",
                    message=f"חסרים {uncovered} עובדים ל{requirement.shift}",
                    day=requirement.day,
                    shift=requirement.shift,
                    position_code=requirement.position_code,
                )
            )

    if payload.policy.hard_rules.enforce_on_call_coverage and payload.policy.min_on_call_per_shift > 0:
        for day in range(7):
            for shift in SHIFT_ORDER:
                assigned_oncall = sum(1 for assignment in on_call_assignments if assignment.day == day and assignment.shift == shift)
                uncovered = max(0, payload.policy.min_on_call_per_shift - assigned_oncall)
                if uncovered > 0:
                    violations.append(RuleViolation(code="UNFILLED_ONCALL", message=f"חסרים {uncovered} כוננים במשמרת", day=day, shift=shift))

    day_off_counts = {employee.id: _count_employee_day_offs(employee.id, assignments) for employee in payload.employees}
    employees_below_min = [employee for employee in payload.employees if day_off_counts[employee.id] < payload.policy.min_days_off]

    for employee in payload.employees:
        total_shifts = _count_employee_shifts(employee.id, assignments)
        day_off_count = day_off_counts[employee.id]
        if payload.policy.hard_rules.enforce_min_shifts and total_shifts < payload.policy.min_shifts_per_employee:
            violations.append(RuleViolation(code="EMPLOYEE_MIN_SHIFTS_UNMET", message=f"לעובד {employee.name} חסרות {payload.policy.min_shifts_per_employee - total_shifts} משמרות להגעה למינימום השבועי"))
        if payload.policy.hard_rules.enforce_day_off_limits and day_off_count < payload.policy.min_days_off:
            violations.append(RuleViolation(code="EMPLOYEE_MIN_DAY_OFF_UNMET", message=f"לעובד {employee.name} חסר לפחות יום חופש מלא אחד"))
        if payload.policy.hard_rules.enforce_day_off_limits and day_off_count > payload.policy.max_days_off:
            violations.append(RuleViolation(code="EMPLOYEE_MAX_DAY_OFF_EXCEEDED", message=f"לעובד {employee.name} יש {day_off_count - payload.policy.max_days_off} ימי חופש מעבר למקסימום"))
        if payload.policy.hard_rules.enforce_day_off_limits and employees_below_min and day_off_count > payload.policy.min_days_off:
            violations.append(RuleViolation(code="DAY_OFF_FAIRNESS_BROKEN", message=f"לעובד {employee.name} יש מעל המינימום ימי חופש בזמן שלעובדים אחרים חסר יום חופש מלא אחד"))

    if payload.policy.hard_rules.enforce_rest_hours:
        violations.extend(_collect_rest_relaxations(payload.employees, assignments, payload.policy.min_rest_hours))
    if payload.policy.hard_rules.enforce_blocked_slots:
        violations.extend(_collect_blocked_slot_relaxations(payload.employees, assignments))
    if payload.policy.hard_rules.enforce_religious_restrictions:
        violations.extend(_collect_religious_relaxations(payload.employees, assignments))

    return violations


def _build_employee_metrics(payload: WeeklySchedulingRequest, assignments: list[AssignmentResult]) -> list[EmployeeMetric]:
    metrics: list[EmployeeMetric] = []

    for employee in payload.employees:
        employee_assignments = [assignment for assignment in assignments if assignment.employee_id == employee.id]
        preferred_slots = set(employee.preferred_slots)
        preferred_shift_types = set(employee.preferred_shift_types)
        day_off_count = _count_employee_day_offs(employee.id, assignments)
        assigned_preferred_slots = sum(
            1
            for assignment in employee_assignments
            if (assignment.day, assignment.shift) in preferred_slots or (employee.is_religious and (assignment.day, assignment.shift) in RELIGIOUS_PREFERRED_SLOTS)
        )
        assigned_against_preference_count = 0
        if preferred_slots or preferred_shift_types:
            assigned_against_preference_count = sum(
                1
                for assignment in employee_assignments
                if (assignment.day, assignment.shift) not in preferred_slots and assignment.shift not in preferred_shift_types
            )

        minimum_shifts_met = len(employee_assignments) >= payload.policy.min_shifts_per_employee
        minimum_days_off_met = day_off_count >= payload.policy.min_days_off
        maximum_days_off_met = day_off_count <= payload.policy.max_days_off
        metrics.append(
            EmployeeMetric(
                employee_id=employee.id,
                employee_name=employee.name,
                total_shifts=len(employee_assignments),
                day_off_count=day_off_count,
                assigned_preferred_slots=assigned_preferred_slots,
                assigned_against_preference_count=assigned_against_preference_count,
                position_diversity_ok=True,
                minimum_shifts_met=minimum_shifts_met,
                minimum_days_off_met=minimum_days_off_met,
                maximum_days_off_met=maximum_days_off_met,
                overall_compliant=minimum_shifts_met and minimum_days_off_met and maximum_days_off_met,
                weekend_shift_count=sum(1 for assignment in employee_assignments if (assignment.day, assignment.shift) in WEEKEND_REWARDED_SLOTS),
            )
        )

    return metrics


def _count_slot_assignments(assignments: list[AssignmentResult], day: int, shift: str, position_code: str) -> int:
    return sum(1 for assignment in assignments if assignment.day == day and assignment.shift == shift and assignment.position_code == position_code)


def _count_employee_day_offs(employee_id: str, assignments: list[AssignmentResult]) -> int:
    return sum(1 for day in range(7) if not any(assignment.employee_id == employee_id and assignment.day == day for assignment in assignments))


def _count_employee_shifts(employee_id: str, assignments: list[AssignmentResult]) -> int:
    return sum(1 for assignment in assignments if assignment.employee_id == employee_id)


def _collect_blocked_slot_relaxations(employees: list, assignments: list[AssignmentResult]) -> list[RuleViolation]:
    violations: list[RuleViolation] = []
    for employee in employees:
        blocked_slots = set(employee.blocked_slots)
        for assignment in assignments:
            if assignment.employee_id == employee.id and (assignment.day, assignment.shift) in blocked_slots:
                violations.append(RuleViolation(code="BLOCKED_SLOT_BROKEN", message=f"הופרו אילוצים אישיים עבור {employee.name}", day=assignment.day, shift=assignment.shift, position_code=assignment.position_code))
    return violations


def _collect_religious_relaxations(employees: list, assignments: list[AssignmentResult]) -> list[RuleViolation]:
    violations: list[RuleViolation] = []
    religious_ids = {employee.id: employee.name for employee in employees if employee.is_religious}
    for assignment in assignments:
        if assignment.employee_id in religious_ids and (assignment.day, assignment.shift) in RELIGIOUS_BLOCKED_SLOTS:
            violations.append(RuleViolation(code="RELIGIOUS_RULE_BROKEN", message=f"הופרה מגבלת דת עבור {religious_ids[assignment.employee_id]}", day=assignment.day, shift=assignment.shift, position_code=assignment.position_code))
    return violations


def _response_rank(response: WeeklySchedulingResponse) -> tuple[int, int, int, int]:
    status_rank = {"optimal": 0, "feasible": 1, "partial": 2, "infeasible": 3}[response.status]
    coverage = sum(1 for violation in response.unfilled_requirements if violation.code in {"UNFILLED_POSITION", "UNFILLED_ONCALL"})
    rule_gaps = len(response.unfilled_requirements) - coverage
    return (status_rank, coverage, rule_gaps, -response.total_assignments)


def _build_incompatible_pairs(min_rest_hours: int) -> list[tuple[tuple[int, str], tuple[int, str]]]:
    slots = [(day, shift) for day in range(7) for shift in SHIFT_ORDER]
    incompatible_pairs: list[tuple[tuple[int, str], tuple[int, str]]] = []
    for index, first_slot in enumerate(slots):
        first_end = _slot_end(*first_slot)
        for second_slot in slots[index + 1 :]:
            second_start = _slot_start(*second_slot)
            if second_start - first_end < min_rest_hours:
                incompatible_pairs.append((first_slot, second_slot))
    return incompatible_pairs


def _slot_start(day: int, shift: str) -> int:
    return day * 24 + SHIFT_START_HOUR[shift]


def _slot_end(day: int, shift: str) -> int:
    return day * 24 + SHIFT_END_HOUR[shift]


def _rest_hours_between(first: AssignmentResult, second: AssignmentResult) -> int:
    earlier, later = (first, second) if _slot_start(first.day, first.shift) <= _slot_start(second.day, second.shift) else (second, first)
    return _slot_start(later.day, later.shift) - _slot_end(earlier.day, earlier.shift)
