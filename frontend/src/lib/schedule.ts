import type {
  AssignmentResult,
  DailyStaffingTemplate,
  EmployeeInput,
  EmployeeMetric,
  RuleViolation,
  SchedulePolicy,
  ShiftRequirement,
  ShiftType,
  WeeklySchedulingResponse,
} from '../types';

export const dayLabels = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
export const shiftLabels: Record<ShiftType, string> = {
  morning: 'בוקר 07-15',
  evening: 'צהריים/ערב 15-23',
  night: 'לילה 23-07',
};
export const shiftOrder: ShiftType[] = ['morning', 'evening', 'night'];
export const religiousBlockedSlots = new Set(['5-evening', '5-night', '6-morning', '6-evening']);
export const religiousPreferredSlots = new Set(['5-morning', '6-night']);
export const GENERAL_POSITION_CODE = 'general';

export interface AssignmentEligibility {
  allowed: boolean;
  reasons: string[];
}

export function createDefaultDailyStaffing(): DailyStaffingTemplate[] {
  return dayLabels.map((label, day) => {
    if (day <= 4) {
      return {
        day,
        label,
        requiredByShift: { morning: 21, evening: 14, night: 10 },
      };
    }

    if (day === 5) {
      return {
        day,
        label,
        requiredByShift: { morning: 10, evening: 10, night: 9 },
      };
    }

    return {
      day,
      label,
      requiredByShift: { morning: 10, evening: 10, night: 10 },
    };
  });
}

export function buildRequirements(dailyStaffing: DailyStaffingTemplate[]): ShiftRequirement[] {
  return dailyStaffing.flatMap((dayRow) =>
    shiftOrder.map((shift) => ({
      day: dayRow.day,
      shift,
      position_code: GENERAL_POSITION_CODE,
      required_count: Number(dayRow.requiredByShift[shift] ?? 0),
    })),
  );
}

export function getPositionLabel(code: string): string {
  return code === GENERAL_POSITION_CODE ? 'איוש כללי' : code;
}

export function getRequiredCount(dailyStaffing: DailyStaffingTemplate[], day: number, shift: ShiftType): number {
  return dailyStaffing.find((item) => item.day === day)?.requiredByShift[shift] ?? 0;
}

export function employeeNameMap(employees: EmployeeInput[]): Record<string, string> {
  return Object.fromEntries(employees.map((employee) => [employee.id, employee.name]));
}

export function getDaysOff(employees: EmployeeInput[], assignments: AssignmentResult[]) {
  return dayLabels.map((label, day) => ({
    day,
    label,
    employees: employees.filter((employee) => {
      const hasAssignment = assignments.some((assignment) => assignment.employee_id === employee.id && assignment.day === day);
      return !hasAssignment;
    }),
  }));
}

export function computeManualMetrics(
  employees: EmployeeInput[],
  assignments: AssignmentResult[],
  daysOff: ReturnType<typeof getDaysOff>,
  policy: Pick<SchedulePolicy, 'min_shifts_per_employee' | 'min_days_off' | 'max_days_off'>,
): EmployeeMetric[] {
  return employees.map((employee) => {
    const employeeAssignments = assignments.filter((assignment) => assignment.employee_id === employee.id);
    const dayOffCount = daysOff.filter((day) => day.employees.some((item) => item.id === employee.id)).length;
    const assignedPreferredSlots = employeeAssignments.filter((assignment) =>
      employee.preferred_slots.some(([preferredDay, preferredShift]) => preferredDay === assignment.day && preferredShift === assignment.shift) ||
      (employee.is_religious && isReligiousPreferredSlot(assignment.day, assignment.shift)),
    ).length;

    const uniquePositions = new Set(employeeAssignments.map((assignment) => assignment.position_code));

    return {
      employee_id: employee.id,
      employee_name: employee.name,
      total_shifts: employeeAssignments.length,
      day_off_count: dayOffCount,
      assigned_preferred_slots: assignedPreferredSlots,
      assigned_against_preference_count:
        employee.preferred_slots.length === 0 && employee.preferred_shift_types.length === 0
          ? 0
          : employeeAssignments.filter(
              (assignment) =>
                !employee.preferred_slots.some(([day, shift]) => day === assignment.day && shift === assignment.shift) &&
                !employee.preferred_shift_types.includes(assignment.shift),
            ).length,
      position_diversity_ok: uniquePositions.size >= 1,
      minimum_shifts_met: employeeAssignments.length >= policy.min_shifts_per_employee,
      minimum_days_off_met: dayOffCount >= policy.min_days_off,
      maximum_days_off_met: dayOffCount <= policy.max_days_off,
      overall_compliant:
        employeeAssignments.length >= policy.min_shifts_per_employee &&
        dayOffCount >= policy.min_days_off &&
        dayOffCount <= policy.max_days_off,
      weekend_shift_count: employeeAssignments.filter((assignment) => isWeekendRewardedSlot(assignment.day, assignment.shift)).length,
    };
  });
}

export function createEmptySchedule(): WeeklySchedulingResponse {
  return {
    status: 'infeasible',
    assignments: [],
    on_call_assignments: [],
    unfilled_requirements: [],
    metrics: [],
    warnings: [],
    total_assignments: 0,
  };
}

