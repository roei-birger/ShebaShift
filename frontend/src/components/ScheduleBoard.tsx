import { DndContext, type DragEndEvent, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
import TableViewOutlinedIcon from '@mui/icons-material/TableViewOutlined';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  List,
  ListItem,
  Paper,
  Snackbar,
  Stack,
  Typography,
} from '@mui/material';
import { useMemo, useState } from 'react';

import {
  dayLabels,
  evaluateAssignmentEligibility,
  GENERAL_POSITION_CODE,
  getRequiredCount,
  restHoursBetween,
  shiftLabels,
  shiftOrder,
  splitEmployeesByEligibility,
} from '../lib/schedule';
import type { AssignmentResult, DailyStaffingTemplate, EmployeeInput, RuleViolation, SchedulePolicy, ShiftType } from '../types';

interface ScheduleBoardProps {
  employees: EmployeeInput[];
  positions: DailyStaffingTemplate[];
  assignments: AssignmentResult[];
  policy: Pick<SchedulePolicy, 'min_rest_hours' | 'min_days_off'>;
  violations: RuleViolation[];
  warnings: string[];
  onAssignmentsChange: (assignments: AssignmentResult[]) => void;
  onExportCsv: () => void;
  onExportPdf: () => void;
}

type SlotSelection = {
  day: number;
  shift: ShiftType;
};

type DragData =
  | {
      type: 'assignment';
      employeeId: string;
      assignment: AssignmentResult;
    }
  | {
      type: 'available';
      employeeId: string;
    };

type PendingMove = {
  employeeId: string;
  targetDay: number;
  targetShift: ShiftType;
  targetPositionCode: string;
  source?: AssignmentResult;
  warnings: string[];
};

