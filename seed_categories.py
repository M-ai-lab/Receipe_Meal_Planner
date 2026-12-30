from database import db
from uuid import uuid4

categories = db.recipes.distinct("category")

for name in categories:
    db.categories.update_one(
        {"name": name},
        {"$setOnInsert": {
            "id": str(uuid4()),
            "name": name
        }},
        upsert=True
    )

print("Categories imported successfully")
print("Total categories:", db.categories.count_documents({}))