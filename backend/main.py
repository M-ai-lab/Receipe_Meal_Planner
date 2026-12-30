from fastapi import FastAPI
from recipes import router as recipe_router
from users import router as user_router
from meal_plans import router as meal_router
from food_tracker import router as food_router
from admin import router as admin_router
from recommendations import router as ai_router

app = FastAPI()

app.include_router(recipe_router)
app.include_router(user_router)
app.include_router(meal_router)
app.include_router(food_router)
app.include_router(admin_router)
app.include_router(ai_router)


@app.get("/")
def home():
    return {"message": "MealMate backend is running"}