import re
from schemas import Review
from fastapi import APIRouter, HTTPException
from database import db
from schemas import Recipe
from uuid import uuid4

router = APIRouter(prefix="/recipes", tags=["Recipes"])


# Create recipe
@router.post("/", status_code=201)
def create_recipe(recipe: Recipe):
    data = recipe.model_dump()
    data["id"] = str(uuid4())
    data["rating"] = 0
    data["reviews"] = []

    db.recipes.insert_one(data)
    data.pop("_id", None)

    return data


# Get all recipes with search and filters
@router.get("/")
def get_recipes(
    search: str = "",
    category: str = "",
    cuisine: str = "",
    ingredient: str = "",
    difficulty: str = "",
    max_time: int | None = None,
    max_calories: float | None = None,
    diet: str = ""
):
    query = {}

    if search:
        pattern = {
            "$regex": re.escape(search),
            "$options": "i"
        }

        query["$or"] = [
            {"name": pattern},
            {"cuisine": pattern},
            {"category": pattern},
            {"ingredients.name": pattern},
            {"diets": pattern}
        ]

    if category and category.lower() != "all":
        query["category"] = {
            "$regex": "^" + re.escape(category) + "$",
            "$options": "i"
        }

    if cuisine:
        query["cuisine"] = {
            "$regex": "^" + re.escape(cuisine) + "$",
            "$options": "i"
        }

    if ingredient:
        query["ingredients.name"] = {
            "$regex": re.escape(ingredient),
            "$options": "i"
        }

    if difficulty:
        query["difficulty"] = {
            "$regex": "^" + re.escape(difficulty) + "$",
            "$options": "i"
        }

    if max_time is not None:
        query["time"] = {"$lte": max_time}

    if max_calories is not None:
        query["calories"] = {"$lte": max_calories}

    if diet:
        query["diets"] = {
            "$regex": "^" + re.escape(diet) + "$",
            "$options": "i"
        }

    return list(db.recipes.find(query, {"_id": 0}))


# Get individual recipe
@router.get("/{recipe_id}")
def get_recipe(recipe_id: str):
    recipe = db.recipes.find_one(
        {"id": recipe_id}, {"_id": 0}
    )

    if recipe is None:
        raise HTTPException(
            status_code=404,
            detail="Recipe not found"
        )

    return recipe


# Update recipe
@router.put("/{recipe_id}")
def update_recipe(recipe_id: str, recipe: Recipe):
    result = db.recipes.update_one(
        {"id": recipe_id},
        {"$set": recipe.model_dump()}
    )

    if result.matched_count == 0:
        raise HTTPException(
            status_code=404,
            detail="Recipe not found"
        )

    return {"message": "Recipe updated successfully"}


# Delete recipe
@router.delete("/{recipe_id}")
def delete_recipe(recipe_id: str):
    result = db.recipes.delete_one({"id": recipe_id})

    if result.deleted_count == 0:
        raise HTTPException(
            status_code=404,
            detail="Recipe not found"
        )

    return {"message": "Recipe deleted successfully"}
@router.get("/{recipe_id}/portions")
def calculate_portions(recipe_id: str, servings: int):
    recipe = db.recipes.find_one(
        {"id": recipe_id}, {"_id": 0}
    )

    if recipe is None:
        raise HTTPException(
            status_code=404,
            detail="Recipe not found"
        )

    if servings <= 0:
        raise HTTPException(
            status_code=400,
            detail="Servings must be greater than zero"
        )

    factor = servings / recipe["servings"]

    for ingredient in recipe["ingredients"]:
        ingredient["qty"] = round(
            ingredient["qty"] * factor, 2
        )

    recipe["servings"] = servings

    return recipe

# Add or update review
@router.post("/{recipe_id}/reviews")
def add_review(recipe_id: str, review: Review):
    recipe = db.recipes.find_one({"id": recipe_id})

    if recipe is None:
        raise HTTPException(404, "Recipe not found")

    user = db.users.find_one({"id": review.user_id})

    if user is None:
        raise HTTPException(404, "User not found")

    reviews = recipe.get("reviews", [])

    reviews = [
        r for r in reviews
        if r.get("user_id") != review.user_id
    ]

    data = review.model_dump()
    data["name"] = user["name"]

    reviews.append(data)

    average = sum(r["rating"] for r in reviews) / len(reviews)

    db.recipes.update_one(
        {"id": recipe_id},
        {"$set": {
            "reviews": reviews,
            "rating": round(average, 1),
            "reviewCount": len(reviews)
        }}
    )

    return {
        "message": "Review saved successfully",
        "rating": round(average, 1)
    }


# Get recipe reviews
@router.get("/{recipe_id}/reviews")
def get_reviews(recipe_id: str):
    recipe = db.recipes.find_one({"id": recipe_id})

    if recipe is None:
        raise HTTPException(404, "Recipe not found")

    return {
        "rating": recipe.get("rating", 0),
        "reviews": recipe.get("reviews", [])
    }