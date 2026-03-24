import type { CsvImportResponse, WeeklySchedulingRequest, WeeklySchedulingResponse } from './types';

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
  (import.meta.env.DEV ? '/api' : 'http://localhost:8000/api');

export async function normalizeGoogleFormsCsv(file: File): Promise<CsvImportResponse> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_BASE_URL}/setup/import-csv`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'נכשלה קליטת קובץ ה-CSV.'));
  }

  return (await response.json()) as CsvImportResponse;
}

export async function solveWeeklySchedule(payload: WeeklySchedulingRequest): Promise<WeeklySchedulingResponse> {
  const response = await fetch(`${API_BASE_URL}/schedule/solve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'נכשלה הרצת מנוע השיבוץ.'));
  }

  return (await response.json()) as WeeklySchedulingResponse;
}

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const payload = (await response.json()) as { detail?: string };
    return payload.detail ?? fallback;
  } catch {
    return fallback;
  }
}
