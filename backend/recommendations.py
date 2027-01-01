import os
import json
import re

from html import unescape
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from dotenv import load_dotenv
from google import genai
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from firebase_auth import verify_user

load_dotenv()

router = APIRouter(
    tags=["AI Recommendations"],
    dependencies=[Depends(verify_user)]
)


class RecommendationRequest(BaseModel):
    ingredients: list[str]
    preferences: list[str] = Field(default_factory=list)
    allergies: list[str] = Field(default_factory=list)
    query: str = ""


class Nutrition(BaseModel):
    calories: float | None
    protein: float | None
    carbs: float | None
    fat: float | None
    fiber: float | None


class SuggestedRecipe(BaseModel):
    name: str
    description: str
    image_query: str
    time: int
    servings: int
    difficulty: str
    ingredients: list[str]
    steps: list[str]
    nutrition: Nutrition


class RecipeResponse(BaseModel):
    recipes: list[SuggestedRecipe]
    note: str


def get_json(url, params):

    request = Request(
        url + "?" + urlencode(params),
        headers={
            "User-Agent": (
                "MealMate/1.0 "
                "(https://github.com/M-ai-lab/Receipe_Meal_Planner)"
            ),
            "Accept": "application/json"
        }
    )

    with urlopen(request, timeout=6) as response:
        return json.load(response)


# Search Openverse
def search_openverse(name):

    data = get_json(
        "https://api.openverse.org/v1/images/",
        {
            "q": name,
            "page_size": 5,
            "license": "cc0,pdm,by,by-sa"
        }
    )

    for image in data.get("results", []):

        photo = image.get("thumbnail") or image.get("url")

        if not photo or not photo.startswith("https://"):
            continue

        if not image.get("foreign_landing_url"):
            continue

        if not image.get("license_url"):
            continue

        if image.get("license") in ("by", "by-sa") and not image.get("creator"):
            continue

        return {
            "photo": photo,
            "imageCredit": {
                "title": image.get("title") or name,
                "creator": image.get("creator") or "Unknown",
                "source": image.get("foreign_landing_url"),
                "license": image.get("license"),
                "licenseUrl": image.get("license_url"),
                "licenseVersion": image.get("license_version"),
                "provider": "Openverse"
            }
        }

    return None


# Search Wikimedia Commons
def search_wikimedia(name):

    data = get_json(
        "https://commons.wikimedia.org/w/api.php",
        {
            "action": "query",
            "generator": "search",
            "gsrsearch": name + " filetype:bitmap",
            "gsrnamespace": 6,
            "gsrlimit": 5,
            "prop": "imageinfo",
            "iiprop": "url|mime|extmetadata",
            "iiurlwidth": 640,
            "format": "json",
            "formatversion": 2
        }
    )

    pages = data.get("query", {}).get("pages", [])

    for page in pages:

        images = page.get("imageinfo", [])

        if not images:
            continue

        image = images[0]

        if image.get("mime") not in (
            "image/jpeg", "image/png", "image/webp"
        ):
            continue

        photo = image.get("thumburl") or image.get("url")

        metadata = image.get("extmetadata", {})

        license_name = metadata.get(
            "LicenseShortName", {}
        ).get("value", "")

        license_url = metadata.get(
            "LicenseUrl", {}
        ).get("value", "")

        creator = metadata.get(
            "Artist", {}
        ).get("value", "")

        creator = unescape(
            re.sub(r"<[^>]*>", "", creator)
        ).strip()

        if not photo or not photo.startswith("https://"):
            continue

        if not license_url.startswith((
            "https://creativecommons.org/licenses/by/",
            "https://creativecommons.org/licenses/by-sa/",
            "https://creativecommons.org/publicdomain/",
            "http://creativecommons.org/licenses/by/",
            "http://creativecommons.org/licenses/by-sa/",
            "http://creativecommons.org/publicdomain/"
        )):
            continue

        if not image.get("descriptionurl"):
            continue

        if license_name.startswith("CC BY") and not creator:
            continue

        return {
            "photo": photo,
            "imageCredit": {
                "title": page.get("title", name),
                "creator": creator or "Unknown",
                "source": image.get("descriptionurl"),
                "license": license_name,
                "licenseUrl": license_url,
                "licenseVersion": "",
                "provider": "Wikimedia Commons"
            }
        }

    return None


