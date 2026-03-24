export type ShiftType = 'morning' | 'evening' | 'night';

export interface DayPreference {
  day: number;
  header: string;
  raw_value: string;
  normalized_shift: ShiftType | null;
  is_day_off: boolean;
}

export interface EmployeeInput {
  id: string;
  name: string;
  notes: string;
  is_religious: boolean;
  blocked_slots: Array<[number, ShiftType]>;
  preferred_slots: Array<[number, ShiftType]>;
  preferred_shift_types: ShiftType[];
}

export interface ImportedEmployee {
  employee_id: string;
  employee_name: string;
  first_name: string;
  last_name: string;
  personal_number: string;
  phone: string;
  national_id: string;
  notes: string;
  is_religious: boolean;
  preferred_slots: Array<[number, ShiftType]>;
  blocked_slots: Array<[number, ShiftType]>;
  day_preferences: DayPreference[];
  raw_preferences: Record<string, string>;
}

export interface CsvImportResponse {
  imported_count: number;
  detected_columns: string[];
  detected_day_columns: string[];
  warnings: string[];
  preview: ImportedEmployee[];
  employees: ImportedEmployee[];
}

export interface DailyStaffingTemplate {
  day: number;
  label: string;
  requiredByShift: Record<ShiftType, number>;
}

export interface ShiftRequirement {
  day: number;
  shift: ShiftType;
  position_code: string;
  required_count: number;
}

export interface HardRuleSettings {
  enforce_rest_hours: boolean;
  enforce_blocked_slots: boolean;
  enforce_religious_restrictions: boolean;
  enforce_min_shifts: boolean;
  enforce_day_off_limits: boolean;
  enforce_on_call_coverage: boolean;
}

export interface SchedulePolicy {
  min_rest_hours: number;
  min_shifts_per_employee: number;
  min_days_off: number;
  max_days_off: number;
  min_on_call_per_shift: number;
  hard_rules: HardRuleSettings;
}

export interface WeeklySchedulingRequest {
  employees: EmployeeInput[];
  requirements: ShiftRequirement[];
  policy: SchedulePolicy;
  attempt_count: number;
}

export interface AssignmentResult {
  employee_id: string;
  employee_name: string;
  day: number;
  shift: ShiftType;
  position_code: string;
}

export interface OnCallResult {
  employee_id: string;
  employee_name: string;
  day: number;
  shift: ShiftType;
}

export interface RuleViolation {
  code: string;
  message: string;
  day: number | null;
  shift: ShiftType | null;
  position_code: string | null;
}

export interface EmployeeMetric {
  employee_id: string;
  employee_name: string;
  total_shifts: number;
  day_off_count: number;
  assigned_preferred_slots: number;
  assigned_against_preference_count: number;
  position_diversity_ok: boolean;
  minimum_shifts_met: boolean;
  minimum_days_off_met: boolean;
  maximum_days_off_met: boolean;
  overall_compliant: boolean;
  weekend_shift_count: number;
}

export interface WeeklySchedulingResponse {
  status: 'optimal' | 'feasible' | 'partial' | 'infeasible';
  assignments: AssignmentResult[];
  on_call_assignments: OnCallResult[];
  unfilled_requirements: RuleViolation[];
  metrics: EmployeeMetric[];
  warnings: string[];
  total_assignments: number;
}