export function ScheduleBoard({
  employees,
  positions,
  assignments,
  policy,
  violations,
  warnings,
  onAssignmentsChange,
  onExportCsv,
  onExportPdf,
}: ScheduleBoardProps) {
  const [selectedSlot, setSelectedSlot] = useState<SlotSelection>({ day: 0, shift: 'morning' });
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  const employeeBuckets = useMemo(
    () =>
      splitEmployeesByEligibility({
        employees,
        assignments,
        policy,
        day: selectedSlot.day,
        shift: selectedSlot.shift,
        positionCode: GENERAL_POSITION_CODE,
      }),
    [assignments, employees, policy, selectedSlot.day, selectedSlot.shift],
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || typeof over.id !== 'string' || !over.id.startsWith('slot:')) {
      return;
    }

    const data = active.data.current as DragData | undefined;
    if (!data) {
      return;
    }

    const [, dayText, shiftText, positionCode] = over.id.split(':');
    const day = Number(dayText);
    const shift = shiftText as ShiftType;

    const moveWarnings = evaluateAssignmentEligibility({
      assignments,
      employees,
      policy,
      employeeId: data.employeeId,
      day,
      shift,
      positionCode,
      source: data.type === 'assignment' ? data.assignment : undefined,
    }).reasons;

    const nextMove: PendingMove = {
      employeeId: data.employeeId,
      targetDay: day,
      targetShift: shift,
      targetPositionCode: positionCode,
      source: data.type === 'assignment' ? data.assignment : undefined,
      warnings: moveWarnings,
    };

    if (moveWarnings.length > 0) {
      setPendingMove(nextMove);
      return;
    }

    applyMove(nextMove);
  };

  const applyMove = (move: PendingMove) => {
    const employee = employees.find((item) => item.id === move.employeeId);
    if (!employee) {
      return;
    }

    const remainingAssignments = assignments.filter((assignment) => {
      if (move.source) {
        return !(
          assignment.employee_id === move.source.employee_id &&
          assignment.day === move.source.day &&
          assignment.shift === move.source.shift &&
          assignment.position_code === move.source.position_code
        );
      }

      return !(assignment.employee_id === move.employeeId && assignment.day === move.targetDay && assignment.shift === move.targetShift);
    });

    const withoutDuplicateTarget = remainingAssignments.filter(
      (assignment) =>
        !(assignment.employee_id === move.employeeId && assignment.day === move.targetDay && assignment.shift === move.targetShift),
    );

    const nextAssignments = [
      ...withoutDuplicateTarget,
      {
        employee_id: move.employeeId,
        employee_name: employee.name,
        day: move.targetDay,
        shift: move.targetShift,
        position_code: move.targetPositionCode,
      },
    ].sort((left, right) =>
      left.day - right.day ||
      shiftOrder.indexOf(left.shift) - shiftOrder.indexOf(right.shift) ||
      left.position_code.localeCompare(right.position_code) ||
      left.employee_name.localeCompare(right.employee_name),
    );

    onAssignmentsChange(nextAssignments);
    setSelectedSlot({ day: move.targetDay, shift: move.targetShift });
    setFeedbackMessage(move.warnings.length > 0 ? `עודכן עם חריגה מאושרת: ${move.warnings.join(' | ')}` : 'השיבוץ עודכן בהצלחה.');
    setPendingMove(null);
  };

  if (employees.length === 0) {
    return <Alert severity="info">יש לטעון תחילה קובץ עובדים ממסך ההגדרות.</Alert>;
  }

  return (
    <>
      <Stack spacing={3}>
        <Card>
          <CardContent>
            <Stack direction={{ xs: 'column', lg: 'row' }} justifyContent="space-between" spacing={2}>
              <Stack spacing={1}>
                <Typography variant="h6" fontWeight={700}>
                  לוח תכנון אינטראקטיבי
                </Typography>
                <Typography color="text.secondary">
                  גרור עובדים בין עמדות ומשמרות. חריגות יוצגו בזמן אמת וידרשו אישור מפורש.
                </Typography>
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <Button variant="outlined" startIcon={<TableViewOutlinedIcon />} onClick={onExportCsv}>
                  ייצוא CSV
                </Button>
                <Button variant="contained" startIcon={<PictureAsPdfOutlinedIcon />} onClick={onExportPdf}>
                  ייצוא PDF
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>

        {warnings.map((warning) => (
          <Alert key={warning} severity="warning" icon={<DownloadOutlinedIcon />}>
            {warning}
          </Alert>
        ))}

        {violations.length > 0 ? (
          <Alert severity="error">
            {violations.map((violation) => violation.message).join(' | ')}
          </Alert>
        ) : null}

        <Card>
          <CardContent>
            <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
              <Stack direction={{ xs: 'column', lg: 'row' }} spacing={3}>
                <Box sx={{ width: { xs: '100%', lg: 320 }, flexShrink: 0 }}>
                  <AvailableEmployeesPanel
                    availableEmployees={employeeBuckets.allowed}
                    warnedEmployees={employeeBuckets.warned}
                    selectedSlot={selectedSlot}
                  />
                </Box>

                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                  <Paper variant="outlined" sx={{ p: 2, overflowX: 'auto' }}>
                    <Box
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(7, minmax(300px, 1fr))',
                        gap: 2,
                        minWidth: 2150,
                      }}
                    >
                      {dayLabels.map((dayLabel, day) => (
                        <Paper key={dayLabel} variant="outlined" sx={{ p: 1.5 }}>
                          <Stack spacing={1.5}>
                            <Typography variant="subtitle1" fontWeight={700}>
                              {dayLabel}
                            </Typography>
                            {shiftOrder.map((shift) => (
                              <ShiftSection
                                key={`${day}-${shift}`}
                                day={day}
                                shift={shift}
                                dailyStaffing={positions}
                                assignments={assignments}
                                minRestHours={policy.min_rest_hours}
                                selected={selectedSlot.day === day && selectedSlot.shift === shift}
                                onSelect={() => setSelectedSlot({ day, shift })}
                              />
                            ))}
                          </Stack>
                        </Paper>
                      ))}
                    </Box>
                  </Paper>
                </Box>
              </Stack>
            </DndContext>
          </CardContent>
        </Card>
      </Stack>

      <Dialog open={Boolean(pendingMove)} onClose={() => setPendingMove(null)} maxWidth="sm" fullWidth>
        <DialogTitle>אישור חריגה</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5}>
            <Typography>
              השיבוץ המבוקש יוצר חריגה. האם לאשר את ההעברה למרות האזהרות?
            </Typography>
            {pendingMove?.warnings.map((warning) => (
              <Alert key={warning} severity="warning">
                {warning}
              </Alert>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingMove(null)}>ביטול</Button>
          <Button variant="contained" color="warning" onClick={() => pendingMove && applyMove(pendingMove)}>
            אשר חריגה
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(feedbackMessage)} autoHideDuration={3500} onClose={() => setFeedbackMessage('')}>
        <Alert severity={feedbackMessage.includes('חריגה') ? 'warning' : 'success'} onClose={() => setFeedbackMessage('')}>
          {feedbackMessage}
        </Alert>
      </Snackbar>
    </>
  );
}

