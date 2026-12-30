from pydantic import BaseModel, Field

class Ingredient(BaseModel):
    name: str
    qty: float = Field(gt=0)
    unit: str = ""
    group: str

class Recipe(BaseModel):
    name: str
    category: str
    cuisine: str
    time: int = Field(gt=0)
    difficulty: str
    calories: float | None = None
    protein: float | None = None
    carbs: float | None = None
    fat: float | None = None
    fiber: float | None = None
    servings: int = Field(gt=0)
    diets: list[str] = []
    ingredients: list[Ingredient]
    steps: list[str]
    photo: str | None = None

class UserProfile(BaseModel):
    name: str
    email: str
    diets: list[str] = []
    allergies: list[str] = []
    preferences: list[str] = []

class MealPlan(BaseModel):
    date: str
    meal_type: str
    recipe_id: str
    servings: int = Field(gt=0)

class Review(BaseModel):
    user_id: str
    rating: int = Field(ge=1, le=5)
    text: str

class FoodLog(BaseModel):
    date: str
    recipe_id: str
    meal_type: str
    servings: float = Field(gt=0)


class Reminder(BaseModel):
    meal_type: str
    time: str
    enabled: bool = True

class Category(BaseModel):
    name: str


class Report(BaseModel):
    user_id: str
    recipe_id: str
    reason: str