// Convert text into individual words
function tokenize(text) {
    return String(text || "")
        .toLowerCase()
        .match(/[a-z0-9]+/g) || [];
}

// Extract recipe ingredients
function ingredientText(recipe) {
    return recipe.ingredients
        .map(item => item.name)
        .join(" ");
}

// Build TF-IDF vectorizer
function createVectorizer(documents) {
    const df = new Map();

    documents.forEach(document => {
        const words = new Set(tokenize(document));

        words.forEach(word => {
            df.set(word, (df.get(word) || 0) + 1);
        });
    });

    return function vectorize(text) {
        const words = tokenize(text);
        const frequencies = new Map();
        const vector = new Map();

        words.forEach(word => {
            frequencies.set(
                word,
                (frequencies.get(word) || 0) + 1
            );
        });

        frequencies.forEach((count, word) => {
            if (!df.has(word)) return;

            const tf = count / words.length;

            const idf =
                Math.log(
                    (documents.length + 1) /
                    (df.get(word) + 1)
                ) + 1;

            vector.set(word, tf * idf);
        });

        return vector;
    };
}

// Calculate cosine similarity
function cosineSimilarity(a, b) {
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    a.forEach((value, key) => {
        dotProduct += value * (b.get(key) || 0);
        normA += value * value;
    });

    b.forEach(value => {
        normB += value * value;
    });

    if (normA === 0 || normB === 0) {
        return 0;
    }

    return dotProduct /
        (Math.sqrt(normA) * Math.sqrt(normB));
}

// Extract recipe features
function recipeFeatures(recipe) {
    return [
        recipe.name,
        ingredientText(recipe),
        recipe.category,
        recipe.cuisine,
        ...(recipe.diets || [])
    ].join(" ");
}

// Main recommendation function
function recommendRecipes({
    recipes,
    ingredients = [],
    profile = {},
    favoriteIds = [],
    catalog = recipes,
    onlyMatches = false
}) {

    const documents = catalog.map(recipeFeatures);
    const vectorize = createVectorizer(documents);

    const ingredientVector =
        vectorize(ingredients.join(" "));

    const preferenceVector = vectorize([
        ...(profile.diet || []),
        ...(profile.cuisines || [])
    ].join(" "));

    const favorites = catalog.filter(
        recipe => favoriteIds.includes(recipe.id)
    );

    const historyVector = vectorize(
        favorites.map(recipeFeatures).join(" ")
    );

    const excludedIngredients = (profile.allergies || "")
        .toLowerCase()
        .split(/[,;]+/)
        .map(value => value.trim())
        .filter(Boolean);

    return recipes

        // Apply dietary and ingredient exclusions
        .filter(recipe => {

            const dietMatch = (profile.diet || [])
                .every(diet =>
                    (recipe.diets || []).includes(diet)
                );

            const ingredientList =
                ingredientText(recipe).toLowerCase();

            const excluded = excludedIngredients.some(
                item => ingredientList.includes(item)
            );

            return dietMatch && !excluded;
        })

        .map(recipe => {

            const recipeVector =
                vectorize(recipeFeatures(recipe));

            const ingredientScore = cosineSimilarity(
                ingredientVector,
                vectorize(ingredientText(recipe))
            );

            const preferenceScore = cosineSimilarity(
                preferenceVector,
                recipeVector
            );

            const historyScore = cosineSimilarity(
                historyVector,
                recipeVector
            );

            const score =
                (0.5 * ingredientScore) +
                (0.3 * preferenceScore) +
                (0.2 * historyScore);

            return {
                ...recipe,
                ingredientScore,
                recommendationScore: score
            };
        })

        .filter(recipe =>
            !onlyMatches ||
            ingredients.length === 0 ||
            recipe.ingredientScore > 0
        )

        .sort((a, b) =>
            b.recommendationScore -
            a.recommendationScore
        );
}
