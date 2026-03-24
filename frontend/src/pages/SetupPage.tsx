import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import PlayArrowOutlinedIcon from '@mui/icons-material/PlayArrowOutlined';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  FormControlLabel,
  List,
  ListItem,
  ListItemText,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useRef } from 'react';

import { PositionRequirementsEditor } from '../components/PositionRequirementsEditor';
import { dayLabels, shiftLabels } from '../lib/schedule';
import type { CsvImportResponse, DailyStaffingTemplate, SchedulePolicy } from '../types';

interface SetupPageProps {
  fileName: string | null;
  importedData: CsvImportResponse | null;
  positions: DailyStaffingTemplate[];
  policy: SchedulePolicy;
  attemptCount: number;
  importError: string | null;
  isImporting: boolean;
  isSolving: boolean;
  onFileSelected: (file: File) => void;
  onPositionsChange: (positions: DailyStaffingTemplate[]) => void;
  onPolicyChange: (policy: SchedulePolicy) => void;
  onAttemptCountChange: (attemptCount: number) => void;
  onSolve: () => void;
}

export function SetupPage({
  fileName,
  importedData,
  positions,
  policy,
  attemptCount,
  importError,
  isImporting,
  isSolving,
  onFileSelected,
  onPositionsChange,
  onPolicyChange,
  onAttemptCountChange,
  onSolve,
}: SetupPageProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <Stack spacing={3}>
      <Card>
        <CardContent>
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} alignItems={{ lg: 'center' }}>
            <Stack spacing={1} sx={{ flexGrow: 1 }}>
              <Typography variant="h6" fontWeight={700}>
                העלאת קובץ Google Forms השבועי
              </Typography>
              <Typography color="text.secondary">
                המערכת קוראת את ה-CSV הדינאמי, מזהה עמודות ימים, אילוצים והעדפות, ולא שומרת נתונים מחוץ לארטיפקטים של הייצוא.
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Chip label={fileName ? `קובץ נטען: ${fileName}` : 'טרם נטען קובץ'} color={fileName ? 'success' : 'default'} />
                <Chip label={importedData ? `${importedData.imported_count} עובדים` : '0 עובדים'} color="primary" />
                <Chip label="ללא DB" color="secondary" />
              </Stack>
            </Stack>

            <input
              ref={inputRef}
              hidden
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  onFileSelected(file);
                }
              }}
            />

            <Button
              variant="contained"
              startIcon={isImporting ? <CircularProgress size={18} color="inherit" /> : <CloudUploadOutlinedIcon />}
              onClick={() => inputRef.current?.click()}
              disabled={isImporting}
            >
              {isImporting ? 'טוען קובץ...' : 'בחירת CSV'}
            </Button>
            <Button
              variant="outlined"
              startIcon={isSolving ? <CircularProgress size={18} color="inherit" /> : <PlayArrowOutlinedIcon />}
              onClick={onSolve}
              disabled={!importedData || isSolving}
            >
              {isSolving ? 'מריץ שיבוץ...' : 'הרצת שיבוץ אוטומטי'}
            </Button>
          </Stack>
        </CardContent>
      </Card>

      {importError ? <Alert severity="error">{importError}</Alert> : null}
      {importedData?.warnings.map((warning) => (
        <Alert key={warning} severity="warning">
          {warning}
        </Alert>
      ))}

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h6" fontWeight={700}>
              תקני איוש לפי יום ומשמרת
            </Typography>
            <Divider />
            <PositionRequirementsEditor positions={positions} onChange={onPositionsChange} />
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h6" fontWeight={700}>
              מדיניות שיבוץ
            </Typography>
            <Divider />
            <Stack spacing={3} direction={{ xs: 'column', xl: 'row' }}>
              <Card variant="outlined" sx={{ flex: 1 }}>
                <CardContent>
                  <Stack spacing={2}>
                    <Typography variant="subtitle1" fontWeight={700}>
                      אילוצים
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      חוקים שהמנוע מנסה לשמור עליהם במהלך השיבוץ, וניתן להקשיח או לרכך אותם בהרצה חוזרת.
                    </Typography>
                    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} flexWrap="wrap" useFlexGap>
                      <TextField
                        label="מנוחה מינימלית בשעות"
                        type="number"
                        value={policy.min_rest_hours}
                        onChange={(event) => onPolicyChange({ ...policy, min_rest_hours: Number(event.target.value) })}
                        inputProps={{ min: 0 }}
                      />
                      <TextField
                        label="מינימום משמרות לעובד"
                        type="number"
                        value={policy.min_shifts_per_employee}
                        onChange={(event) => onPolicyChange({ ...policy, min_shifts_per_employee: Number(event.target.value) })}
                        inputProps={{ min: 0 }}
                      />
                      <TextField
                        label="מינימום ימי חופש"
                        type="number"
                        value={policy.min_days_off}
                        onChange={(event) => onPolicyChange({ ...policy, min_days_off: Number(event.target.value) })}
                        inputProps={{ min: 0 }}
                      />
                      <TextField
                        label="מקסימום ימי חופש"
                        type="number"
                        value={policy.max_days_off}
                        onChange={(event) => onPolicyChange({ ...policy, max_days_off: Number(event.target.value) })}
                        inputProps={{ min: 0 }}
                      />
                    </Stack>
                    <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} flexWrap="wrap" useFlexGap>
                      <FormControlLabel
                        control={<Switch checked={policy.hard_rules.enforce_rest_hours} onChange={(event) => onPolicyChange({ ...policy, hard_rules: { ...policy.hard_rules, enforce_rest_hours: event.target.checked } })} />}
                        label="חוק חובה: מנוחה מינימלית"
                      />
                      <FormControlLabel
                        control={<Switch checked={policy.hard_rules.enforce_blocked_slots} onChange={(event) => onPolicyChange({ ...policy, hard_rules: { ...policy.hard_rules, enforce_blocked_slots: event.target.checked } })} />}
                        label="חוק חובה: אילוצים אישיים"
                      />
                      <FormControlLabel
                        control={<Switch checked={policy.hard_rules.enforce_religious_restrictions} onChange={(event) => onPolicyChange({ ...policy, hard_rules: { ...policy.hard_rules, enforce_religious_restrictions: event.target.checked } })} />}
                        label="חוק חובה: מגבלות דת"
                      />
                      <FormControlLabel
                        control={<Switch checked={policy.hard_rules.enforce_min_shifts} onChange={(event) => onPolicyChange({ ...policy, hard_rules: { ...policy.hard_rules, enforce_min_shifts: event.target.checked } })} />}
                        label="חוק חובה: מינימום משמרות"
                      />
                      <FormControlLabel
                        control={<Switch checked={policy.hard_rules.enforce_day_off_limits} onChange={(event) => onPolicyChange({ ...policy, hard_rules: { ...policy.hard_rules, enforce_day_off_limits: event.target.checked } })} />}
                        label="חוק חובה: 1-2 ימי חופש"
                      />
                    </Stack>
                  </Stack>
                </CardContent>
              </Card>

              <Card variant="outlined" sx={{ flex: 1 }}>
                <CardContent>
                  <Stack spacing={2}>
                    <Typography variant="subtitle1" fontWeight={700}>
                      העדפות שיבוץ
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      אלו משקלים שמטים את המנוע לכיוון שיבוץ מועדף, בלי להפוך אותם לחוק קשיח.
                    </Typography>
                    <TextField
                      label="כמות נסיונות חיפוש"
                      type="number"
                      value={attemptCount}
                      onChange={(event) => onAttemptCountChange(Math.max(1, Number(event.target.value) || 1))}
                      inputProps={{ min: 1, max: 100 }}
                      sx={{ maxWidth: 240 }}
                    />
                    <List dense disablePadding>
                      <ListItem disableGutters>
                        <ListItemText
                          primary="העדפות עובדים מהטופס"
                          secondary="המנוע נותן עדיפות לימי/משמרות שסומנו על ידי העובדים ב-CSV."
                        />
                      </ListItem>
                      <ListItem disableGutters>
                        <ListItemText
                          primary="סופ״ש מתוגמל ביום חופש נוסף"
                          secondary="עובדים ששובצו בסופ״ש יקבלו עדיפות ל-2 ימי חופש כאשר זה אפשרי."
                        />
                      </ListItem>
                      <ListItem disableGutters>
                        <ListItemText
                          primary="העדפת עובדים דתיים"
                          secondary="עובדים דתיים מקבלים עדיפות לשישי בוקר ולשבת לילה."
                        />
                      </ListItem>
                    </List>
                  </Stack>
                </CardContent>
              </Card>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {importedData ? (
        <Card>
          <CardContent>
            <Stack spacing={2}>
              <Typography variant="h6" fontWeight={700}>
                תצוגה מקדימה של העובדים וההעדפות
              </Typography>
              <Box sx={{ overflowX: 'auto' }}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>שם עובד</TableCell>
                      <TableCell>מספר אישי</TableCell>
                      <TableCell>טלפון</TableCell>
                      <TableCell>אילוצים</TableCell>
                      <TableCell>העדפות ימים</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {importedData.preview.map((employee) => (
                      <TableRow key={employee.employee_id} hover>
                        <TableCell>{employee.employee_name}</TableCell>
                        <TableCell>{employee.personal_number || '-'}</TableCell>
                        <TableCell>{employee.phone || '-'}</TableCell>
                        <TableCell>{employee.notes || '-'}</TableCell>
                        <TableCell>
                          {employee.day_preferences.length > 0
                            ? employee.day_preferences
                                .map((preference) => `${dayLabels[preference.day]}: ${preference.is_day_off ? 'חופש' : preference.normalized_shift ? shiftLabels[preference.normalized_shift] : preference.raw_value}`)
                                .join(' | ')
                            : 'ללא סימונים'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            </Stack>
          </CardContent>
        </Card>
      ) : null}
    </Stack>
  );
}
