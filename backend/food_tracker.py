from fastapi import APIRouter, HTTPException, Depends
from database import db
from schemas import FoodLog, Reminder
from uuid import uuid4
from firebase_auth import verify_user_access

router = APIRouter(
    tags=["Food Tracker and Reminders"],
    dependencies=[Depends(verify_user_access)]
)


# Record consumed food
@router.post("/food-logs/{user_id}", status_code=201)
def add_food_log(user_id: str, food: FoodLog):
    if not db.users.find_one({"id": user_id}):
        raise HTTPException(404, "User not found")

    recipe = db.recipes.find_one({"id": food.recipe_id})

    if not recipe:
        raise HTTPException(404, "Recipe not found")

    data = food.model_dump()
    data["id"] = str(uuid4())
    data["user_id"] = user_id
    data["recipe_name"] = recipe["name"]

    for field in ["calories", "protein", "carbs", "fat", "fiber"]:
        value = recipe.get(field)
        data[field] = (
            round(value * food.servings, 2)
            if value is not None else None
        )

    db.food_logs.insert_one(data)
    data.pop("_id", None)

    return data


# View daily food intake and nutrition
@router.get("/food-logs/{user_id}")
def get_food_logs(user_id: str, date: str):
    logs = list(db.food_logs.find(
        {"user_id": user_id, "date": date},
        {"_id": 0}
    ))

    totals = {}

    for field in ["calories", "protein", "carbs", "fat", "fiber"]:
        values = [log.get(field) for log in logs]

        totals[field] = (
            round(sum(values), 2)
            if all(v is not None for v in values)
            else None
        )

    return {
        "date": date,
        "food_logs": logs,
        "total_nutrition": totals
    }


# Delete food record
@router.delete("/food-logs/{user_id}/{log_id}")
def delete_food_log(user_id: str, log_id: str):
    result = db.food_logs.delete_one(
        {"id": log_id, "user_id": user_id}
    )

    if result.deleted_count == 0:
        raise HTTPException(404, "Food record not found")

    return {"message": "Food record deleted successfully"}


# Create reminder
@router.post("/reminders/{user_id}", status_code=201)
def create_reminder(user_id: str, reminder: Reminder):
    if not db.users.find_one({"id": user_id}):
        raise HTTPException(404, "User not found")

    data = reminder.model_dump()
    data["id"] = str(uuid4())
    data["user_id"] = user_id

    db.reminders.insert_one(data)
    data.pop("_id", None)

    return data


# View reminders
@router.get("/reminders/{user_id}")
def get_reminders(user_id: str):
    return list(db.reminders.find(
        {"user_id": user_id},
        {"_id": 0}
    ))


# Update reminder
@router.put("/reminders/{user_id}/{reminder_id}")
def update_reminder(
    user_id: str,
    reminder_id: str,
    reminder: Reminder
):
    result = db.reminders.update_one(
        {"id": reminder_id, "user_id": user_id},
        {"$set": reminder.model_dump()}
    )

    if result.matched_count == 0:
        raise HTTPException(404, "Reminder not found")

    return {"message": "Reminder updated successfully"}


# Delete reminder
@router.delete("/reminders/{user_id}/{reminder_id}")
def delete_reminder(user_id: str, reminder_id: str):
    result = db.reminders.delete_one(
        {"id": reminder_id, "user_id": user_id}
    )

    if result.deleted_count == 0:
        raise HTTPException(404, "Reminder not found")

    return {"message": "Reminder deleted successfully"}