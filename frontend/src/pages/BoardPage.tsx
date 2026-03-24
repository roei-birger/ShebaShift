import { Alert, Stack } from '@mui/material';

import { ScheduleBoard } from '../components/ScheduleBoard';
import { ScheduleSummary } from '../components/ScheduleSummary';
import type { AssignmentResult, DailyStaffingTemplate, EmployeeInput, RuleViolation, SchedulePolicy, WeeklySchedulingResponse } from '../types';

interface BoardPageProps {
  employees: EmployeeInput[];
  positions: DailyStaffingTemplate[];
  assignments: AssignmentResult[];
  violations: RuleViolation[];
  warnings: string[];
  result: WeeklySchedulingResponse | null;
  policy: SchedulePolicy;
  attemptCount: number;
  onAssignmentsChange: (assignments: AssignmentResult[]) => void;
  onAttemptCountChange: (attemptCount: number) => void;
  onPolicyChange: (policy: SchedulePolicy) => void;
  onRetrySolve: () => void;
  onExportCsv: () => void;
  onExportPdf: () => void;
}

export function BoardPage({
  employees,
  positions,
  assignments,
  violations,
  warnings,
  result,
  policy,
  attemptCount,
  onAssignmentsChange,
  onAttemptCountChange,
  onPolicyChange,
  onRetrySolve,
  onExportCsv,
  onExportPdf,
}: BoardPageProps) {
  if (employees.length === 0) {
    return <Alert severity="info">התחל בטעינת קובץ CSV ממסך ההגדרות.</Alert>;
  }

  return (
    <Stack spacing={3}>
      <ScheduleSummary
        employeeCount={employees.length}
        assignmentCount={assignments.length}
        warningCount={violations.length}
        status={result?.status ?? 'draft'}
        attemptCount={attemptCount}
        policy={policy}
        onAttemptCountChange={onAttemptCountChange}
        onPolicyChange={onPolicyChange}
        onRetry={onRetrySolve}
      />
      <ScheduleBoard
        employees={employees}
        positions={positions}
        assignments={assignments}
        policy={policy}
        violations={violations}
        warnings={warnings}
        onAssignmentsChange={onAssignmentsChange}
        onExportCsv={onExportCsv}
        onExportPdf={onExportPdf}
      />
    </Stack>
  );
}
