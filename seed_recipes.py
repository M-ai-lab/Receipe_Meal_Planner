import json
from database import db

with open("recipes.json", "r", encoding="utf-8") as file:
    recipes = json.load(file)

for recipe in recipes:
    db.recipes.update_one(
        {"id": recipe["id"]},
        {"$setOnInsert": recipe},
        upsert=True
    )

print("Recipes imported successfully")
print("Total recipes:", db.recipes.count_documents({}))