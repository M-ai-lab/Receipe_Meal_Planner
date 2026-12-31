from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from recipes import router as recipe_router
from users import router as user_router
from meal_plans import router as meal_router
from food_tracker import router as food_router
from admin import router as admin_router
from recommendations import router as ai_router
from firebase_auth import verify_user
from database import db

app = FastAPI()

# Allow frontend to communicate with backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500",
        "https://mealmate-frontend-4uiz.onrender.com"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

app.include_router(recipe_router)
app.include_router(user_router)
app.include_router(meal_router)
app.include_router(food_router)
app.include_router(admin_router)
app.include_router(ai_router)


@app.get("/")
def home():
    return {"message": "MealMate backend is running"}

from fastapi import Depends

@app.get("/auth/me")
def get_current_user(user: dict = Depends(verify_user)):
    return {
        "uid": user["uid"],
        "email": user.get("email"),
        "name": user.get("name")
    }
@app.post("/auth/sync")
def sync_user(user: dict = Depends(verify_user)):

    user_id = user["uid"]

    db.users.update_one(
        {"id": user_id},
        {
            "$set": {
                "email": user.get("email", "")
            },
            "$setOnInsert": {
                "id": user_id,
                "name": user.get("name", ""),
                "diets": [],
                "allergies": [],
                "preferences": [],
                "favorites": []
            }
        },
        upsert=True
    )

    return db.users.find_one(
        {"id": user_id},
        {"_id": 0}
    )