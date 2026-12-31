from fastapi import APIRouter, HTTPException, Depends
from database import db
from schemas import UserProfile
from firebase_auth import verify_user_access


router = APIRouter(
    prefix="/users",
    tags=["Users"],
    dependencies=[Depends(verify_user_access)]
)


# Create user profile
@router.post("/{user_id}", status_code=201)
def create_user(user_id: str, profile: UserProfile):
    if db.users.find_one({"id": user_id}):
        raise HTTPException(
            status_code=409,
            detail="User already exists"
        )

    data = profile.model_dump()
    data["id"] = user_id
    data["favorites"] = []

    db.users.insert_one(data)
    data.pop("_id", None)

    return data


# Get user profile
@router.get("/{user_id}")
def get_user(user_id: str):
    user = db.users.find_one(
        {"id": user_id}, {"_id": 0}
    )

    if user is None:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    return user


# Update profile and preferences
@router.put("/{user_id}")
def update_user(user_id: str, profile: UserProfile):
    result = db.users.update_one(
        {"id": user_id},
        {"$set": profile.model_dump()}
    )

    if result.matched_count == 0:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    return {"message": "Profile updated successfully"}


# Add favorite recipe
@router.post("/{user_id}/favorites/{recipe_id}")
def add_favorite(user_id: str, recipe_id: str):
    if not db.recipes.find_one({"id": recipe_id}):
        raise HTTPException(
            status_code=404,
            detail="Recipe not found"
        )

    result = db.users.update_one(
        {"id": user_id},
        {"$addToSet": {"favorites": recipe_id}}
    )

    if result.matched_count == 0:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    return {"message": "Favorite added successfully"}


# Get favorite recipes
@router.get("/{user_id}/favorites")
def get_favorites(user_id: str):
    user = db.users.find_one({"id": user_id})

    if user is None:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    return list(db.recipes.find(
        {"id": {"$in": user["favorites"]}},
        {"_id": 0}
    ))


# Remove favorite recipe
@router.delete("/{user_id}/favorites/{recipe_id}")
def remove_favorite(user_id: str, recipe_id: str):
    result = db.users.update_one(
        {"id": user_id},
        {"$pull": {"favorites": recipe_id}}
    )

    if result.matched_count == 0:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    return {"message": "Favorite removed successfully"}