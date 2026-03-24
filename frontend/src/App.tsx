import { useMemo, useState } from 'react';

import { Alert, Box } from '@mui/material';

import { normalizeGoogleFormsCsv, solveWeeklySchedule } from './api';
import { AppShell } from './components/AppShell';
import { BoardPage } from './pages/BoardPage';
import { DashboardPage } from './pages/DashboardPage';
import { DaysOffPage } from './pages/DaysOffPage';
import { EmployeeSchedulePage } from './pages/EmployeeSchedulePage';
import { SetupPage } from './pages/SetupPage';
import { AppThemeProvider } from './theme/AppThemeProvider';
import { exportScheduleCsv, exportSchedulePdf } from './lib/export';
import {
  buildLiveWarnings,
  buildRequirements,
  calculateClientViolations,
  computeManualMetrics,
  createDefaultDailyStaffing,
  getDaysOff,
} from './lib/schedule';
import type {
  AssignmentResult,
  CsvImportResponse,
  DailyStaffingTemplate,
  EmployeeInput,
  ImportedEmployee,
  SchedulePolicy,
  WeeklySchedulingResponse,
} from './types';

const defaultPolicy: SchedulePolicy = {
  min_rest_hours: 16,
  min_shifts_per_employee: 4,
  min_days_off: 1,
  max_days_off: 2,
  min_on_call_per_shift: 0,
  hard_rules: {
    enforce_rest_hours: true,
    enforce_blocked_slots: true,
    enforce_religious_restrictions: true,
    enforce_min_shifts: true,
    enforce_day_off_limits: true,
    enforce_on_call_coverage: false,
  },
};

export default function App() {
  const [mode, setMode] = useState<'light' | 'dark'>('dark');
  const [tab, setTab] = useState(0);
  const [fileName, setFileName] = useState<string | null>(null);
  const [importedData, setImportedData] = useState<CsvImportResponse | null>(null);
  const [employees, setEmployees] = useState<EmployeeInput[]>([]);
  const [positions, setPositions] = useState<DailyStaffingTemplate[]>(createDefaultDailyStaffing());
  const [policy, setPolicy] = useState<SchedulePolicy>(defaultPolicy);
  const [attemptCount, setAttemptCount] = useState(10);
  const [result, setResult] = useState<WeeklySchedulingResponse | null>(null);
  const [assignments, setAssignments] = useState<AssignmentResult[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isSolving, setIsSolving] = useState(false);

  const daysOff = useMemo(() => getDaysOff(employees, assignments), [employees, assignments]);
  const metrics = useMemo(() => computeManualMetrics(employees, assignments, daysOff, policy), [employees, assignments, daysOff, policy]);
  const liveViolations = useMemo(
    () =>
      calculateClientViolations({
        employees,
        dailyStaffing: positions,
        assignments,
        policy,
      }),
    [employees, positions, assignments, policy],
  );
  const liveWarnings = useMemo(() => buildLiveWarnings(liveViolations), [liveViolations]);

  const handleFileSelected = async (file: File) => {
    try {
      setIsImporting(true);
      setImportError(null);
      const data = await normalizeGoogleFormsCsv(file);
      setImportedData(data);
      setEmployees(data.employees.map(mapImportedEmployeeToInput));
      setAssignments([]);
      setResult(null);
      setFileName(file.name);
      setTab(0);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'שגיאה לא צפויה בטעינת הקובץ.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleSolve = async () => {
    if (employees.length === 0) {
      setImportError('יש לטעון קובץ עובדים לפני הרצת שיבוץ.');
      return;
    }

    try {
      setIsSolving(true);
      setImportError(null);
      const scheduleResult = await solveWeeklySchedule({
        employees,
        requirements: buildRequirements(positions),
        policy,
        attempt_count: attemptCount,
      });
      setResult(scheduleResult);
      setAssignments(scheduleResult.assignments);
      setTab(1);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'שגיאה לא צפויה בהרצת השיבוץ.');
    } finally {
      setIsSolving(false);
    }
  };

  const handleExportCsv = () => {
    exportScheduleCsv({ assignments, employees, positions });
  };

  const handleExportPdf = () => {
    exportSchedulePdf({ assignments, employees, positions });
  };

  const page = useMemo(() => {
    switch (tab) {
      case 0:
        return (
          <SetupPage
            fileName={fileName}
            importedData={importedData}
            positions={positions}
            policy={policy}
            attemptCount={attemptCount}
            importError={importError}
            isImporting={isImporting}
            isSolving={isSolving}
            onFileSelected={handleFileSelected}
            onPositionsChange={setPositions}
            onPolicyChange={setPolicy}
            onAttemptCountChange={setAttemptCount}
            onSolve={handleSolve}
          />
        );
      case 1:
        return (
          <BoardPage
            employees={employees}
            positions={positions}
            assignments={assignments}
            violations={liveViolations}
            warnings={liveWarnings}
            result={result}
            policy={policy}
            attemptCount={attemptCount}
            onAssignmentsChange={setAssignments}
            onAttemptCountChange={setAttemptCount}
            onPolicyChange={setPolicy}
            onRetrySolve={handleSolve}
            onExportCsv={handleExportCsv}
            onExportPdf={handleExportPdf}
          />
        );
      case 2:
        return <DaysOffPage daysOff={daysOff} />;
      case 3:
        return <EmployeeSchedulePage employees={employees} assignments={assignments} />;
      case 4:
        return <DashboardPage employees={employees} metrics={metrics} />;
      default:
        return <Box />;
    }
  }, [
    assignments,
    daysOff,
    employees,
    fileName,
    importedData,
    importError,
    isImporting,
    isSolving,
    liveWarnings,
    liveViolations,
    metrics,
    policy,
    positions,
    result,
    tab,
  ]);

  return (
    <AppThemeProvider mode={mode}>
      <AppShell
        tab={tab}
        onTabChange={(_, nextTab) => setTab(nextTab)}
        mode={mode}
        onToggleMode={() => setMode((currentMode) => (currentMode === 'dark' ? 'light' : 'dark'))}
      >
        {importedData && liveViolations.some((violation) => violation.code === 'UNFILLED_POSITION') ? (
          <Alert severity="warning">
            זוהה תרחיש חוסר כוח אדם. המערכת השאירה חורים בלוח, ויש להשלים ידנית באמצעות Drag & Drop.
          </Alert>
        ) : null}
        {page}
      </AppShell>
    </AppThemeProvider>
  );
}

function mapImportedEmployeeToInput(employee: ImportedEmployee): EmployeeInput {
  return {
    id: employee.employee_id,
    name: employee.employee_name,
    notes: employee.notes,
    is_religious: employee.is_religious,
    blocked_slots: employee.blocked_slots,
    preferred_slots: employee.preferred_slots,
    preferred_shift_types: Array.from(new Set(employee.preferred_slots.map(([, shift]) => shift))),
  };
}
