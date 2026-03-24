import BeachAccessOutlinedIcon from '@mui/icons-material/BeachAccessOutlined';
import { Alert, Card, CardContent, Chip, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';

import type { EmployeeInput } from '../types';

interface DaysOffPageProps {
  daysOff: Array<{ day: number; label: string; employees: EmployeeInput[] }>;
}

export function DaysOffPage({ daysOff }: DaysOffPageProps) {
  const totalDaysOff = daysOff.reduce((sum, day) => sum + day.employees.length, 0);

  if (daysOff.every((day) => day.employees.length === 0)) {
    return <Alert severity="info">עדיין אין נתוני חופשים. הרץ שיבוץ כדי לראות ימי חופש מחושבים.</Alert>;
  }

  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="h6" fontWeight={700}>
              תצוגת חופשים
            </Typography>
            <Chip icon={<BeachAccessOutlinedIcon />} label={`${totalDaysOff} מופעי חופש`} color="warning" />
          </Stack>
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2}>
            {daysOff.map((day) => (
              <Card key={day.day} variant="outlined" sx={{ flex: 1 }}>
                <CardContent>
                  <Stack spacing={1.5}>
                    <Typography fontWeight={700}>{day.label}</Typography>
                    <List dense disablePadding>
                      {day.employees.length > 0 ? (
                        day.employees.map((employee) => (
                          <ListItem key={employee.id} disablePadding sx={{ py: 0.5 }}>
                            <ListItemText primary={employee.name} secondary={employee.notes || 'ללא הערה'} />
                          </ListItem>
                        ))
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          אין עובדים בחופש מלא ביום זה.
                        </Typography>
                      )}
                    </List>
                  </Stack>
                </CardContent>
              </Card>
            ))}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