export function validateManualMove(params: {
  assignments: AssignmentResult[];
  employees: EmployeeInput[];
  policy: Pick<SchedulePolicy, 'min_rest_hours' | 'min_days_off'>;
  employeeId: string;
  day: number;
  shift: ShiftType;
  positionCode: string;
  source?: AssignmentResult;
}): string[] {
  return evaluateAssignmentEligibility(params).reasons;
}

export function evaluateAssignmentEligibility(params: {
  assignments: AssignmentResult[];
  employees: EmployeeInput[];
  policy: Pick<SchedulePolicy, 'min_rest_hours' | 'min_days_off'>;
  employeeId: string;
  day: number;
  shift: ShiftType;
  positionCode: string;
  source?: AssignmentResult;
}): AssignmentEligibility {
  const { assignments, employees, policy, employeeId, day, shift, positionCode, source } = params;
  const employee = employees.find((item) => item.id === employeeId);
  if (!employee) {
    return { allowed: false, reasons: ['העובד לא נמצא ברשימת העובדים'] };
  }

  const nextAssignment: AssignmentResult = {
    employee_id: employeeId,
    employee_name: employee.name,
    day,
    shift,
    position_code: positionCode,
  };

  const remainingAssignments = assignments.filter((assignment) => {
    if (!source) {
      return !(assignment.employee_id === employeeId && assignment.day === day && assignment.shift === shift);
    }

    return !(
      assignment.employee_id === source.employee_id &&
      assignment.day === source.day &&
      assignment.shift === source.shift &&
      assignment.position_code === source.position_code
    );
  });

  const warnings: string[] = [];

  if (employee.is_religious && religiousBlockedSlots.has(`${day}-${shift}`)) {
    warnings.push('העובד מוגדר כדתי והמשמרת חסומה');
  }

  if (employee.blocked_slots.some(([blockedDay, blockedShift]) => blockedDay === day && blockedShift === shift)) {
    warnings.push('המשמרת חסומה עבור העובד לפי האילוצים שהוזנו');
  }

  const restConflict = remainingAssignments.some(
    (assignment) => assignment.employee_id === employeeId && restHoursBetween(assignment, nextAssignment) < policy.min_rest_hours,
  );
  if (restConflict) {
    warnings.push(`שיבוץ זה יוצר פחות מ-${policy.min_rest_hours} שעות מנוחה בין משמרות`);
  }

  const alreadyAssignedSameDay = remainingAssignments.some(
    (assignment) => assignment.employee_id === employeeId && assignment.day === day && assignment.shift !== shift,
  );
  if (alreadyAssignedSameDay) {
    warnings.push('העובד כבר משובץ באותו יום למשמרת אחרת');
  }

  const currentDayOffCount = countEmployeeDaysOff(employeeId, remainingAssignments);
  const targetDayAlreadyWorked = remainingAssignments.some((assignment) => assignment.employee_id === employeeId && assignment.day === day);
  if (!targetDayAlreadyWorked && currentDayOffCount <= policy.min_days_off) {
    warnings.push('שיבוץ זה יוריד את העובד מתחת למינימום ימי החופש');
  }

  return { allowed: warnings.length === 0, reasons: warnings };
}

export function splitEmployeesByEligibility(params: {
  employees: EmployeeInput[];
  assignments: AssignmentResult[];
  policy: Pick<SchedulePolicy, 'min_rest_hours' | 'min_days_off'>;
  day: number;
  shift: ShiftType;
  positionCode?: string;
}) {
  const allowed: EmployeeInput[] = [];
  const warned: Array<{ employee: EmployeeInput; warning: string }> = [];

  for (const employee of params.employees) {
    const eligibility = evaluateAssignmentEligibility({
      assignments: params.assignments,
      employees: params.employees,
      policy: params.policy,
      employeeId: employee.id,
      day: params.day,
      shift: params.shift,
      positionCode: params.positionCode ?? GENERAL_POSITION_CODE,
    });

    if (eligibility.allowed) {
      allowed.push(employee);
    } else {
      warned.push({ employee, warning: eligibility.reasons.join(' | ') });
    }
  }

  return { allowed, warned };
}

export function restHoursBetween(first: { day: number; shift: ShiftType }, second: { day: number; shift: ShiftType }) {
  const [earlier, later] = slotStart(first.day, first.shift) <= slotStart(second.day, second.shift) ? [first, second] : [second, first];
  return slotStart(later.day, later.shift) - slotEnd(earlier.day, earlier.shift);
}

export function slotStart(day: number, shift: ShiftType) {
  const base = day * 24;
  if (shift === 'morning') {
    return base + 7;
  }
  if (shift === 'evening') {
    return base + 15;
  }
  return base + 23;
}

export function slotEnd(day: number, shift: ShiftType) {
  const base = day * 24;
  if (shift === 'morning') {
    return base + 15;
  }
  if (shift === 'evening') {
    return base + 23;
  }
  return base + 31;
}

export function isWeekendRewardedSlot(day: number, shift: ShiftType) {
  return (day === 5 && (shift === 'evening' || shift === 'night')) || (day === 6 && (shift === 'morning' || shift === 'evening'));
}

