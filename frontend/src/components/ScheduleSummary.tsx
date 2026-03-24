import type { ReactNode } from 'react';
import { useState } from 'react';

import AutorenewOutlinedIcon from '@mui/icons-material/AutorenewOutlined';
import EngineeringOutlinedIcon from '@mui/icons-material/EngineeringOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import {
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Grid,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

import type { SchedulePolicy } from '../types';

interface ScheduleSummaryProps {
  employeeCount: number;
  assignmentCount: number;
  warningCount: number;
  status: string;
  attemptCount: number;
  policy: SchedulePolicy;
  onAttemptCountChange: (attemptCount: number) => void;
  onPolicyChange: (policy: SchedulePolicy) => void;
  onRetry: () => void;
}

export function ScheduleSummary({ employeeCount, assignmentCount, warningCount, status, attemptCount, policy, onAttemptCountChange, onPolicyChange, onRetry }: ScheduleSummaryProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 4 }}>
          <SummaryCard icon={<EngineeringOutlinedIcon color="primary" />} title="עובדים שהוטענו" value={String(employeeCount)} subtitle="מקובץ Google Forms" />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <SummaryCard icon={<AutorenewOutlinedIcon color="success" />} title="שיבוצים שנוצרו" value={String(assignmentCount)} subtitle={`סטטוס מנוע: ${status}`} />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <SummaryCard
            icon={<WarningAmberOutlinedIcon color="warning" />}
            title="אזהרות פתוחות"
            value={String(warningCount)}
            subtitle={`הופעלו ${attemptCount} נסיונות חיפוש`}
            action={
              <Button variant="outlined" size="small" onClick={() => setOpen(true)}>
                נסה שוב
              </Button>
            }
          />
        </Grid>
      </Grid>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>הרצה חוזרת עם אילוצים גמישים</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <TextField
              label="כמות נסיונות"
              type="number"
              value={attemptCount}
              onChange={(event) => onAttemptCountChange(Math.max(1, Number(event.target.value) || 1))}
              inputProps={{ min: 1, max: 100 }}
            />
            <FormControlLabel
              control={<Checkbox checked={policy.hard_rules.enforce_rest_hours} onChange={(event) => onPolicyChange({ ...policy, hard_rules: { ...policy.hard_rules, enforce_rest_hours: event.target.checked } })} />}
              label="חוק חובה: מנוחה מינימלית בין משמרות"
            />
            <FormControlLabel
              control={<Checkbox checked={policy.hard_rules.enforce_blocked_slots} onChange={(event) => onPolicyChange({ ...policy, hard_rules: { ...policy.hard_rules, enforce_blocked_slots: event.target.checked } })} />}
              label="חוק חובה: אילוצים אישיים"
            />
            <FormControlLabel
              control={<Checkbox checked={policy.hard_rules.enforce_religious_restrictions} onChange={(event) => onPolicyChange({ ...policy, hard_rules: { ...policy.hard_rules, enforce_religious_restrictions: event.target.checked } })} />}
              label="חוק חובה: מגבלות דת"
            />
            <FormControlLabel
              control={<Checkbox checked={policy.hard_rules.enforce_min_shifts} onChange={(event) => onPolicyChange({ ...policy, hard_rules: { ...policy.hard_rules, enforce_min_shifts: event.target.checked } })} />}
              label="חוק חובה: מינימום 4 משמרות"
            />
            <FormControlLabel
              control={<Checkbox checked={policy.hard_rules.enforce_day_off_limits} onChange={(event) => onPolicyChange({ ...policy, hard_rules: { ...policy.hard_rules, enforce_day_off_limits: event.target.checked } })} />}
              label="חוק חובה: מינימום יום חופש ומקסימום 2"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>ביטול</Button>
          <Button
            variant="contained"
            onClick={() => {
              setOpen(false);
              onRetry();
            }}
          >
            הרץ שוב
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

interface SummaryCardProps {
  icon: ReactNode;
  title: string;
  value: string;
  subtitle: string;
  action?: ReactNode;
}

function SummaryCard({ icon, title, value, subtitle, action }: SummaryCardProps) {
  return (
    <Card>
      <CardContent>
        <Stack spacing={1}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            {icon}
            <Stack direction="row" spacing={1} alignItems="center">
              {action}
              <Chip label={title} size="small" />
            </Stack>
          </Stack>
          <Typography variant="h4" fontWeight={700}>
            {value}
          </Typography>
          <Typography color="text.secondary">{subtitle}</Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}
