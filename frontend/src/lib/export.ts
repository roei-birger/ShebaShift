import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

import { dayLabels, getDaysOff, getPositionLabel, shiftLabels } from './schedule';
import type { AssignmentResult, DailyStaffingTemplate, EmployeeInput } from '../types';

export function exportScheduleCsv(params: {
  assignments: AssignmentResult[];
  employees: EmployeeInput[];
  positions: DailyStaffingTemplate[];
}) {
  const { assignments, employees } = params;
  const daysOff = getDaysOff(employees, assignments);

  const rows = [
    ['יום', 'משמרת', 'עמדה', 'עובד'],
    ...assignments.map((assignment) => [
      dayLabels[assignment.day],
      shiftLabels[assignment.shift],
      getPositionLabel(assignment.position_code),
      assignment.employee_name,
    ]),
    [],
    ['יום', 'עובדים בחופש'],
    ...daysOff.map((day) => [day.label, day.employees.map((employee) => employee.name).join(', ')]),
  ];

  downloadBlob(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8;' }), 'shebashift-schedule.csv');
}

export async function exportSchedulePdf(params: {
  assignments: AssignmentResult[];
  employees: EmployeeInput[];
  positions: DailyStaffingTemplate[];
}) {
  const { assignments, employees } = params;
  const daysOff = getDaysOff(employees, assignments);
  const reportElement = document.createElement('div');
  reportElement.dir = 'rtl';
  reportElement.lang = 'he';
  reportElement.style.position = 'fixed';
  reportElement.style.top = '0';
  reportElement.style.left = '-10000px';
  reportElement.style.width = '1200px';
  reportElement.style.background = '#ffffff';
  reportElement.style.color = '#111827';
  reportElement.style.padding = '24px';
  reportElement.style.fontFamily = 'Arial, sans-serif';
  reportElement.innerHTML = `
    <h1 style="margin:0 0 12px;">ShebaShift - סידור שבועי</h1>
    <p style="margin:0 0 20px;">מסמך יצוא שבועי של שיבוצי עובדים וימי חופש.</p>
    <h2>שיבוצים</h2>
    ${renderHtmlTable(
      ['יום', 'משמרת', 'עמדה', 'עובד'],
      assignments.map((assignment) => [
        dayLabels[assignment.day],
        shiftLabels[assignment.shift],
        getPositionLabel(assignment.position_code),
        assignment.employee_name,
      ]),
    )}
    <h2>ימי חופש</h2>
    ${renderHtmlTable(
      ['יום', 'עובדים בחופש'],
      daysOff.map((day) => [day.label, day.employees.map((employee) => employee.name).join(', ') || '-']),
    )}
  `;

  document.body.appendChild(reportElement);
  const canvas = await html2canvas(reportElement, { scale: 2, backgroundColor: '#ffffff' });
  document.body.removeChild(reportElement);

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const imageWidth = pageWidth - 40;
  const imageHeight = (canvas.height * imageWidth) / canvas.width;
  const imageData = canvas.toDataURL('image/png');

  let remainingHeight = imageHeight;
  let offsetY = 20;

  pdf.addImage(imageData, 'PNG', 20, offsetY, imageWidth, imageHeight);
  remainingHeight -= pageHeight;

  while (remainingHeight > 0) {
    offsetY = remainingHeight - imageHeight + 20;
    pdf.addPage();
    pdf.addImage(imageData, 'PNG', 20, offsetY, imageWidth, imageHeight);
    remainingHeight -= pageHeight;
  }

  pdf.save('shebashift-schedule.pdf');
}

function toCsv(rows: Array<Array<string | number | undefined>>) {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const normalized = String(value ?? '');
          return `"${normalized.replaceAll('"', '""')}"`;
        })
        .join(','),
    )
    .join('\n');
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

function renderHtmlTable(headers: string[], rows: string[][]) {
  const head = `<tr>${headers.map((header) => `<th style="border:1px solid #d1d5db;padding:8px;background:#e5eefb;text-align:right;">${header}</th>`).join('')}</tr>`;
  const body = rows
    .map(
      (row) =>
        `<tr>${row
          .map((value) => `<td style="border:1px solid #d1d5db;padding:8px;text-align:right;vertical-align:top;">${escapeHtml(value)}</td>`)
          .join('')}</tr>`,
    )
    .join('');

  return `<table style="border-collapse:collapse;width:100%;margin:0 0 20px;">${head}${body}</table>`;
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
