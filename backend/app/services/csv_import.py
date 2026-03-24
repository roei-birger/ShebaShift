import csv
import io
import re
import unicodedata
from collections.abc import Iterable

from app.schemas.schedule import EmployeeInput
from app.schemas.setup import BuildEmployeesResponse, CsvImportResponse, CsvImportRow, DayPreference

DAY_NAME_TO_INDEX = {
    "ראשון": 0,
    "שני": 1,
    "שלישי": 2,
    "רביעי": 3,
    "חמישי": 4,
    "שישי": 5,
    "שבת": 6,
}
SHIFT_VALUE_MAP = {
    "בוקר": "morning",
    "צהריים": "evening",
    "צהרים": "evening",
    "ערב": "evening",
    "לילה": "night",
}
DAY_OFF_VALUES = {"חופש", "יום חופש", "off", "חופשה"}
RELIGIOUS_KEYWORDS = ("דתי", "דתיה", "שומר שבת", "שומרת שבת")
NOTE_BLOCK_KEYWORDS = ("לא יכול", "לא יכולה", "לא זמין", "לא זמינה", "חופש", "בדיקה", "לימודים", "רופא", "אירוע")
CSV_CANDIDATE_ENCODINGS = ("utf-8-sig", "utf-8", "cp1255", "iso-8859-8", "cp862", "utf-16")
XLSX_SIGNATURE = b"PK\x03\x04"
FALLBACK_POSITIONAL_HEADERS = [
    "חותמת זמן",
    "שם",
    "שם משפחה",
    "מספר אישי",
    "טלפון",
    "מס' ת.ז",
    "מזהה נוסף",
    "יום ראשון",
    "יום שני",
    "יום שלישי",
    "יום רביעי",
    "יום חמישי",
    "יום שישי",
    "שבת",
    "אילוצים מיוחדים השבוע",
]


def parse_csv_preview(file_bytes: bytes, preview_limit: int = 10) -> CsvImportResponse:
    decoded_text = _decode_csv_bytes(file_bytes)
    dialect = _detect_csv_dialect(decoded_text)
    raw_rows = _read_csv_rows(decoded_text, dialect)
    fieldnames, rows = _build_structured_rows(raw_rows)
    day_columns = [column for column in fieldnames if _extract_day_index(column) is not None]
    warnings = _collect_warnings(fieldnames)

    employees = [_row_to_schema(row, day_columns) for row in rows]

    preview = employees[:preview_limit]

    return CsvImportResponse(
        imported_count=len(rows),
        detected_columns=fieldnames,
        detected_day_columns=day_columns,
        warnings=warnings,
        preview=preview,
        employees=employees,
    )


def build_employees_from_google_forms(file_bytes: bytes) -> BuildEmployeesResponse:
    parsed = parse_csv_preview(file_bytes, preview_limit=5000)
    employees = [
        EmployeeInput(
            id=row.employee_id,
            name=row.employee_name,
            notes=row.notes,
            is_religious=row.is_religious,
            blocked_slots=[(day, shift) for day, shift in row.blocked_slots],
            preferred_slots=[(day, shift) for day, shift in row.preferred_slots],
            preferred_shift_types=sorted({shift for _day, shift in row.preferred_slots}),
        )
        for row in parsed.employees
    ]
    return BuildEmployeesResponse(employees=employees, warnings=parsed.warnings)


