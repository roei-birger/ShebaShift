from pydantic import BaseModel, Field

from app.schemas.schedule import EmployeeInput


class DayPreference(BaseModel):
    day: int = Field(..., ge=0, le=6)
    header: str
    raw_value: str
    normalized_shift: str | None = None
    is_day_off: bool = False


class CsvImportRow(BaseModel):
    employee_id: str
    employee_name: str = Field(..., description="Employee full name")
    first_name: str = ""
    last_name: str = ""
    personal_number: str = ""
    phone: str = ""
    national_id: str = ""
    notes: str = ""
    is_religious: bool = False
    preferred_slots: list[tuple[int, str]] = Field(default_factory=list)
    blocked_slots: list[tuple[int, str]] = Field(default_factory=list)
    day_preferences: list[DayPreference] = Field(default_factory=list)
    raw_preferences: dict[str, str] = Field(default_factory=dict)


class CsvImportResponse(BaseModel):
    imported_count: int
    detected_columns: list[str]
    detected_day_columns: list[str]
    warnings: list[str] = Field(default_factory=list)
    preview: list[CsvImportRow]
    employees: list[CsvImportRow]


class BuildEmployeesResponse(BaseModel):
    employees: list[EmployeeInput]
    warnings: list[str] = Field(default_factory=list)
