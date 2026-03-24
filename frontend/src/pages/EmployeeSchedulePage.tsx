import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';

import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
import { Alert, Card, CardContent, Chip, FormControl, Grid, InputLabel, MenuItem, Select, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';

import { dayLabels, getPositionLabel, shiftLabels, shiftOrder } from '../lib/schedule';
import type { AssignmentResult, EmployeeInput } from '../types';

interface EmployeeSchedulePageProps {
  employees: EmployeeInput[];
  assignments: AssignmentResult[];
}

export function EmployeeSchedulePage({ employees, assignments }: EmployeeSchedulePageProps) {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');

  useEffect(() => {
    if (employees.length === 0) {
      setSelectedEmployeeId('');
      return;
    }

    setSelectedEmployeeId((current) => (employees.some((employee) => employee.id === current) ? current : employees[0].id));
  }, [employees]);

  const selectedEmployee = useMemo(
    () => employees.find((employee) => employee.id === selectedEmployeeId) ?? null,
    [employees, selectedEmployeeId],
  );

  const weeklyRows = useMemo(
    () =>
      dayLabels.map((label, day) => {
        const employeeAssignments = assignments
          .filter((assignment) => assignment.employee_id === selectedEmployeeId && assignment.day === day)
          .sort((left, right) => shiftOrder.indexOf(left.shift) - shiftOrder.indexOf(right.shift));

        return {
          day,
          label,
          assignments: employeeAssignments,
          isOff: employeeAssignments.length === 0,
        };
      }),
    [assignments, selectedEmployeeId],
  );

  const totalShifts = weeklyRows.reduce((sum, row) => sum + row.assignments.length, 0);
  const daysOff = weeklyRows.filter((row) => row.isOff).length;

  if (employees.length === 0) {
    return <Alert severity="info">עדיין אין עובדים להצגה. יש לטעון קובץ ולהריץ שיבוץ.</Alert>;
  }

  return (
    <Stack spacing={3}>
      <Card>
        <CardContent>
          <Stack spacing={3}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ xs: 'stretch', md: 'center' }}>
              <Stack spacing={0.5}>
                <Typography variant="h6" fontWeight={700}>
                  סידור שבועי לעובד
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  בחר עובד כדי לראות את חלוקת המשמרות שלו לאורך השבוע.
                </Typography>
              </Stack>
              <FormControl sx={{ minWidth: 260 }}>
                <InputLabel id="employee-schedule-select-label">בחירת עובד</InputLabel>
                <Select
                  labelId="employee-schedule-select-label"
                  value={selectedEmployeeId}
                  label="בחירת עובד"
                  onChange={(event) => setSelectedEmployeeId(event.target.value)}
                >
                  {employees.map((employee) => (
                    <MenuItem key={employee.id} value={employee.id}>
                      {employee.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Stack>

            {selectedEmployee ? (
              <>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, md: 4 }}>
                    <SummaryCard
                      icon={<PersonOutlineOutlinedIcon color="primary" />}
                      title="עובד נבחר"
                      value={selectedEmployee.name}
                      caption={selectedEmployee.notes || 'ללא הערה'}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, md: 4 }}>
                    <SummaryCard
                      icon={<CalendarMonthOutlinedIcon color="success" />}
                      title="סה״כ משמרות"
                      value={String(totalShifts)}
                      caption="מספר השיבוצים בשבוע הנוכחי"
                    />
                  </Grid>
                  <Grid size={{ xs: 12, md: 4 }}>
                    <SummaryCard
                      icon={<CalendarMonthOutlinedIcon color="warning" />}
                      title="ימי חופש"
                      value={String(daysOff)}
                      caption="ימים ללא שיבוץ"
                    />
                  </Grid>
                </Grid>

                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>יום</TableCell>
                      <TableCell>סטטוס</TableCell>
                      <TableCell>משמרת</TableCell>
                      <TableCell>איוש</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {weeklyRows.map((row) => (
                      <TableRow key={row.day} hover>
                        <TableCell>{row.label}</TableCell>
                        <TableCell>
                          <Chip label={row.isOff ? 'חופש' : 'משובץ'} color={row.isOff ? 'default' : 'primary'} size="small" />
                        </TableCell>
                        <TableCell>
                          {row.assignments.length > 0 ? (
                            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                              {row.assignments.map((assignment) => (
                                <Chip key={`${assignment.day}-${assignment.shift}-${assignment.position_code}`} label={shiftLabels[assignment.shift]} size="small" variant="outlined" />
                              ))}
                            </Stack>
                          ) : (
                            <Typography variant="body2" color="text.secondary">
                              ללא משמרת
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          {row.assignments.length > 0 ? (
                            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                              {row.assignments.map((assignment) => (
                                <Chip key={`${assignment.day}-${assignment.shift}-${assignment.position_code}-position`} label={getPositionLabel(assignment.position_code)} size="small" />
                              ))}
                            </Stack>
                          ) : (
                            <Typography variant="body2" color="text.secondary">
                              —
                            </Typography>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </>
            ) : null}
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}

interface SummaryCardProps {
  icon: ReactNode;
  title: string;
  value: string;
  caption: string;
}

function SummaryCard({ icon, title, value, caption }: SummaryCardProps) {
  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardContent>
        <Stack spacing={1}>
          {icon}
          <Typography color="text.secondary">{title}</Typography>
          <Typography variant="h5" fontWeight={700}>
            {value}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {caption}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}