interface ShiftSectionProps {
  day: number;
  shift: ShiftType;
  dailyStaffing: DailyStaffingTemplate[];
  assignments: AssignmentResult[];
  minRestHours: number;
  selected: boolean;
  onSelect: () => void;
}

function ShiftSection({ day, shift, dailyStaffing, assignments, minRestHours, selected, onSelect }: ShiftSectionProps) {
  const shiftAssignments = assignments.filter((assignment) => assignment.day === day && assignment.shift === shift);
  const requiredCount = getRequiredCount(dailyStaffing, day, shift);
  return (
    <Paper
      variant="outlined"
      onClick={onSelect}
      sx={{
        p: 1.5,
        borderColor: selected ? 'primary.main' : 'divider',
        boxShadow: selected ? 2 : 0,
        cursor: 'pointer',
      }}
    >
      <Stack spacing={1.25}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography variant="subtitle2" fontWeight={700}>
            {shiftLabels[shift]}
          </Typography>
          <Chip size="small" label={`${shiftAssignments.length} משובצים`} />
        </Stack>
        <DroppablePositionSlot
          day={day}
          shift={shift}
          positionCode={GENERAL_POSITION_CODE}
          positionLabel="איוש כללי"
          requiredCount={requiredCount}
          assignments={shiftAssignments}
          allAssignments={assignments}
          minRestHours={minRestHours}
        />
      </Stack>
    </Paper>
  );
}

interface DroppablePositionSlotProps {
  day: number;
  shift: ShiftType;
  positionCode: string;
  positionLabel: string;
  requiredCount: number;
  assignments: AssignmentResult[];
  allAssignments: AssignmentResult[];
  minRestHours: number;
}

function DroppablePositionSlot({ day, shift, positionCode, positionLabel, requiredCount, assignments, allAssignments, minRestHours }: DroppablePositionSlotProps) {
  const { isOver, setNodeRef } = useDroppable({ id: `slot:${day}:${shift}:${positionCode}` });
  const missing = Math.max(0, requiredCount - assignments.length);
  const statusColor = missing > 0 ? 'warning' : assignments.length > requiredCount ? 'error' : 'success';

  return (
    <Paper ref={setNodeRef} variant="outlined" sx={{ p: 1, minHeight: 110, bgcolor: isOver ? 'action.hover' : 'background.default', borderStyle: 'dashed' }}>
      <Stack spacing={1}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography variant="body2" fontWeight={700}>
            {positionLabel}
          </Typography>
          <Chip size="small" color={statusColor} label={`${assignments.length}/${requiredCount}`} />
        </Stack>

        <Stack spacing={0.75}>
          {assignments.map((assignment) => (
            <DraggableEmployeeCard key={`${assignment.employee_id}-${assignment.day}-${assignment.shift}-${assignment.position_code}`} assignment={assignment} allAssignments={allAssignments} minRestHours={minRestHours} />
          ))}
          {missing > 0 ? (
            <Typography variant="caption" color="warning.main">
              חסרים {missing} עובדים לעמדה זו
            </Typography>
          ) : null}
          {requiredCount === 0 ? (
            <Typography variant="caption" color="text.secondary">
              העמדה אינה פעילה במשמרת זו
            </Typography>
          ) : null}
        </Stack>
      </Stack>
    </Paper>
  );
}

