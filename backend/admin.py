from fastapi import APIRouter, HTTPException, Depends
from database import db
from schemas import Category, Report
from uuid import uuid4
from firebase_auth import verify_admin

router = APIRouter(
    prefix="/admin",
    tags=["Admin"],
    dependencies=[Depends(verify_admin)]
)


# Dashboard statistics
@router.get("/dashboard")
def dashboard():
    return {
        "total_users": db.users.count_documents({}),
        "total_recipes": db.recipes.count_documents({}),
        "total_categories": db.categories.count_documents({}),
        "total_reports": db.reports.count_documents({}),
        "pending_reports": db.reports.count_documents(
            {"status": "Pending"}
        )
    }


# View all users
@router.get("/users")
def get_users():
    return list(db.users.find({}, {"_id": 0}))


# Delete user profile and related data
@router.delete("/users/{user_id}")
def delete_user(user_id: str):
    result = db.users.delete_one({"id": user_id})

    if result.deleted_count == 0:
        raise HTTPException(404, "User not found")

    db.meal_plans.delete_many({"user_id": user_id})
    db.food_logs.delete_many({"user_id": user_id})
    db.reminders.delete_many({"user_id": user_id})

    return {"message": "User profile deleted successfully"}


# View categories
@router.get("/categories")
def get_categories():
    return list(db.categories.find({}, {"_id": 0}))


# Add category
@router.post("/categories", status_code=201)
def add_category(category: Category):
    name = category.name.strip()

    if not name:
        raise HTTPException(400, "Category name is required")

    if db.categories.find_one({"name": name}):
        raise HTTPException(409, "Category already exists")

    data = {"id": str(uuid4()), "name": name}

    db.categories.insert_one(data)
    data.pop("_id", None)

    return data


# Update category
@router.put("/categories/{category_id}")
def update_category(category_id: str, category: Category):
    old = db.categories.find_one({"id": category_id})

    if not old:
        raise HTTPException(404, "Category not found")

    name = category.name.strip()

    if not name:
        raise HTTPException(400, "Category name is required")

    if db.categories.find_one({
        "name": name,
        "id": {"$ne": category_id}
    }):
        raise HTTPException(409, "Category already exists")

    db.categories.update_one(
        {"id": category_id},
        {"$set": {"name": name}}
    )

    db.recipes.update_many(
        {"category": old["name"]},
        {"$set": {"category": name}}
    )

    return {"message": "Category updated successfully"}


# Delete category
@router.delete("/categories/{category_id}")
def delete_category(category_id: str):
    category = db.categories.find_one({"id": category_id})

    if not category:
        raise HTTPException(404, "Category not found")

    if db.recipes.find_one({"category": category["name"]}):
        raise HTTPException(400, "Category contains recipes")

    db.categories.delete_one({"id": category_id})

    return {"message": "Category deleted successfully"}


# Submit recipe report
@router.post("/reports", status_code=201)
def create_report(report: Report):
    if not db.users.find_one({"id": report.user_id}):
        raise HTTPException(404, "User not found")

    if not db.recipes.find_one({"id": report.recipe_id}):
        raise HTTPException(404, "Recipe not found")

    data = report.model_dump()
    data["id"] = str(uuid4())
    data["status"] = "Pending"

    db.reports.insert_one(data)
    data.pop("_id", None)

    return data


# View all reports
@router.get("/reports")
def get_reports():
    return list(db.reports.find({}, {"_id": 0}))


# Resolve report
@router.put("/reports/{report_id}/resolve")
def resolve_report(report_id: str):
    result = db.reports.update_one(
        {"id": report_id},
        {"$set": {"status": "Resolved"}}
    )

    if result.matched_count == 0:
        raise HTTPException(404, "Report not found")

    return {"message": "Report resolved successfully"}