export function isReligiousPreferredSlot(day: number, shift: ShiftType) {
  return religiousPreferredSlots.has(`${day}-${shift}`);
}

export function summarizeCoverageViolations(violations: RuleViolation[]) {
  return violations.reduce<Record<string, number>>((summary, violation) => {
    summary[violation.code] = (summary[violation.code] ?? 0) + 1;
    return summary;
  }, {});
}

export function calculateClientViolations(params: {
  employees: EmployeeInput[];
  dailyStaffing: DailyStaffingTemplate[];
  assignments: AssignmentResult[];
  policy: Pick<SchedulePolicy, 'min_shifts_per_employee' | 'min_days_off' | 'max_days_off'>;
}): RuleViolation[] {
  const { employees, dailyStaffing, assignments, policy } = params;
  const violations: RuleViolation[] = [];

  for (let day = 0; day < 7; day += 1) {
    for (const shift of shiftOrder) {
      const assignedCount = assignments.filter(
        (assignment) => assignment.day === day && assignment.shift === shift,
      ).length;
      const requiredCount = getRequiredCount(dailyStaffing, day, shift);
      if (assignedCount < requiredCount) {
        violations.push({
          code: 'UNFILLED_POSITION',
          message: `חסרים ${requiredCount - assignedCount} עובדים ל${shiftLabels[shift]}`,
          day,
          shift,
          position_code: GENERAL_POSITION_CODE,
        });
      }
    }
  }

  const daysOff = getDaysOff(employees, assignments);
  const employeesBelowMin: EmployeeInput[] = [];
  const employeesAboveMin: EmployeeInput[] = [];
  for (const employee of employees) {
    const employeeAssignments = assignments.filter((assignment) => assignment.employee_id === employee.id);
    const employeeDaysOff = daysOff.filter((day) => day.employees.some((item) => item.id === employee.id)).length;
    if (employeeAssignments.length < policy.min_shifts_per_employee) {
      violations.push({
        code: 'EMPLOYEE_MIN_SHIFTS_UNMET',
        message: `לעובד ${employee.name} חסרות ${policy.min_shifts_per_employee - employeeAssignments.length} משמרות להגעה למינימום השבועי`,
        day: null,
        shift: null,
        position_code: null,
      });
    }
    if (employeeDaysOff < policy.min_days_off) {
      employeesBelowMin.push(employee);
      violations.push({
        code: 'EMPLOYEE_MIN_DAY_OFF_UNMET',
        message: `לעובד ${employee.name} חסר לפחות יום חופש מלא אחד`,
        day: null,
        shift: null,
        position_code: null,
      });
    }
    if (employeeDaysOff > policy.max_days_off) {
      violations.push({
        code: 'EMPLOYEE_MAX_DAY_OFF_EXCEEDED',
        message: `לעובד ${employee.name} יש ${employeeDaysOff - policy.max_days_off} ימי חופש מעבר למקסימום`,
        day: null,
        shift: null,
        position_code: null,
      });
    }
    if (employeeDaysOff > policy.min_days_off) {
      employeesAboveMin.push(employee);
    }
  }

  if (employeesBelowMin.length > 0) {
    for (const employee of employeesAboveMin) {
      violations.push({
        code: 'DAY_OFF_FAIRNESS_BROKEN',
        message: `לעובד ${employee.name} יש מעל המינימום ימי חופש בזמן שלעובדים אחרים חסר יום חופש מלא אחד`,
        day: null,
        shift: null,
        position_code: null,
      });
    }
  }

  return violations;
}

export function buildLiveWarnings(violations: RuleViolation[]) {
  const messages: string[] = [];
  const coverageGaps = violations.filter((violation) => violation.code === 'UNFILLED_POSITION').length;
  const dayOffIssues = violations.filter((violation) =>
    ['EMPLOYEE_MIN_DAY_OFF_UNMET', 'EMPLOYEE_MAX_DAY_OFF_EXCEEDED', 'DAY_OFF_FAIRNESS_BROKEN'].includes(violation.code),
  ).length;
  const shiftIssues = violations.filter((violation) => violation.code === 'EMPLOYEE_MIN_SHIFTS_UNMET').length;

  if (coverageGaps > 0) {
    messages.push(`חסר כוח אדם: נותרו ${coverageGaps} פערי איוש פתוחים.`);
  }
  if (dayOffIssues > 0) {
    messages.push(`יש ${dayOffIssues} חריגות הקשורות לימי חופש והוגנות חלוקה.`);
  }
  if (shiftIssues > 0) {
    messages.push(`יש ${shiftIssues} עובדים שעדיין לא עומדים במינימום המשמרות.`);
  }

  return messages;
}

function countEmployeeDaysOff(employeeId: string, assignments: AssignmentResult[]) {
  let daysOff = 0;
  for (let day = 0; day < 7; day += 1) {
    const hasAssignment = assignments.some((assignment) => assignment.employee_id === employeeId && assignment.day === day);
    if (!hasAssignment) {
      daysOff += 1;
    }
  }
  return daysOff;
}
