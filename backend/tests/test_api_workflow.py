from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_google_forms_import_and_solve_workflow() -> None:
    csv_content = """חותמת זמן,שם,שם משפחה,מספר אישי,טלפון,מס' ת.ז,יום ראשון - 8.3.2026,יום שני - 9.3.2026,אילוצים מיוחדים השבוע\n2026/03/22 11:53:58,יהלי,לבנה,9123075,0558858606,214435539,בוקר,חופש,דתי\n2026/03/22 11:54:17,אסף,גולדברג,8121021,0508111590,314333138,צהריים,בוקר,\n2026/03/22 11:54:21,מיכל,סוקולוב,8443935,0584113033,318963840,לילה,בוקר,\n2026/03/22 11:54:26,אסף,ארדמן,8316957,0525628235,318651254,בוקר,לילה,\n"""

    import_response = client.post(
        "/api/setup/import-csv",
        files={"file": ("employees.csv", csv_content.encode("utf-8-sig"), "text/csv")},
    )
    assert import_response.status_code == 200

    employees = [
        {
            "id": employee["employee_id"],
            "name": employee["employee_name"],
            "notes": employee["notes"],
            "is_religious": employee["is_religious"],
            "blocked_slots": employee["blocked_slots"],
            "preferred_slots": employee["preferred_slots"],
            "preferred_shift_types": sorted({slot[1] for slot in employee["preferred_slots"]}),
        }
        for employee in import_response.json()["employees"]
    ]

    solve_response = client.post(
        "/api/schedule/solve",
        json={
            "employees": employees,
            "requirements": [
                {"day": day, "shift": shift, "position_code": "parking", "required_count": 1}
                for day in range(7)
                for shift in ["morning", "evening", "night"]
            ],
            "policy": {
                "min_rest_hours": 16,
                "min_shifts_per_employee": 4,
                "min_days_off": 1,
                "max_days_off": 2,
                "min_on_call_per_shift": 0,
            },
        },
    )
    assert solve_response.status_code == 200
    payload = solve_response.json()
    assert payload["status"] in {"optimal", "feasible", "partial"}
    assert len(payload["metrics"]) == 4
