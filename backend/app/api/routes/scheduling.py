from fastapi import APIRouter

from app.schemas.schedule import WeeklySchedulingRequest, WeeklySchedulingResponse
from app.services.optimizer import solve_weekly_schedule

router = APIRouter()


@router.post("/solve", response_model=WeeklySchedulingResponse)
def solve_schedule(payload: WeeklySchedulingRequest) -> WeeklySchedulingResponse:
    return solve_weekly_schedule(payload)


@router.get("/demo", response_model=WeeklySchedulingResponse)
def solve_demo() -> WeeklySchedulingResponse:
    demo_payload = WeeklySchedulingRequest.model_validate(
        {
            "employees": [
                {
                    "id": "emp-1",
                    "name": "נועה לוי",
                    "preferred_shift_types": ["morning"],
                },
                {
                    "id": "emp-2",
                    "name": "אורן כהן",
                    "is_religious": True,
                },
                {
                    "id": "emp-3",
                    "name": "איתי רז",
                    "preferred_slots": [[0, "evening"], [1, "evening"]],
                },
                {
                    "id": "emp-4",
                    "name": "שירה אלון",
                    "preferred_shift_types": ["night"],
                },
                {
                    "id": "emp-5",
                    "name": "תמר ברק",
                },
            ],
            "requirements": [
                {"day": day, "shift": shift, "position_code": "parking", "required_count": 1}
                for day in range(7)
                for shift in ["morning", "evening", "night"]
            ],
        }
    )
    return solve_weekly_schedule(demo_payload)
