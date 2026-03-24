import type { ReactNode } from 'react';

import AssignmentIndOutlinedIcon from '@mui/icons-material/AssignmentIndOutlined';
import CheckCircleOutlineOutlinedIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import {
  Alert,
  Card,
  CardContent,
  Chip,
  Grid,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';

import type { EmployeeInput, EmployeeMetric } from '../types';

interface DashboardPageProps {
  employees: EmployeeInput[];
  metrics: EmployeeMetric[];
}

export function DashboardPage({ employees, metrics }: DashboardPageProps) {
  if (employees.length === 0) {
    return <Alert severity="info">עדיין אין עובדים להצגה. יש לטעון קובץ ולהריץ שיבוץ.</Alert>;
  }

  return (
    <Stack spacing={3}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 4 }}>
          <MetricCard icon={<AssignmentIndOutlinedIcon color="primary" />} title="עובדים פעילים" value={String(employees.length)} caption="מתוך קובץ הבקשות השבועי" />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <MetricCard icon={<CheckCircleOutlineOutlinedIcon color="success" />} title="עומדים בכללי ליבה" value={String(metrics.filter((item) => item.overall_compliant).length)} caption="משמרות, חופש ותקינות כוללת" />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <MetricCard icon={<WarningAmberOutlinedIcon color="warning" />} title="דורשים טיפול ידני" value={String(metrics.filter((item) => !item.overall_compliant).length)} caption="חריגות משמרות או ימי חופש" />
        </Grid>
      </Grid>

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h6" fontWeight={700}>
              מטריקת עובדים
            </Typography>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>שם עובד</TableCell>
                  <TableCell>מספר משמרות</TableCell>
                  <TableCell>ימי חופש</TableCell>
                  <TableCell>מינימום משמרות</TableCell>
                  <TableCell>מינימום חופש</TableCell>
                  <TableCell>מקסימום חופש</TableCell>
                  <TableCell>סטטוס כולל</TableCell>
                  <TableCell>היענות להעדפות</TableCell>
                  <TableCell>שובץ בניגוד להעדפה</TableCell>
                  <TableCell>משמרות שבת</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {metrics.map((metric) => (
                  <TableRow key={metric.employee_id} hover>
                    <TableCell>{metric.employee_name}</TableCell>
                    <TableCell>{metric.total_shifts}</TableCell>
                    <TableCell>{metric.day_off_count}</TableCell>
                    <TableCell>
                      <Chip label={metric.minimum_shifts_met ? 'תקין' : 'חסר'} color={metric.minimum_shifts_met ? 'success' : 'warning'} size="small" />
                    </TableCell>
                    <TableCell>
                      <Chip label={metric.minimum_days_off_met ? 'תקין' : 'חסר'} color={metric.minimum_days_off_met ? 'success' : 'warning'} size="small" />
                    </TableCell>
                    <TableCell>
                      <Chip label={metric.maximum_days_off_met ? 'תקין' : 'חריגה'} color={metric.maximum_days_off_met ? 'success' : 'warning'} size="small" />
                    </TableCell>
                    <TableCell>
                      <Chip label={metric.overall_compliant ? 'תקין' : 'חריג'} color={metric.overall_compliant ? 'success' : 'error'} size="small" />
                    </TableCell>
                    <TableCell>{metric.assigned_preferred_slots}</TableCell>
                    <TableCell>{metric.assigned_against_preference_count}</TableCell>
                    <TableCell>{metric.weekend_shift_count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}

interface MetricCardProps {
  icon: ReactNode;
  title: string;
  value: string;
  caption: string;
}

function MetricCard({ icon, title, value, caption }: MetricCardProps) {
  return (
    <Card>
      <CardContent>
        <Stack spacing={1}>
          {icon}
          <Typography color="text.secondary">{title}</Typography>
          <Typography variant="h4" fontWeight={700}>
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