def _row_to_schema(row: dict[str, str], day_columns: list[str]) -> CsvImportRow:
    first_name = _find_value(row, ("שם",), allow_partial=False) or ""
    last_name = _find_value(row, ("שם משפחה",), allow_partial=False) or ""
    employee_name = " ".join(part for part in (first_name, last_name) if part).strip()
    if not employee_name:
        employee_name = _find_value(row, ("שם מלא", "full name", "name")) or "ללא שם"

    if employee_name and (not first_name or not last_name):
        inferred_first_name, inferred_last_name = _split_employee_name(employee_name)
        first_name = first_name or inferred_first_name
        last_name = last_name or inferred_last_name

    notes = _find_value(row, ("אילוצים מיוחדים", "אילוצים", "הערות")) or ""
    personal_number = _find_value(row, ("מספר אישי", "מס אישי")) or ""
    phone = _find_value(row, ("טלפון", "פלאפון", "נייד")) or ""
    national_id = _find_value(row, ("מספר תז", "תז", "מס תז")) or ""

    day_preferences: list[DayPreference] = []
    preferred_slots: list[tuple[int, str]] = []
    blocked_slots: list[tuple[int, str]] = []
    raw_preferences: dict[str, str] = {}

    for day_column in day_columns:
        raw_value = (row.get(day_column) or "").strip()
        raw_preferences[day_column] = raw_value
        if not raw_value:
            continue

        day_index = _extract_day_index(day_column)
        if day_index is None:
            continue

        normalized_shift = _normalize_shift_value(raw_value)
        is_day_off = _is_day_off_value(raw_value)

        day_preferences.append(
            DayPreference(
                day=day_index,
                header=day_column,
                raw_value=raw_value,
                normalized_shift=normalized_shift,
                is_day_off=is_day_off,
            )
        )

        if is_day_off:
            blocked_slots.extend(
                [
                    (day_index, "morning"),
                    (day_index, "evening"),
                    (day_index, "night"),
                ]
            )
        elif normalized_shift:
            preferred_slots.append((day_index, normalized_shift))

    note_blocked_slots = _extract_note_blocked_slots(notes)
    for slot in note_blocked_slots:
        if slot not in blocked_slots:
            blocked_slots.append(slot)

    is_religious = any(keyword in notes for keyword in RELIGIOUS_KEYWORDS)

    return CsvImportRow(
        employee_id=_build_employee_id(employee_name, personal_number, national_id, phone),
        employee_name=employee_name,
        first_name=first_name,
        last_name=last_name,
        personal_number=personal_number,
        phone=phone,
        national_id=national_id,
        notes=notes,
        is_religious=is_religious,
        preferred_slots=preferred_slots,
        blocked_slots=blocked_slots,
        day_preferences=day_preferences,
        raw_preferences=raw_preferences,
    )


def _first_match(row: dict[str, str], keys: Iterable[str]) -> str | None:
    for key in keys:
        if row.get(key):
            return row[key].strip()
    return None


def _find_value(row: dict[str, str], aliases: Iterable[str], allow_partial: bool = True) -> str | None:
    normalized_map = {_normalize_header(key): value for key, value in row.items() if key}
    for alias in aliases:
        value = normalized_map.get(_normalize_header(alias))
        if value and value.strip():
            return value.strip()

    if not allow_partial:
        return None

    for key, value in row.items():
        normalized_key = _normalize_header(key)
        if any(_normalize_header(alias) in normalized_key for alias in aliases):
            if value and value.strip():
                return value.strip()
    return None


def _normalize_header(value: str | None) -> str:
    text = unicodedata.normalize("NFKC", value or "").strip().lower()
    text = text.replace('"', "").replace("׳", "").replace("'", "")
    text = text.replace("ת.ז", "תז").replace("מס'", "מס").replace("מס׳", "מס")
    text = re.sub(r"\s+", " ", text)
    return text


def _extract_day_index(header: str) -> int | None:
    normalized = _normalize_header(header)
    for day_name, day_index in DAY_NAME_TO_INDEX.items():
        if day_name in normalized:
            return day_index
    return None


def _normalize_shift_value(raw_value: str) -> str | None:
    cleaned = raw_value.strip()
    for hebrew_value, normalized in SHIFT_VALUE_MAP.items():
        if hebrew_value in cleaned:
            return normalized
    return None


def _is_day_off_value(raw_value: str) -> bool:
    cleaned = raw_value.strip().lower()
    return any(token in cleaned for token in DAY_OFF_VALUES)


