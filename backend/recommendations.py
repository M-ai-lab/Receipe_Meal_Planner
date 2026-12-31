import os
from dotenv import load_dotenv
from google import genai
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from firebase_auth import verify_user

load_dotenv()

router = APIRouter(
    tags=["AI Recommendations"],
    dependencies=[Depends(verify_user)]
)


class RecommendationRequest(BaseModel):
    ingredients: list[str]
    preferences: list[str] = []
    allergies: list[str] = []


@router.post("/api/generate-recipes")
def generate_recipes(data: RecommendationRequest):
    api_key = os.getenv("GEMINI_API_KEY")

    if not api_key:
        raise HTTPException(500, "Gemini API key not configured")

    client = genai.Client(api_key=api_key)

    prompt = f"""
    Suggest 3 recipes based on these details:

    Ingredients: {data.ingredients}
    Preferences: {data.preferences}
    Allergies: {data.allergies}

    Avoid ingredients that conflict with allergies
    and dietary preferences.

    Provide recipe name, ingredients, preparation
    steps, cooking time and servings.
    """

    try:
        response = client.models.generate_content(
            model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash"),
            contents=prompt
        )

        return {"recommendations": response.text}

    except Exception as e:
        print("Gemini error:", type(e).__name__)
        print("Status:", getattr(e, "code", "Unknown"))
        print("Message:", getattr(e, "message", "Unavailable"))

        raise HTTPException(502, "Gemini request failed")