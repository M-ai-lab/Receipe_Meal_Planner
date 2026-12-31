from fastapi import APIRouter, HTTPException, Depends
from database import db
from schemas import MealPlan
from uuid import uuid4
from firebase_auth import verify_user_access

router = APIRouter(
    prefix="/meal-plans",
    tags=["Meal Planner"],
    dependencies=[Depends(verify_user_access)]
)


# Add meal to planner
@router.post("/{user_id}", status_code=201)
def add_meal(user_id: str, meal: MealPlan):
    if not db.users.find_one({"id": user_id}):
        raise HTTPException(404, "User not found")

    if not db.recipes.find_one({"id": meal.recipe_id}):
        raise HTTPException(404, "Recipe not found")

    data = meal.model_dump()
    data["id"] = str(uuid4())
    data["user_id"] = user_id

    db.meal_plans.insert_one(data)
    data.pop("_id", None)

    return data


# View daily or weekly meal plan
@router.get("/{user_id}")
def get_meal_plan(
    user_id: str,
    start_date: str = "",
    end_date: str = ""
):
    query = {"user_id": user_id}

    if start_date:
        query["date"] = {"$gte": start_date}

    if end_date:
        query.setdefault("date", {})["$lte"] = end_date

    return list(db.meal_plans.find(
        query, {"_id": 0}
    ).sort("date", 1))


# Update planned meal
@router.put("/{user_id}/{meal_id}")
def update_meal(user_id: str, meal_id: str, meal: MealPlan):
    if not db.recipes.find_one({"id": meal.recipe_id}):
        raise HTTPException(404, "Recipe not found")

    result = db.meal_plans.update_one(
        {"id": meal_id, "user_id": user_id},
        {"$set": meal.model_dump()}
    )

    if result.matched_count == 0:
        raise HTTPException(404, "Meal not found")

    return {"message": "Meal updated successfully"}


# Delete planned meal
@router.delete("/{user_id}/{meal_id}")
def delete_meal(user_id: str, meal_id: str):
    result = db.meal_plans.delete_one(
        {"id": meal_id, "user_id": user_id}
    )

    if result.deleted_count == 0:
        raise HTTPException(404, "Meal not found")

    return {"message": "Meal deleted successfully"}


# Generate shopping list
@router.get("/{user_id}/shopping-list")
def generate_shopping_list(
    user_id: str,
    start_date: str = "",
    end_date: str = ""
):
    meals = get_meal_plan(user_id, start_date, end_date)
    shopping = {}

    for meal in meals:
        recipe = db.recipes.find_one(
            {"id": meal["recipe_id"]}
        )

        if not recipe:
            continue

        factor = meal["servings"] / recipe["servings"]

        for ingredient in recipe["ingredients"]:
            name = ingredient["name"]
            unit = ingredient["unit"]
            group = ingredient["group"]
            qty = ingredient["qty"] * factor

            key = (name.lower(), unit.lower())

            if key in shopping:
                shopping[key]["qty"] += qty
            else:
                shopping[key] = {
                    "name": name,
                    "qty": qty,
                    "unit": unit,
                    "group": group
                }

    for item in shopping.values():
        item["qty"] = round(item["qty"], 2)

    return list(shopping.values())