def _build_employee_id(employee_name: str, personal_number: str, national_id: str, phone: str) -> str:
    for candidate in (personal_number, national_id, phone):
        digits = "".join(character for character in candidate if character.isdigit())
        if digits:
            return digits

    slug = re.sub(r"[^\w\u0590-\u05ff]+", "-", employee_name.strip().lower()).strip("-")
    return slug or "employee-unknown"


def _split_employee_name(employee_name: str) -> tuple[str, str]:
    parts = [part for part in employee_name.split() if part]
    if not parts:
        return "", ""
    if len(parts) == 1:
        return parts[0], ""
    return parts[0], " ".join(parts[1:])


def _collect_warnings(fieldnames: list[str]) -> list[str]:
    warnings: list[str] = []
    day_columns = [column for column in fieldnames if _extract_day_index(column) is not None]
    if not day_columns:
        warnings.append("לא זוהו עמודות ימים בפורמט Google Forms המצופה.")
    if not any("אילוצים" in _normalize_header(column) for column in fieldnames):
        warnings.append("לא זוהתה עמודת אילוצים מיוחדים; עובדים דתיים או אילוצים טקסטואליים עשויים לא להתפרש.")
    return warnings


def _extract_note_blocked_slots(notes: str) -> list[tuple[int, str]]:
    normalized_notes = _normalize_header(notes)
    if not normalized_notes or not any(keyword in normalized_notes for keyword in NOTE_BLOCK_KEYWORDS):
        return []

    blocked_slots: list[tuple[int, str]] = []
    mentioned_days = [day_index for day_name, day_index in DAY_NAME_TO_INDEX.items() if day_name in normalized_notes]
    mentioned_shifts = [shift for hebrew, shift in SHIFT_VALUE_MAP.items() if hebrew in normalized_notes]

    if not mentioned_days:
        return []

    for day in mentioned_days:
        target_shifts = mentioned_shifts or ["morning", "evening", "night"]
        for shift in target_shifts:
            slot = (day, shift)
            if slot not in blocked_slots:
                blocked_slots.append(slot)

    return blocked_slots


def _decode_csv_bytes(file_bytes: bytes) -> str:
    if file_bytes.startswith(XLSX_SIGNATURE):
        raise ValueError("נראה שהועלה קובץ Excel מסוג XLSX ולא CSV. יש לייצא את הקובץ כ-CSV או Text (Tab delimited) ואז להעלות שוב.")

    if file_bytes.startswith((b"\xff\xfe", b"\xfe\xff")):
        return file_bytes.decode("utf-16")

    if _looks_like_utf16_without_bom(file_bytes):
        try:
            return file_bytes.decode("utf-16-le")
        except UnicodeDecodeError:
            pass

    decoded_candidates: list[tuple[int, str]] = []
    for encoding in CSV_CANDIDATE_ENCODINGS:
        try:
            decoded_text = file_bytes.decode(encoding)
        except UnicodeDecodeError:
            continue
        decoded_candidates.append((_score_decoded_text(decoded_text), decoded_text))

    if decoded_candidates:
        decoded_candidates.sort(key=lambda item: item[0], reverse=True)
        return decoded_candidates[0][1]

    return file_bytes.decode("utf-8", errors="replace")


