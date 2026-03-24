from fastapi import APIRouter, File, HTTPException, UploadFile

from app.schemas.setup import BuildEmployeesResponse, CsvImportResponse
from app.services.csv_import import build_employees_from_google_forms, parse_csv_preview

router = APIRouter()


@router.post("/import-csv", response_model=CsvImportResponse)
async def import_csv(file: UploadFile = File(...)) -> CsvImportResponse:
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="יש להעלות קובץ CSV בלבד.")

    content = await file.read()
    try:
        return parse_csv_preview(content)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@router.post("/normalize-google-forms", response_model=BuildEmployeesResponse)
async def normalize_google_forms(file: UploadFile = File(...)) -> BuildEmployeesResponse:
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="יש להעלות קובץ CSV בלבד.")

    content = await file.read()
    try:
        return build_employees_from_google_forms(content)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
