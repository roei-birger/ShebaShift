import { Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField } from '@mui/material';

import type { DailyStaffingTemplate, ShiftType } from '../types';

interface PositionRequirementsEditorProps {
  positions: DailyStaffingTemplate[];
  onChange: (positions: DailyStaffingTemplate[]) => void;
}

export function PositionRequirementsEditor({ positions, onChange }: PositionRequirementsEditorProps) {
  const handleShiftCountChange = (index: number, shift: ShiftType, value: string) => {
    const parsedValue = Number(value);
    onChange(
      positions.map((position, positionIndex) =>
        positionIndex === index
          ? {
              ...position,
              requiredByShift: {
                ...position.requiredByShift,
                [shift]: Number.isNaN(parsedValue) ? 0 : Math.max(0, parsedValue),
              },
            }
          : position,
      ),
    );
  };

  return (
    <Stack spacing={2}>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell>יום</TableCell>
            <TableCell>בוקר</TableCell>
            <TableCell>ערב</TableCell>
            <TableCell>לילה</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {positions.map((position, index) => (
            <TableRow key={`${position.day}-${index}`} hover>
              <TableCell>
                <TextField size="small" value={position.label} InputProps={{ readOnly: true }} fullWidth />
              </TableCell>
              <TableCell>
                <TextField size="small" type="number" value={position.requiredByShift.morning} onChange={(event) => handleShiftCountChange(index, 'morning', event.target.value)} inputProps={{ min: 0 }} sx={{ width: 90 }} />
              </TableCell>
              <TableCell>
                <TextField size="small" type="number" value={position.requiredByShift.evening} onChange={(event) => handleShiftCountChange(index, 'evening', event.target.value)} inputProps={{ min: 0 }} sx={{ width: 90 }} />
              </TableCell>
              <TableCell>
                <TextField size="small" type="number" value={position.requiredByShift.night} onChange={(event) => handleShiftCountChange(index, 'night', event.target.value)} inputProps={{ min: 0 }} sx={{ width: 90 }} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Stack>
  );
}