def _looks_like_utf16_without_bom(file_bytes: bytes) -> bool:
    if len(file_bytes) < 8 or len(file_bytes) % 2 != 0:
        return False

    even_nuls = sum(1 for index in range(0, min(len(file_bytes), 400), 2) if file_bytes[index] == 0)
    odd_nuls = sum(1 for index in range(1, min(len(file_bytes), 400), 2) if file_bytes[index] == 0)
    nul_threshold = max(2, min(len(file_bytes) // 20, 20))
    return even_nuls >= nul_threshold or odd_nuls >= nul_threshold


def _score_decoded_text(decoded_text: str) -> int:
    sample = decoded_text[:4000]
    if not sample:
        return -10_000

    replacement_penalty = sample.count("�") * 200
    nul_penalty = sample.count("\x00") * 200
    control_penalty = sum(50 for character in sample if ord(character) < 32 and character not in "\n\r\t")
    delimiter_bonus = sum(sample.count(delimiter) for delimiter in (",", ";", "\t")) * 3
    newline_bonus = sample.count("\n") * 5 + sample.count("\r") * 2
    hebrew_bonus = sum(4 for character in sample if "\u0590" <= character <= "\u05ff")
    header_bonus = sum(
        40
        for marker in ("שם", "שם משפחה", "אילוצים", "יום ראשון", "בוקר", "חופש", "לילה", "צהריים")
        if marker in sample
    )
    mojibake_penalty = sum(sample.count(marker) for marker in ("Ð", "Ñ", "Ã", "Ï", "�")) * 25

    return delimiter_bonus + newline_bonus + hebrew_bonus + header_bonus - replacement_penalty - nul_penalty - control_penalty - mojibake_penalty


def _detect_csv_dialect(decoded_text: str) -> csv.Dialect:
    sample = decoded_text[:4096]
    try:
        return csv.Sniffer().sniff(sample, delimiters=",;\t|")
    except csv.Error:
        return csv.get_dialect("excel")


def _read_csv_rows(decoded_text: str, dialect: csv.Dialect) -> list[list[str]]:
    text_stream = io.StringIO(decoded_text, newline="")
    reader = csv.reader(text_stream, dialect=dialect)
    return [row for row in reader if any((cell or "").strip() for cell in row)]


def _build_structured_rows(raw_rows: list[list[str]]) -> tuple[list[str], list[dict[str, str]]]:
    if not raw_rows:
        return [], []

    first_row = [_clean_cell(cell) for cell in raw_rows[0]]
    if _looks_like_header(first_row):
        fieldnames = first_row
        data_rows = raw_rows[1:]
    else:
        max_columns = max(len(row) for row in raw_rows)
        fieldnames = _build_fallback_headers(max_columns)
        data_rows = raw_rows

    structured_rows = [_row_to_dict(row, fieldnames) for row in data_rows]
    return fieldnames, structured_rows


def _looks_like_header(row: list[str]) -> bool:
    normalized_cells = [_normalize_header(cell) for cell in row if _normalize_header(cell)]
    if not normalized_cells:
        return False

    header_markers = (
        "שם",
        "שם משפחה",
        "שם מלא",
        "מספר אישי",
        "טלפון",
        "תז",
        "אילוצים",
        "הערות",
        "חותמת זמן",
        "יום ראשון",
        "יום שני",
        "יום שלישי",
        "יום רביעי",
        "יום חמישי",
        "יום שישי",
        "שבת",
    )
    return any(any(marker in cell for marker in header_markers) for cell in normalized_cells)


def _build_fallback_headers(column_count: int) -> list[str]:
    headers = FALLBACK_POSITIONAL_HEADERS[:column_count]
    if column_count > len(FALLBACK_POSITIONAL_HEADERS):
        headers.extend([f"עמודה {index}" for index in range(len(FALLBACK_POSITIONAL_HEADERS) + 1, column_count + 1)])
    return headers


def _row_to_dict(row: list[str], fieldnames: list[str]) -> dict[str, str]:
    cleaned_row = [_clean_cell(cell) for cell in row]
    if len(cleaned_row) < len(fieldnames):
        cleaned_row.extend([""] * (len(fieldnames) - len(cleaned_row)))
    elif len(cleaned_row) > len(fieldnames):
        cleaned_row = cleaned_row[: len(fieldnames)]

    return {fieldname: value for fieldname, value in zip(fieldnames, cleaned_row, strict=False)}


def _clean_cell(value: str | None) -> str:
    return (value or "").strip()