# Find a suitable recipe photo
def find_recipe_photo(name):

    api_key = os.getenv("UNSPLASH_ACCESS_KEY")

    if api_key:
        try:
            params = urlencode({
                "query": name,
                "per_page": 5,
                "content_filter": "high"
            })

            request = Request(
                "https://api.unsplash.com/search/photos?" + params,
                headers={
                    "Authorization": "Client-ID " + api_key,
                    "Accept-Version": "v1"
                }
            )

            with urlopen(request, timeout=10) as response:
                data = json.load(response)

            for image in data.get("results", []):

                photo = image.get("urls", {}).get("regular")
                user = image.get("user", {})

                if not photo:
                    continue

                creator_url = user.get("links", {}).get("html")
                source = image.get("links", {}).get("html")

                if not creator_url or not source:
                    continue

                referral = "?utm_source=mealmate&utm_medium=referral"

                return {
                    "photo": photo,
                    "imageCredit": {
                        "title": image.get("alt_description") or name,
                        "creator": user.get("name"),
                        "creatorUrl": creator_url + referral,
                        "source": source + referral,
                        "license": "Unsplash License",
                        "licenseUrl": "https://unsplash.com/license",
                        "licenseVersion": "",
                        "provider": "Unsplash"
                    }
                }

        except Exception as error:
            print("Unsplash image search:", str(error))

    try:
        result = search_wikimedia(name)

        if result:
            return result

    except Exception as error:
        print("Wikimedia image search:", str(error))

    print("No recipe photo found:", name)

    return {
        "photo": None,
        "imageCredit": None
    }

@router.post("/api/generate-recipes")
def generate_recipes(data: RecommendationRequest):

    api_key = os.getenv("GEMINI_API_KEY")

    if not api_key:
        raise HTTPException(
            500, "Gemini API key not configured"
        )

    client = genai.Client(api_key=api_key)

    prompt = f"""
    Suggest up to 3 practical recipes.

    Requested dish: {data.query}
    Available ingredients: {data.ingredients}
    Preferences: {data.preferences}
    Allergies: {data.allergies}

    Use the requested dish when possible.

    Avoid ingredients that conflict with allergies
    and dietary requirements.

    If dietary requirements conflict with the available
    ingredients, explain the conflict in the note
    instead of suggesting unsuitable recipes.

    Mention any additional ingredients needed.

    Include complete ingredient quantities,
    cooking instructions, total preparation and cooking
    time in minutes, servings and difficulty.

    Provide estimated nutrition per serving:
    calories in kcal, protein, carbs, fat and fiber in grams.

    Use null when an estimate is unavailable.

    For image_query, provide a short, common dish name
    suitable for searching photographs of the prepared food.

    Examples:
    Tomato rice
    Tomato onion salad
    Vegetable soup
    Masala dosa

    Do not generate image URLs.
    """

    try:

        response = client.models.generate_content(
            model=os.getenv(
                "GEMINI_MODEL",
                "gemini-3.5-flash-lite"
            ),
            contents=prompt,
            config={
                "response_mime_type": "application/json",
                "response_schema": RecipeResponse
            }
        )

        result = RecipeResponse.model_validate_json(
            response.text
        ).model_dump()

        result["recipes"] = result["recipes"][:3]

        for recipe in result["recipes"]:

            recipe.update(
                find_recipe_photo(recipe["image_query"])
            )

        return result

    except Exception as error:

        print("Gemini error:", type(error).__name__)

        raise HTTPException(502, "Gemini request failed")