function DraggableEmployeeCard({ assignment, allAssignments, minRestHours }: { assignment: AssignmentResult; allAssignments: AssignmentResult[]; minRestHours: number }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `assignment:${assignment.employee_id}:${assignment.day}:${assignment.shift}:${assignment.position_code}`,
    data: {
      type: 'assignment',
      employeeId: assignment.employee_id,
      assignment,
    } satisfies DragData,
  });

  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined;
  const conflict = allAssignments.some(
    (item) =>
      item.employee_id === assignment.employee_id &&
      !(item.day === assignment.day && item.shift === assignment.shift && item.position_code === assignment.position_code) &&
      restHoursBetween(item, assignment) < minRestHours,
  );

  return (
    <Paper
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      sx={{
        p: 1,
        cursor: 'grab',
        opacity: isDragging ? 0.5 : 1,
        border: '1px solid',
        borderColor: conflict ? 'error.main' : 'divider',
        bgcolor: conflict ? 'error.dark' : 'primary.dark',
        color: 'common.white',
        ...style,
      }}
    >
      <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
        <Stack direction="row" spacing={1} alignItems="center">
          <PersonOutlineOutlinedIcon fontSize="small" sx={{ color: 'common.white' }} />
          <Typography variant="body2" sx={{ color: 'common.white', fontWeight: 700 }}>{assignment.employee_name}</Typography>
        </Stack>
        {conflict ? <ErrorOutlineOutlinedIcon sx={{ color: 'warning.light' }} fontSize="small" /> : null}
      </Stack>
    </Paper>
  );
}

interface AvailableEmployeesPanelProps {
  availableEmployees: EmployeeInput[];
  warnedEmployees: Array<{ employee: EmployeeInput; warning: string }>;
  selectedSlot: SlotSelection;
}

function AvailableEmployeesPanel({ availableEmployees, warnedEmployees, selectedSlot }: AvailableEmployeesPanelProps) {
  return (
    <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
      <Stack spacing={2}>
        <Stack spacing={0.5}>
          <Typography variant="h6" fontWeight={700}>
            עובדים שניתן לשבץ
          </Typography>
          <Typography variant="body2" color="text.secondary">
            למשמרת {shiftLabels[selectedSlot.shift]} ביום {dayLabels[selectedSlot.day]}
          </Typography>
        </Stack>
        <Divider />
        <List disablePadding>
          {availableEmployees.map((employee) => (
            <ListItem key={employee.id} disableGutters sx={{ py: 0.5 }}>
              <AvailableEmployeeRow employee={employee} warning={null} />
            </ListItem>
          ))}
          {availableEmployees.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              אין עובדים פנויים כרגע למשמרת זו.
            </Typography>
          ) : null}
        </List>

        {warnedEmployees.length > 0 ? (
          <>
            <Divider />
            <Stack spacing={1}>
              <Typography variant="subtitle2" fontWeight={700} color="warning.main">
                מועמדים עם חריגה
              </Typography>
              <List disablePadding>
                {warnedEmployees.map(({ employee, warning }) => (
                  <ListItem key={employee.id} disableGutters sx={{ py: 0.5 }}>
                    <AvailableEmployeeRow employee={employee} warning={warning} />
                  </ListItem>
                ))}
              </List>
            </Stack>
          </>
        ) : null}
      </Stack>
    </Paper>
  );
}

function AvailableEmployeeRow({ employee, warning }: { employee: EmployeeInput; warning: string | null }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `available:${employee.id}`,
    data: {
      type: 'available',
      employeeId: employee.id,
    } satisfies DragData,
  });

  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined;
  const isWarned = Boolean(warning);

  return (
    <Paper
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      sx={{
        p: 1,
        width: '100%',
        cursor: 'grab',
        opacity: isDragging ? 0.45 : 1,
        border: '1px solid',
        borderColor: isWarned ? 'warning.main' : 'primary.main',
        bgcolor: isWarned ? 'warning.light' : 'primary.main',
        color: isWarned ? 'warning.contrastText' : 'primary.contrastText',
        ...style,
      }}
    >
      <Stack spacing={0.5}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography fontWeight={700} sx={{ color: 'inherit' }}>{employee.name}</Typography>
          {employee.is_religious ? <Chip size="small" label="דתי" sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'inherit' }} /> : null}
        </Stack>
        <Typography variant="caption" sx={{ color: 'inherit', opacity: 0.92 }}>
          {warning ?? 'פנוי למשמרת הנבחרת'}
        </Typography>
      </Stack>
    </Paper>
  );
}

