'use strict';

// ==================== APPLICATION STATE ====================

const app = document.getElementById('app');
const dialog = document.getElementById('dialog');

const clone = x => JSON.parse(JSON.stringify(x));

const defaults = {
    recipes: [...recipesSeed, ...extraMeals],
    favorites: ['masala-dosa', 'fruit-custard', 'veg-pulao'],
    recentRecipeIds: [],
    plan: planSeed,
    shopping: shoppingSeed,
    checked: {},
    profile: {
        name: '',
        email: '',
        goal: '',
        diet: ['Vegetarian'],
        cuisines: ['South Indian'],
        allergies: 'Peanuts',
        notifications: 'Enabled'
    },
    reminders: [
        { meal: 'Breakfast', time: '8:00 AM', on: true },
        { meal: 'Lunch', time: '1:00 PM', on: true },
        { meal: 'Dinner', time: '8:00 PM', on: false }
    ],
    reports: reportSeed,
    changedPlan: false
};

let state;

try {
    state = {
        ...clone(defaults),
        ...JSON.parse(localStorage.getItem('mealmate-v1') || '{}')
    };
} catch {
    state = clone(defaults);
}

function save() {
    try {
        localStorage.setItem('mealmate-v1', JSON.stringify(state));
    } catch {
        toast('Local storage is full; recent changes may not persist.');
    }
}

const ui = {
    auth: 'Log in',
    query: '',
    category: 'All',
    ingredients: ['Tomato', 'Rice', 'Onion'],
    ingredientSearch: false,
    aiLoading: false,
    aiRecipeIds: null,
    filters: {
        time: 'Under 30 min',
        difficulty: 'Easy',
        calories: '200 – 600 kcal',
        diets: ['Vegetarian']
    },
    filtersApplied: false,
    servings: null,
    checkedIngredients: {},
    stars: 0,
    dayMode: false,
    dayIndex: 0,
    adminTab: 'Reported content',
    draft: null
};

// ==================== HELPER FUNCTIONS ====================

const escapeHtml = v => String(v ?? '').replace(
    /[&<>"']/g,
    c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c])
);

const e = escapeHtml;

const route = () =>
    decodeURIComponent(location.hash.replace(/^#\/?/, '') || 'login');

const go = p => {
    if (route() === p) render();
    else location.hash = '#/' + p;
};

const getRecipe = id => state.recipes.find(r => r.id === id);

const button = (
    text,
    action,
    primary = false,
    full = false,
    extra = ''
) => `
<button type="button"
    class="btn ${primary ? 'primary' : ''} ${full ? 'full' : ''}"
    data-action="${action}" ${extra}>
    ${e(text)}
</button>`;

const chip = (
    text,
    action,
    active = false,
    value = text
) => `
<button type="button"
    class="chip ${active ? 'active' : ''}"
    aria-pressed="${active}"
    data-action="${action}"
    data-value="${e(value)}">
    ${e(text)}
</button>`;

const field = (
    label,
    name,
    placeholder = '',
    value = '',
    type = 'text',
    required = false
) => `
<label class="field">
    <span class="field-label">${e(label)}</span>
    <input
        name="${e(name)}"
        type="${type}"
        placeholder="${e(placeholder)}"
        value="${e(value)}"
        ${required ? 'required' : ''}>
</label>`;

const select = (label, name, options, value) => `
<label class="field">
    <span class="field-label">${e(label)}</span>
    <span class="select-wrap">
        <select name="${name}">
            ${options.map(o => `
                <option value="${e(o)}"
                    ${o === value ? 'selected' : ''}>
                    ${e(o)} ▾
                </option>
            `).join('')}
        </select>
    </span>
</label>`;


// ==================== IMAGE MANAGEMENT ====================

const photoIds = new Set([
    'veg-pulao',
    'tomato-rasam',
    'paneer-bowl',
    'masala-dosa',
    'fruit-custard',
    'poha',
    'idli',
    'oats',
    'upma',
    'dal-rice',
    'curd-rice',
    'fruit',
    'sprouts',
    'roti-sabzi',
    'soup'
]);

const fallbackPhoto = 'assets/images/no-photo.webp';


// Ignore old unverified AI photographs.
// Keep existing recipes and favorites.

for (const recipe of state.recipes) {

    if (

        recipe.generated &&

        recipe.imageVersion !== 3

    ) {

        recipe.photo = "";

        recipe.imageJobId = null;

        recipe.imageCredit = null;

        recipe.imageStatus = "failed";

    }

}

const recipePhoto = r =>
    r.photo ||
    (photoIds.has(r.id)
        ? 'assets/images/' + r.id + '.webp'
        : fallbackPhoto);
function recipeImageCredit(recipe) {

    const credit = recipe.imageCredit;

    if (!credit || !recipe.photo) {
        return "";
    }

    const safeLink = value => {

        try {

            const url = new URL(value);

            return ["http:", "https:"].includes(url.protocol)
                ? url.href
                : "";

        } catch {

            return "";

        }

    };

    const source = safeLink(credit.source);

    const licenseUrl = safeLink(credit.licenseUrl);

    const licenseCode = String(credit.license || "").toUpperCase();

    const license = licenseCode === "PDM"
        ? "Public Domain Mark"
        : licenseCode === "CC0" || !licenseCode
            ? licenseCode
            : "CC " + licenseCode;

    if (!source || !licenseUrl) {
        return "";
    }

    return `
        <small class="muted recipe-image-credit" style="font-size:11px">
            Illustrative image:
            <a href="${e(source)}"
               target="_blank"
               rel="noopener noreferrer">
                ${e(credit.title)}
            </a>

            by ${e(credit.creator)} ·

            <a href="${e(licenseUrl)}"
               target="_blank"
               rel="noopener noreferrer">
                ${e(license)}
                ${e(credit.licenseVersion || "")}
            </a>

            · Openverse
        </small>
    `;
}
const photo = (
    label = 'Photo',
    className = '',
    src = fallbackPhoto
) => `
<div class="photo ${className}">
    <img
        src="${e(src || fallbackPhoto)}"
        alt="${e(src === fallbackPhoto
            ? 'No photo available — ' + label
            : label)}"
        data-fallback="true"
        decoding="async"
        ${className === 'hero' ? '' : 'loading="lazy"'}>
</div>`;

const head = (title, sub, cls = '') => `
<div class="heading ${cls}">
    <h1>${e(title)}</h1>
    <p class="subtitle">${e(sub)}</p>
</div>`;


// ==================== NAVIGATION ====================

const navItems = [
    ['Discover', 'discover'],
    ['Meal Planner', 'planner'],
    ['Shopping List', 'shopping'],
    ['Favorites', 'favorites'],
    ['Create Recipe', 'create'],
    ['Profile', 'profile']
];

const activeRoute = () =>
    route().startsWith('recipe/')
        ? 'discover'
        : route().startsWith('edit/')
            ? 'create'
            : route();

function nav() {
    const active = activeRoute();

    return `
<header class="topbar">
    <a class="brand" href="#/discover">🥗 MealMate</a>

    <nav class="desktop-nav" aria-label="Main navigation">
        ${navItems.map(([label, p]) => `
            <a href="#/${p}"
                class="${active === p ? 'active' : ''}"
                ${active === p ? 'aria-current="page"' : ''}>
                ${label}
            </a>
        `).join('')}

        <span>
            <button class="nav-button"
                data-action="reminders">
                🔔 Reminders
            </button>
            ·
            <button class="nav-button"
                data-action="logout">
                Log out
            </button>
        </span>
    </nav>
</header>

<header class="mobile-top">
    <a class="brand" href="#/discover">🥗 MealMate</a>

    <div class="mobile-actions">
        <button class="nav-button"
            aria-label="Meal reminders"
            data-action="reminders">🔔</button>

        <button class="nav-button"
            aria-label="Menu"
            data-action="menu">☰</button>
    </div>
</header>`;
}

function bottom() {
    return `
<nav class="bottom-nav" aria-label="Mobile navigation">
    ${[
        ['Home', 'discover'],
        ['Plan', 'planner'],
        ['List', 'shopping'],
        ['Saved', 'favorites'],
        ['Profile', 'profile']
    ].map(([l, p]) => `
        <a href="#/${p}"
            class="${activeRoute() === p ? 'active' : ''}">
            ${l}
        </a>
    `).join('')}
</nav>`;
}

function page(content, cls = '') {
    return nav() + `
        <main class="page ${cls}">
            ${content}
            ${bottom()}
        </main>`;
}


// ==================== RECIPE CARD ====================

function recipeCard(r, favoriteSection = false) {
    const saved = state.favorites.includes(r.id);

    return `
<article class="card recipe-card">

    <a href="#/recipe/${e(r.id)}" class="open-recipe">
        ${photo(r.name, '', recipePhoto(r))}
    </a>

    ${recipeImageCredit(r)}

    <h3>
        <a href="#/recipe/${e(r.id)}">
            ${e(r.name)}
        </a>
    </h3>

    <p class="muted">
        ${r.time} min · ${e(r.difficulty)}
        ${favoriteSection || r.calories == null
            ? ''
            : ' · ' + r.calories + ' kcal'}
    </p>

    <div class="rating-row">

        <span>${r.generated
        ? 'AI-generated' + (r.rating ? ' · ★ ' + e(r.rating) : '')
        : '★ ' + e(r.rating || 'New')}</span>

        <button type="button"
            class="text-button"
            data-action="favorite"
            data-id="${e(r.id)}"
            aria-label="${saved ? 'Remove from' : 'Add to'} favorites"
            aria-pressed="${saved}">
            ♡ Save
        </button>

    </div>

</article>`;
}


// ==================== AUTHENTICATION UI ====================

function auth() {
    const register = ui.auth === 'Register';

    return `
<main class="auth-layout">

    <section class="card auth-hero">

        <h3>Eat well, plan less</h3>

        <p class="muted">
            Discover recipes, plan your week and shop smarter.
        </p>

        ${photo(
            'A colorful spread of freshly prepared meals',
            'hero',
            'assets/images/hero.webp'
        )}

    </section>

    <section class="card auth-panel">

        <h3>
            ${register ? 'Create your account' : 'Welcome back'}
        </h3>

        <div class="chips">
            ${chip('Log in', 'auth-tab', !register)}
            ${chip('Register', 'auth-tab', register)}
        </div>

        <form id="auth-form" class="form-stack">

            ${register
                ? field('Full name', 'name', 'Your name', '', 'text', true)
                : ''}

            ${field(
                'Email',
                'email',
                'you@example.com',
                '',
                'email',
                true
            )}

            ${field(
                'Password',
                'password',
                '••••••••',
                '',
                'password',
                true
            )}

            ${!register
                ? `<button type="button"
                    class="text-button forgot"
                    data-action="forgot">
                    Forgot password?
                </button>`
                : ''}

            <button class="btn primary full" type="submit">
                ${ui.auth}
            </button>

            ${button('Continue with Google', 'google', false, true)}

        </form>

    </section>

</main>`;
}


// =========================================================
// AI RECOMMENDATION ENGINE
// TF-IDF + COSINE SIMILARITY + CONTENT-BASED FILTERING
// =========================================================

const rankMealMateRecipes = (() => {

    // Step 1: Normalize ingredient words

    const normalizeWord = word => {

        const aliases = {
            tomatoes: 'tomato',
            potatoes: 'potato',
            onions: 'onion',
            carrots: 'carrot',
            peanuts: 'peanut',
            berries: 'berry',
            vegetables: 'vegetable',
            peas: 'pea',
            sprouts: 'sprout',
            eggs: 'egg',
            nuts: 'nut',
            lentils: 'lentil',
            apples: 'apple',
            beans: 'bean'
        };

        return aliases[word] || word;
    };


    // Step 2: Tokenization

    const words = value => (
        String(value ?? '')
            .normalize('NFKD')
            .toLowerCase()
            .match(/[\p{L}\p{N}]+/gu) || []
    ).map(normalizeWord);


    // Step 3: Extract recipe ingredients

    const ingredients = recipe =>
        (recipe.ingredients || [])
            .map(i => i.name || '')
            .join(' ');


    // Step 4: Extract recipe features

    const features = recipe => [

        recipe.name,
        recipe.title,
        ingredients(recipe),
        recipe.category,
        recipe.cuisine,
        ...(recipe.diets || [])

    ].filter(Boolean).join(' ');


    // Step 5: TF-IDF vectorization

    function vectorizer(documents) {

        const df = new Map();

        documents.forEach(text => {

            const uniqueWords = new Set(words(text));

            uniqueWords.forEach(word => {
                df.set(word, (df.get(word) || 0) + 1);
            });

        });

        return text => {

            const tokens = words(text);

            const counts = new Map();

            const vector = new Map();

            tokens.forEach(word => {
                counts.set(word, (counts.get(word) || 0) + 1);
            });

            counts.forEach((count, word) => {

                if (df.has(word)) {

                    const tf = count / tokens.length;

                    const idf = Math.log(
                        (documents.length + 1) /
                        (df.get(word) + 1)
                    ) + 1;

                    vector.set(word, tf * idf);
                }

            });

            return vector;

        };

    }


    // Step 6: Calculate cosine similarity

    function cosine(a, b) {

        let dot = 0;
        let aa = 0;
        let bb = 0;

        a.forEach((value, key) => {

            dot += value * (b.get(key) || 0);

            aa += value * value;

        });

        b.forEach(value => {
            bb += value * value;
        });

        return aa && bb
            ? Math.min(
                1,
                Math.max(0, dot / Math.sqrt(aa * bb))
            )
            : 0;
    }


    // Step 7: Ingredient exclusion matching.
    // This filters declared ingredients only.
    // It does not guarantee allergen safety.

    function containsPhrase(text, phrase) {

        const haystack = ' ' + words(text).join(' ') + ' ';

        const needle = words(phrase).join(' ');

        return needle.length > 0 &&
            haystack.includes(' ' + needle + ' ');
    }


    // Step 8: Dietary preference filtering

    function eligible(recipe, profile) {

        const required = profile.diet || [];

        const tags = (recipe.diets || []).map(
            tag => String(tag).toLowerCase()
        );

        if (!required.every(
            tag => tags.includes(String(tag).toLowerCase())
        )) {
            return false;
        }

        const excluded = String(profile.allergies || '')
            .split(/[,;\n]+/)
            .map(x => x.trim())
            .filter(Boolean);

        return !excluded.some(term =>
            (recipe.ingredients || []).some(
                i => containsPhrase(i.name || '', term)
            )
        );

    }


    // Step 9: Personalized recipe recommendation ranking

    return function rank({

        recipes,
        catalog = recipes,
        available = [],
        profile = {},
        favoriteIds = [],
        recentIds = [],
        onlyMatches = false

    }) {

        const vectorIngredients = vectorizer(
            catalog.map(ingredients)
        );

        const vectorFeatures = vectorizer(
            catalog.map(features)
        );

        // User's available ingredients

        const availableText = available.join(' ');

        const availableVector = vectorIngredients(
            availableText
        );

        // User's food and cuisine preferences

        const preferenceVector = vectorFeatures([

            ...(profile.diet || []),
            ...(profile.cuisines || [])

        ].join(' '));


        // Favorites and previous recipe activity

        const historyIds = new Set([
            ...favoriteIds,
            ...recentIds
        ]);

        const historyVector = vectorFeatures(

            catalog
                .filter(r => historyIds.has(r.id))
                .map(features)
                .join(' ')

        );


        // Calculate individual recipe scores

        return recipes

            .filter(r => eligible(r, profile))

            .map((recipe, index) => {

                const content = vectorFeatures(
                    features(recipe)
                );

                const ingredientScore = cosine(

                    availableVector,

                    vectorIngredients(
                        ingredients(recipe)
                    )

                );

                const preferenceScore = cosine(

                    preferenceVector,
                    content

                );

                const historyScore = cosine(

                    historyVector,
                    content

                );


                // Recommendation weights:
                // 50% available ingredients
                // 30% food preferences
                // 20% favorites and activity history

                const signals = [

                    [availableVector.size, 0.5, ingredientScore],

                    [preferenceVector.size, 0.3, preferenceScore],

                    [historyVector.size, 0.2, historyScore]

                ];

                const active = signals.filter(
                    ([has]) => has > 0
                );

                const weight = active.reduce(
                    (sum, [, w]) => sum + w,
                    0
                );

                const recommendationScore = weight

                    ? active.reduce(
                        (sum, [, w, score]) =>
                            sum + w * score,
                        0
                    ) / weight

                    : 0;

                return {

                    ...recipe,

                    ingredientScore,

                    preferenceScore,

                    historyScore,

                    recommendationScore,

                    _rankOrder: index

                };

            })

            .filter(r =>
                !onlyMatches ||
                !availableText.trim() ||
                r.ingredientScore > 0
            )

            // Highest recommendation score appears first

            .sort((a, b) =>

                b.recommendationScore - a.recommendationScore ||

                b.ingredientScore - a.ingredientScore ||

                a._rankOrder - b._rankOrder

            )

            .map(({ _rankOrder, ...recipe }) => recipe);

    };

})();


// ==================== RECOMMENDATION HISTORY ====================

function recommendationHeading() {

    if (ui.ingredientSearch && Array.isArray(ui.aiRecipeIds)) {
        return 'AI-generated recipes';
    }

    return ui.query.trim() ||
        ui.category !== 'All' ||
        ui.filtersApplied

        ? 'Matching recipes'

        : '✨ Recommended for you (AI) — based on your ingredients and history';

}

function recordRecipeView(id) {

    if (!getRecipe(id)) return;

    const history = Array.isArray(state.recentRecipeIds)

        ? state.recentRecipeIds

        : [];

    if (history[0] === id) return;

    state.recentRecipeIds = [

        id,

        ...history.filter(old => old !== id)

    ].slice(0, 20);

    save();

}


// ==================== SEARCH AND AI INTEGRATION ====================
async function generateAIRecipes() {

    if (ui.ingredients.length === 0) {
        toast("Please add at least one ingredient");
        return;
    }

    if (ui.ingredients.length > 15) {
        toast("Please enter a maximum of 15 ingredients");
        return;
    }

    if (ui.aiLoading) {
        return;
    }

    ui.aiLoading = true;

    const ingredients = [...ui.ingredients];

    // Display loading status
    document
        .querySelectorAll('[data-action="ingredient-search"]')
        .forEach(button => {
            button.disabled = true;
            button.textContent = "Generating recipes...";
        });

    toast("Generating recipes with Gemini AI...");

    try {

        const response = await fetch("/api/generate-recipes", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({

                ingredients: ingredients,

                diet: state.profile.diet || [],

                cuisines: state.profile.cuisines || [],

                avoid: String(state.profile.allergies || "")
                    .split(/[,;\n]+/)
                    .map(item => item.trim())
                    .filter(Boolean)

            })

        });

        const data = await response.json();

        if (
            !response.ok ||
            !data.success ||
            !Array.isArray(data.recipes)
        ) {
            throw new Error(
                data.message || "Recipe generation failed"
            );
        }

        // Ignore outdated results if ingredients changed
        if (
            route() !== "discover" ||
            JSON.stringify(ingredients) !==
            JSON.stringify(ui.ingredients)
        ) {
            return;
        }

        // Store generated recipes
        state.recipes.push(...data.recipes);

        // Track current AI recommendations
        ui.aiRecipeIds = data.recipes.map(recipe => recipe.id);

        ui.ingredientSearch = true;
        ui.query = "";
        ui.category = "All";
        ui.filtersApplied = false;

        save();

        toast(
            data.recipes.length > 0
                ? data.recipes.length + " AI recipes generated!"
                : "No suitable recipes found."
        );

    } catch (error) {

        console.error("AI recommendation error:", error.message);

        if (route() === "discover") {

            // Fall back to local recommendations
            ui.aiRecipeIds = null;
            ui.ingredientSearch = true;

            toast(
                "AI unavailable. Showing local recommendations."
            );
        }

    } finally {

        ui.aiLoading = false;

        if (route() === "discover") {
            render();
        }
    }
}
function matches() {

    let list = state.recipes.filter(r =>

        !r.planOnly ||

        ui.query ||

        ui.category !== 'All' ||

        ui.ingredientSearch

    );


    // Category filter

    if (ui.category !== 'All') {

        list = list.filter(
            r => r.category === ui.category
        );

    }


    // Search filter

    if (ui.query.trim()) {

        const q = ui.query.toLowerCase().trim();

        list = list.filter(r => [

            r.name,
            r.title,
            r.cuisine,
            r.category,
            ...r.diets,
            ...r.ingredients.map(i => i.name)

        ].filter(Boolean).some(v =>

            String(v).toLowerCase().includes(q)

        ));

    }


    // Advanced filters

    if (ui.filtersApplied) {

        const f = ui.filters;

        const limits = {

            'Under 30 min': 30,

            'Under 45 min': 45,

            'Under 60 min': 60

        };

        list = list.filter(r =>

            (!limits[f.time] || r.time <= limits[f.time]) &&

            (f.difficulty === 'Any' ||
                r.difficulty === f.difficulty) &&

            (
                f.calories === 'Any' ||

                (
                    r.calories != null &&

                    (
                        f.calories === 'Under 200 kcal'

                            ? r.calories < 200

                            : f.calories === 'Over 600 kcal'

                                ? r.calories > 600

                                : r.calories >= 200 &&
                                  r.calories <= 600

                    )
                )
            ) &&

            f.diets.every(d => r.diets.includes(d))

        );

    }

// Display recipes from the current Gemini AI request
if (ui.ingredientSearch && Array.isArray(ui.aiRecipeIds)) {

    const aiIds = new Set(ui.aiRecipeIds);

    list = list.filter(recipe => aiIds.has(recipe.id));

}
    // Detect default AI recommendation screen

    const defaultRecommendations =

        !ui.query.trim() &&

        !ui.filtersApplied &&

        ui.category === 'All' &&

        !ui.ingredientSearch;


    // Call the AI recommendation engine

    if (ui.ingredientSearch || defaultRecommendations) {

        list = rankMealMateRecipes({

            recipes: list,

            catalog: state.recipes,

            available: ui.ingredients,

            profile: state.profile,

            favoriteIds: state.favorites,

            recentIds: state.recentRecipeIds || [],

            onlyMatches: ui.ingredientSearch

        });


        // Preserve the original three-card Figma layout

        if (defaultRecommendations) {

            list = list.slice(0, 3);

        }

    }

    return list;

}


// ==================== DISCOVER PAGE ====================

function discoverCards() {

    const list = matches();

    const desktop = list.length

        ? list.map(r => recipeCard(r)).join('')

        : '<div class="empty">No matching recipes. Try another search or filter.</div>';

    const mobile = (

        ui.query ||
        ui.category !== 'All' ||
        ui.filtersApplied ||
        ui.ingredientSearch

            ? list

            : list.slice(0, 2)

    ).map(r => `

<article class="card mobile-card">

    <h3>
        <a href="#/recipe/${e(r.id)}">
            ${e(r.name)}
        </a>
    </h3>

    <p>
        ${!ui.query &&
            ui.category === 'All' &&
            ['veg-pulao', 'tomato-rasam'].includes(r.id)

            ? 30
            : r.time} min

        · ${e(r.difficulty)}

        · ${r.generated
        ? 'AI-generated' + (r.rating ? ' · ★ ' + e(r.rating) : '')
        : '★ ' + e(r.rating || 'New')}
    </p>

    <a href="#/recipe/${e(r.id)}">
        ${photo(r.name, '', recipePhoto(r))}
    </a>

    ${recipeImageCredit(r)}

</article>

`).join('') || '<div class="empty">No matching recipes.</div>';

    return { desktop, mobile };

}

function discover() {

    const c = discoverCards();

    return page(`

${head(
    'What’s cooking today?',
    'Search by name, ingredient, cuisine or category',
    'discover-heading'
)}

<label class="field search-field">

    <span class="field-label">Search</span>

    <input id="recipe-search"
        aria-label="Search recipes"
        value="${e(ui.query)}"
        placeholder="🔍 Try “paneer”, “Italian”, “dinner”…"
        data-mobile-placeholder="🔍 Recipes or ingredients">

</label>

<div class="chips category-bar">

    ${categories.map(x =>
        chip(x, 'category', ui.category === x)
    ).join('')}

</div>

<div class="grid discover-grid discover-desktop">

    <aside class="card filter-card">

        <h3>Filters</h3>

        <form id="filter-form" class="form-stack">

            ${select(
                'Prep time',
                'time',
                [
                    'Under 30 min',
                    'Under 45 min',
                    'Under 60 min',
                    'Any'
                ],
                ui.filters.time
            )}

            ${select(
                'Difficulty',
                'difficulty',
                ['Easy', 'Medium', 'Hard', 'Any'],
                ui.filters.difficulty
            )}

            ${select(
                'Calories',
                'calories',
                [
                    '200 – 600 kcal',
                    'Under 200 kcal',
                    'Over 600 kcal',
                    'Any'
                ],
                ui.filters.calories
            )}

            <div class="chips">

                ${[
                    'Vegetarian',
                    'Vegan',
                    'Gluten-free',
                    'Dairy-free'
                ].map(x =>
                    chip(
                        x,
                        'filter-diet',
                        ui.filters.diets.includes(x)
                    )
                ).join('')}

            </div>

            <button class="btn primary full" type="submit">
                Apply filters
            </button>

        </form>

    </aside>

    <section class="results">

        <div class="card">

            <h3>Cook with what you have</h3>

            <div class="form-stack">

                <div class="chips">

                    ${ui.ingredients.map(x =>

                        chip(x + ' ×', 'remove-ingredient', false, x)

                    ).join('')}

                    ${chip('+ Add ingredient', 'add-ingredient', true)}

                </div>

                ${button(
        ui.aiLoading ? 'Generating recipes...' : 'Find recipes',
        'ingredient-search',
        true,
        true,
        ui.aiLoading ? 'disabled aria-busy="true"' : ''
    )}

            </div>

        </div>

        <h2 class="rec-heading">

            ${recommendationHeading()}

        </h2>

        <div class="grid recipe-grid desktop-cards"
            id="desktop-results">

            ${c.desktop}

        </div>

    </section>

</div>

<div class="mobile-cards" id="mobile-results">
    ${c.mobile}
</div>

`, 'discover-page');

}


// ==================== RECIPE DETAILS ====================

function detail(r) {

    if (!r) {
        return page(`
            <div class="empty">
                Recipe not found.
                <a href="#/discover">Back to Discover</a>
            </div>`);
    }

    const servings = ui.servings ?? r.servings;

    const number = v => Number.isFinite(v)
        ? Math.round(v * 100) / 100
        : '';

    const saved = state.favorites.includes(r.id);

    const reviews = r.reviews || [];

    return page(`

${head(
    r.title || r.name,
    `★ ${r.rating || 'New'} (${r.reviewCount || reviews.length} reviews)
    · ${r.time} min · ${r.difficulty} · ${r.diets.join(', ')}${r.generated ? ' · AI-generated' : ''}`
)}

<div class="grid details-grid">

    <section class="stack">

        ${photo(r.name, 'detail', recipePhoto(r))}

        ${recipeImageCredit(r)}

        <article class="card">

            <h3>Instructions</h3>

            <div class="lines instructions">

                ${r.steps.length

                    ? r.steps.map((s, i) =>
                        `<p>${i + 1}. ${e(s)}</p>`
                    ).join('')

                    : '<p>No instructions have been added.</p>'}

            </div>

        </article>

        <article class="card">

            <h3>Ratings &amp; Reviews</h3>

            <div class="lines review-list">

                ${reviews.map(x => `

                    <p>
                        ${e(x.name)}

                        ${'★'.repeat(x.rating) +
                          '☆'.repeat(5 - x.rating)}

                        “${e(x.text)}”
                    </p>

                `).join('')}

            </div>

            <form class="form-stack review-form" id="review-form">

                <label class="field">

                    <span class="field-label stars">

                        Your review

                        <span>

                            ${[1, 2, 3, 4, 5].map(n => `

                                <button type="button"
                                    class="text-button star
                                    ${n <= ui.stars ? 'selected' : ''}"
                                    data-action="star"
                                    data-value="${n}"
                                    aria-label="${n} stars">

                                    ${n <= ui.stars ? '★' : '☆'}

                                </button>

                            `).join('')}

                        </span>

                    </span>

                    <input name="review"
                        placeholder="Share your experience…"
                        required>

                </label>

                <button class="btn primary full" type="submit">
                    Post review
                </button>

            </form>

        </article>

    </section>

    <aside class="stack">

        <article class="card ingredient-card">

            <h3>Ingredients</h3>

            ${r.generated &&
                Array.isArray(r.missingIngredients) &&
                r.missingIngredients.length
                    ? `<p class="muted">
                        Additional ingredients needed:
                        ${r.missingIngredients.map(e).join(', ')}
                       </p>`
                    : ''}

            <div class="chips">

                ${chip('−', 'servings-minus')}

                ${chip(servings + ' servings', 'noop', true)}

                ${chip('+', 'servings-plus')}

            </div>

            <div class="lines">

                ${r.ingredients.map((i, n) => `

                    <label class="check-line">

                        <input type="checkbox"
                            data-ingredient-check="${n}"
                            ${ui.checkedIngredients[n]
                                ? 'checked'
                                : ''}>

                        <span>

                            ${e(i.name)}

                            ${i.qty != null
                                ? ' — ' +
                                    number(i.qty * servings / r.servings) +
                                    ' ' + e(i.unit)
                                : ''}

                        </span>

                    </label>

                `).join('')}

            </div>

        </article>

        <article class="card">

            <h3>Nutrition per serving (estimated)</h3>

            <div class="lines nutrition-list">

                ${[
                    ['Calories', r.calories, 'kcal'],
                    ['Protein', r.protein, 'g'],
                    ['Carbohydrates', r.carbs, 'g'],
                    ['Fat', r.fat, 'g'],
                    ['Fiber', r.fiber, 'g']
                ].map(([l, v, u]) => `

                    <p>

                        ${l} &nbsp;

                        ${v == null
                            ? 'Not provided'
                            : e(v) + ' ' + u}

                    </p>

                `).join('')}

            </div>

        </article>

        ${button('Add to meal plan', 'add-plan', true, true)}

        ${button(
            '♡ Save to favorites',
            'favorite',
            false,
            true,
            `data-id="${e(r.id)}" aria-pressed="${saved}"`
        )}

        <div class="btn full">

            <button class="text-button"
                data-action="edit-recipe">Edit</button>

            ·

            <button class="text-button"
                data-action="delete-recipe">
                Delete (your recipes)
            </button>

        </div>

    </aside>

</div>

`);

}


// ==================== MEAL PLANNER ====================

function planner() {

    const shown = ui.dayMode

        ? [ui.dayIndex]

        : days.map((_, i) => i);

    const count = state.changedPlan

        ? state.plan.flat().filter(Boolean).length

        : 21;

    return page(`

${head('Meal calendar', 'Week of 28 Dec – 3 Jan')}

<div class="chips week-toggle">

    ${chip('Week', 'week-view', !ui.dayMode)}

    ${chip('Day', 'day-view', ui.dayMode)}

    ${ui.dayMode
        ? days.map((d, i) =>
            chip(d, 'choose-day', i === ui.dayIndex, String(i))
        ).join('')
        : ''}

</div>

<div class="week-grid ${ui.dayMode ? 'day-view' : ''}">

    ${shown.map(i => `

        <article class="card day-card">

            <h3>${days[i]}</h3>

            ${meals.map((m, j) => `

                <button class="meal-slot"
                    data-action="meal-slot"
                    data-day="${i}"
                    data-meal="${j}">

                    <span>${m.toUpperCase()}</span>

                    <span>
                        ${e(state.plan[i][j] || '+ Add')}
                    </span>

                </button>

            `).join('')}

        </article>

    `).join('')}

</div>

<div class="grid three planner-summary">

    <article class="card">

        <h3>Today’s intake</h3>

        <div class="lines muted">

            <p>
                1,460 of
                ${state.profile.goal
                    ? e(state.profile.goal.replace(/\s*kcal/i, ''))
                    : '2,000'} kcal
            </p>

            <p>Protein 52 g · Carbs 210 g · Fat 44 g</p>

        </div>

    </article>

    <article class="card">

        <h3>Meal reminders</h3>

        <div class="lines muted">

            ${state.reminders.map(r => `

                <button class="text-button"
                    data-action="reminders">

                    ${r.meal} ${r.time} — ${r.on ? 'On' : 'Off'}

                </button>

            `).join('')}

        </div>

    </article>

    <article class="card">

        <h3>Shopping</h3>

        <p class="muted">
            ${count} meals planned this week
        </p>

        ${button(
            'Generate shopping list',
            'generate-shopping',
            true,
            true
        )}

    </article>

</div>

`);

}


// ==================== SHOPPING LIST ====================

function shopping() {

    return page(`

${head(
    'Shopping list',
    'Generated from this week’s meal plan'
)}

<div class="grid three shopping-grid">

    ${Object.entries(state.shopping).map(([g, items]) => `

        <article class="card">

            <h3>${e(g)}</h3>

            <div class="lines muted">

                ${items.map((item, i) => `

                    <label class="check-line">

                        <input type="checkbox"
                            data-shop-group="${e(g)}"
                            data-shop-index="${i}"
                            ${state.checked[g + '|' + i]
                                ? 'checked'
                                : ''}>

                        <span>${e(item)}</span>

                    </label>

                `).join('') || '<p>No items</p>'}

            </div>

        </article>

    `).join('')}

</div>

<div class="btn-row">

    ${button('+ Add item', 'add-shopping')}

    ${button('Download / Share', 'download-shopping', true)}

</div>

`);

}


// ==================== FAVORITES ====================

function favoritesCards() {

    return state.favorites

        .map(getRecipe)

        .filter(Boolean)

        .map(r => recipeCard(r, true))

        .join('')

        || '<div class="empty">No favorite recipes yet.</div>';

}

function favorites() {

    return page(`

        <div class="heading">
            <h1>♡ Favorite recipes</h1>
        </div>

        <div class="grid recipe-grid">
            ${favoritesCards()}
        </div>

    `);

}


// ==================== USER PROFILE ====================

function profile() {

    const p = state.profile;

    const selected = (items, values, action) =>

        items.map(x =>
            chip(x, action, values.includes(x))
        ).join('');

    return page(`

${head(
    'Your profile',
    'Personal details, food preferences and dietary needs'
)}

<div class="grid two">

    <article class="card">

        <h3>Personal details</h3>

        <form class="form-stack" id="profile-form">

            ${field('Full name', 'name', 'Your name', p.name)}

            ${field(
                'Email',
                'email',
                'you@example.com',
                p.email,
                'email'
            )}

            ${field(
                'Daily calorie goal (optional)',
                'goal',
                '2000 kcal',
                p.goal
            )}

            <button class="btn primary full" type="submit">
                Save changes
            </button>

        </form>

    </article>

    <article class="card profile-diet">

        <h3>Food preferences</h3>

        <div class="form-stack">

            <div class="field">

                <span class="field-label">Diet</span>

                <div class="chips">

                    ${selected(
                        ['Vegetarian', 'Vegan', 'Gluten-free', 'Keto'],
                        p.diet,
                        'profile-diet'
                    )}

                </div>

            </div>

            <div class="field">

                <span class="field-label">
                    Favorite cuisines
                </span>

                <div class="chips">

                    ${selected(
                        ['South Indian', 'North Indian', 'Italian', 'Chinese'],
                        p.cuisines,
                        'profile-cuisine'
                    )}

                </div>

            </div>

            ${field(
                'Allergies / avoid',
                'allergies',
                'Peanuts',
                p.allergies
            )}

            ${select(
                'Meal reminder notifications',
                'notifications',
                ['Enabled', 'Disabled'],
                p.notifications
            )}

        </div>

    </article>

</div>

<section class="profile-favorites">

    <h2>♡ Favorite recipes</h2>

    <div class="grid recipe-grid">
        ${favoritesCards()}
    </div>

</section>

`);

}


// ==================== CREATE / EDIT RECIPE ====================

function initDraft(r) {

    return r ? {

        id: r.id,

        name: r.name,

        category: r.category,

        cuisine: r.cuisine,

        summary: `${r.time} min · ${r.servings} · ${r.difficulty}`,

        photo: r.photo || '',

        ingredients: r.ingredients.map(i =>
            [i.qty, i.unit, i.name]
                .filter(v => v !== '' && v != null)
                .join(' · ')
        ),

        steps: [...r.steps],

        diets: [...r.diets],

        nutrition: [
            r.calories,
            r.protein,
            r.carbs,
            r.fat
        ].map(x => x ?? '').join(' · ')

    } : {

        id: null,

        name: '',

        category: 'Lunch',

        cuisine: 'South Indian',

        summary: '',

        ingredients: [''],

        steps: [''],

        diets: ['Vegetarian'],

        nutrition: '',

        photo: ''

    };

}

function create(r = null) {

    if (!ui.draft) {

        ui.draft = initDraft(r);

    }

    const d = ui.draft;

    return page(`

${head(
    r ? 'Edit recipe' : 'Create a recipe',
    'Add details so others can cook it'
)}

<form id="create-form" class="grid two create-form">

    <article class="card">

        <h3>Basics</h3>

        <div class="form-stack">

            <label class="photo upload">

                ${d.photo

                    ? `<img src="${e(d.photo)}"
                        alt="Uploaded recipe photo"
                        data-fallback="true">`

                    : '＋ Upload photo'}

                <input type="file"
                    id="photo-file"
                    class="visually-hidden"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    aria-label="Upload recipe photo">

            </label>

            ${field(
                'Recipe name',
                'name',
                'e.g. Lemon Rice',
                d.name,
                'text',
                true
            )}

            ${select(
                'Category',
                'category',
                categories.slice(1),
                d.category
            )}

            ${select(
                'Cuisine',
                'cuisine',
                [
                    'South Indian',
                    'North Indian',
                    'Italian',
                    'Chinese',
                    'Indian',
                    'Other'
                ],
                d.cuisine
            )}

            ${field(
                'Prep time · Servings · Difficulty',
                'summary',
                '30 min · 4 · Easy',
                d.summary
            )}

        </div>

    </article>

    <article class="card">

        <h3>Ingredients &amp; steps</h3>

        <div class="form-stack">

            ${d.ingredients.map((v, i) =>

                field(
                    'Ingredient ' + (i + 1),
                    'ingredient-' + i,
                    'Quantity · Unit · Name',
                    v,
                    'text',
                    i === 0
                )

            ).join('')}

            ${button('+ Add ingredient', 'draft-ingredient', false, true)}

            ${d.steps.map((v, i) =>

                field(
                    'Step ' + (i + 1),
                    'step-' + i,
                    'Describe the step…',
                    v,
                    'text',
                    i === 0
                )

            ).join('')}

            ${button('+ Add step', 'draft-step', false, true)}

            <div class="chips">

                ${[
                    'Vegetarian',
                    'Vegan',
                    'Gluten-free'
                ].map(x =>
                    chip(x, 'draft-diet', d.diets.includes(x))
                ).join('')}

            </div>

            ${field(
                'Nutrition per serving',
                'nutrition',
                'kcal · protein · carbs · fat',
                d.nutrition
            )}

            <button type="submit" class="btn primary full">

                ${r ? 'Save recipe' : 'Publish recipe'}

            </button>

        </div>

    </article>

</form>

`);

}


// ==================== ADMIN DASHBOARD ====================

function admin() {

    const tabs = [
        'Users',
        'Recipes',
        'Categories',
        'Reported content'
    ];

    let contents = '';

    if (ui.adminTab === 'Reported content') {

        contents = `

<table class="admin-table">

    <thead>

        <tr>
            <th>Item</th>
            <th>Reason</th>
            <th>Reported by</th>
            <th>Actions</th>
        </tr>

    </thead>

    <tbody>

        ${state.reports.map((r, i) => `

            <tr>

                <td>${e(r.item)}</td>

                <td>${e(r.reason)}</td>

                <td>${e(r.by)}</td>

                <td>

                    <button class="text-button"
                        data-action="review-report"
                        data-value="${i}">
                        Review
                    </button>

                    ·

                    <button class="text-button"
                        data-action="resolve-report"
                        data-value="${i}">
                        ${e(r.action)}
                    </button>

                </td>

            </tr>

        `).join('')}

    </tbody>

</table>`;

    } else if (ui.adminTab === 'Recipes') {

        contents = `

<div class="lines">

    ${state.recipes.filter(r => !r.planOnly).map(r => `

        <p>

            <a href="#/recipe/${e(r.id)}">
                ${e(r.name)}
            </a>

            ·

            <button class="text-button"
                data-action="admin-delete"
                data-id="${e(r.id)}">

                Remove

            </button>

        </p>

    `).join('')}

</div>`;

    } else if (ui.adminTab === 'Categories') {

        contents = categories.slice(1).map(
            x => `<p>${e(x)}</p>`
        ).join('');

    } else {

        contents = `
            <p class="muted">
                Demo user management. Connect the user
                administration API to view or manage real users.
            </p>`;

    }

    return `

<main class="page admin-page">

    ${head(
        'Admin dashboard',
        'Manage users, recipes, categories and reports'
    )}

    <div class="grid four admin-stats">

        ${[
            ['Users', '2,480'],
            ['Recipes', '1,126'],
            ['Categories', '5'],
            ['Open reports', String(4 + state.reports.length)]
        ].map(([l, n]) => `

            <article class="card">

                <h3>${l}</h3>

                <div class="stat-value">
                    ${n}
                </div>

            </article>

        `).join('')}

    </div>

    <div class="chips admin-tabs">

        ${tabs.map(x =>
            chip(x, 'admin-tab', x === ui.adminTab)
        ).join('')}

    </div>

    <article class="card">

        <h3>${ui.adminTab}</h3>

        <div class="table-scroll">

            ${contents}

        </div>

    </article>

</main>`;

}


// ==================== PAGE RENDERING ====================

function render() {

    const p = route();

    if (p === 'login') {

        app.innerHTML = auth();

    } else if (p === 'discover') {

        app.innerHTML = discover();

    } else if (p === 'planner') {

        app.innerHTML = planner();

    } else if (p === 'shopping') {

        app.innerHTML = shopping();

    } else if (p === 'profile') {

        app.innerHTML = profile();

    } else if (p === 'favorites') {

        app.innerHTML = favorites();

    } else if (p === 'create') {

        app.innerHTML = create();

    } else if (p === 'admin') {

        app.innerHTML = admin();

    } else if (p.startsWith('recipe/')) {

        const id = p.split('/')[1];

        recordRecipeView(id);

        app.innerHTML = detail(getRecipe(id));

    } else if (p.startsWith('edit/')) {

        app.innerHTML = create(getRecipe(p.split('/')[1]));

    } else {

        app.innerHTML = page(`

            <div class="empty">

                Page not found.

                <a href="#/discover">Back to Discover</a>

            </div>

        `);

    }

    updateSearchPlaceholder();

}

function updateSearchPlaceholder() {

    const x = document.getElementById('recipe-search');

    if (x) {

        x.placeholder = matchMedia('(max-width:700px)').matches

            ? x.dataset.mobilePlaceholder

            : '🔍 Try “paneer”, “Italian”, “dinner”…';

    }

}


// ==================== NOTIFICATIONS AND MODALS ====================

function toast(msg) {

    const t = document.getElementById('toast');

    t.textContent = msg;

    t.classList.add('show');

    clearTimeout(toast.timer);

    toast.timer = setTimeout(
        () => t.classList.remove('show'),
        2500
    );

}

function modal(
    title,
    content,
    onSubmit,
    submitLabel = 'Save'
) {

    dialog.innerHTML = `

<form id="modal-form" class="form-stack">

    <h3 id="dialog-title">${e(title)}</h3>

    ${content}

    <div class="btn-row">

        <button type="button"
            class="btn"
            data-action="close-modal">

            Cancel

        </button>

        <button class="btn primary" type="submit">

            ${e(submitLabel)}

        </button>

    </div>

</form>`;

    dialog.showModal();

    dialog.querySelector('form')
        .addEventListener('submit', ev => {

            ev.preventDefault();

            const result = onSubmit(
                new FormData(ev.target)
            );

            if (result !== false) {
                dialog.close();
            }

        });

}

function notice(title, message) {

    modal(
        title,
        `<p class="muted">${e(message)}</p>`,
        () => {},
        'OK'
    );

}

function toggle(arr, x) {

    return arr.includes(x)

        ? arr.filter(v => v !== x)

        : [...arr, x];

}


// ==================== MEAL PLANNER FUNCTIONS ====================

function setMeal(day, meal, name) {

    state.plan[day][meal] = name;

    state.changedPlan = true;

    save();

    render();

}

function mealSelector(day = 0, slot = 1, recipeName = '') {

    const opts = [
        ...new Set(state.recipes.map(r => r.name))
    ];

    modal(

        'Add to meal plan',

        `
        ${select('Day', 'day', days, days[day])}

        ${select('Meal', 'meal', meals, meals[slot])}

        ${select(
            'Recipe',
            'recipe',
            ['+ Add', ...opts],
            recipeName || state.plan[day][slot] || '+ Add'
        )}
        `,

        f => {

            setMeal(

                days.indexOf(f.get('day')),

                meals.indexOf(f.get('meal')),

                f.get('recipe') === '+ Add'
                    ? ''
                    : f.get('recipe')

            );

            toast('Meal plan updated');

        }

    );

}


// ==================== SHOPPING LIST GENERATION ====================

function generateShopping() {

    const totals = new Map();

    for (const name of state.plan.flat()) {

        const r = state.recipes.find(x => x.name === name);

        if (!r) continue;

        for (const ing of r.ingredients) {

            let qty = ing.qty;

            let unit = ing.unit || '';

            if (unit === 'kg') {

                qty *= 1000;

                unit = 'g';

            }

            if (unit === 'l') {

                qty *= 1000;

                unit = 'ml';

            }

            const key = [

                ing.group || 'Dairy & Others',

                ing.name.toLowerCase(),

                unit

            ].join('|');

            if (!totals.has(key)) {

                totals.set(key, {

                    name: ing.name,

                    group: ing.group || 'Dairy & Others',

                    unit,

                    qty: 0

                });

            }

            totals.get(key).qty += Number(qty) || 0;

        }

    }

    state.shopping = {

        'Vegetables': [],

        'Grains & Pulses': [],

        'Dairy & Others': []

    };

    for (const x of totals.values()) {

        (state.shopping[x.group] ??= []).push(

            `${x.name} — ${Math.round(x.qty * 100) / 100}${x.unit ? ' ' + x.unit : ''}`

        );

    }

    state.checked = {};

    save();

    go('shopping');

    toast('Shopping list generated');

}


// ==================== RECIPE DELETION ====================

function removeRecipe(id) {

    const r = getRecipe(id);

    if (!r) return;

    state.recipes = state.recipes.filter(x => x.id !== id);

    state.favorites = state.favorites.filter(x => x !== id);

    state.recentRecipeIds =

        (state.recentRecipeIds || []).filter(x => x !== id);

    state.plan = state.plan.map(day =>

        day.map(n => n === r.name ? '' : n)

    );

    save();

    go(route() === 'admin' ? 'admin' : 'discover');

    toast('Recipe removed');

}


// ==================== FORM MANAGEMENT ====================

function captureDraft() {

    const form = document.getElementById('create-form');

    if (!form || !ui.draft) return;

    const f = new FormData(form);

    for (const k of [
        'name',
        'category',
        'cuisine',
        'summary',
        'nutrition'
    ]) {

        ui.draft[k] = String(f.get(k) || '');

    }

    ui.draft.ingredients = ui.draft.ingredients.map(

        (_, i) => String(f.get('ingredient-' + i) || '')

    );

    ui.draft.steps = ui.draft.steps.map(

        (_, i) => String(f.get('step-' + i) || '')

    );

}

function captureFilters() {

    const form = document.getElementById('filter-form');

    if (form) {

        const f = new FormData(form);

        for (const k of ['time', 'difficulty', 'calories']) {

            ui.filters[k] = f.get(k);

        }

    }

}

function captureProfile() {

    const form = document.getElementById('profile-form');

    if (form) {

        const f = new FormData(form);

        for (const k of ['name', 'email', 'goal']) {

            state.profile[k] = String(f.get(k) || '');

        }

    }

}


// ==================== MEAL REMINDERS ====================

function showReminders() {

    modal(

        'Meal reminders',

        state.reminders.map((r, i) => `

            <label class="check-line">

                <input type="checkbox"
                    name="on-${i}"
                    ${r.on ? 'checked' : ''}>

                <span>${r.meal} ${r.time}</span>

            </label>

        `).join('') +

        `<p class="muted">

            These are saved reminder preferences.
            Background notifications require a service integration.

        </p>`,

        f => {

            state.reminders.forEach((r, i) => {

                r.on = f.has('on-' + i);

            });

            save();

            render();

            toast('Reminder preferences saved');

        }

    );

}


// ==================== CLICK EVENT HANDLERS ====================

document.addEventListener('click', ev => {

    const b = ev.target.closest('[data-action]');

    if (!b) return;

    const a = b.dataset.action;

    const v = b.dataset.value;

    const id = b.dataset.id;

    const p = route();

    const r = p.startsWith('recipe/')

        ? getRecipe(p.split('/')[1])

        : null;

    switch (a) {

        case 'noop':
            break;


        case 'auth-tab':

            ui.auth = v;

            render();

            break;


        case 'forgot':

            notice(
                'Forgot password?',
                'Password reset requires a connected authentication service.'
            );

            break;


        case 'google':

            notice(
                'Continue with Google',
                'Connect Google OAuth to enable this sign-in option.'
            );

            break;


        case 'logout':

            go('login');

            break;


        case 'menu':

            modal(

                'MealMate',

                `<div class="lines">

                    ${navItems.map(([l, path]) => `

                        <a href="#/${path}"
                            data-action="close-modal">

                            ${l}

                        </a>

                    `).join('')}

                    <a href="#/admin"
                        data-action="close-modal">

                        Admin dashboard (demo)

                    </a>

                    <a href="#/login"
                        data-action="close-modal">

                        Log out

                    </a>

                </div>`,

                () => {},

                'Close'

            );

            break;


        case 'close-modal':

            dialog.close();

            break;


        case 'reminders':

            showReminders();

            break;


        case 'category':

            ui.category = v;

            render();

            break;


        case 'filter-diet':

            captureFilters();

            ui.filters.diets = toggle(ui.filters.diets, v);

            render();

            break;


        case 'add-ingredient':

            modal(

                'Add ingredient',

                field(
                    'Ingredient',
                    'ingredient',
                    'e.g. Tomato',
                    '',
                    'text',
                    true
                ),

                f => {

                    const x = String(f.get('ingredient')).trim();

                    if (
                        x &&
                        !ui.ingredients.some(
                            i => i.toLowerCase() === x.toLowerCase()
                        )
                    ) {

                        ui.ingredients.push(x);

                        ui.ingredientSearch = false;

                        ui.aiRecipeIds = null;

                    }

                    render();

                }

            );

            break;


        case 'remove-ingredient':

            ui.ingredients = ui.ingredients.filter(x => x !== v);

            ui.ingredientSearch = false;

            ui.aiRecipeIds = null;

            render();

            break;


        // Run AI recommendation engine

        case 'ingredient-search':

    generateAIRecipes();

    break;


        case 'favorite':

            state.favorites = toggle(state.favorites, id);

            save();

            render();

            toast(

                state.favorites.includes(id)

                    ? 'Saved to favorites'

                    : 'Removed from favorites'

            );

            break;


        case 'servings-minus':

            ui.servings = Math.max(
                1,
                (ui.servings ?? r.servings) - 1
            );

            render();

            break;


        case 'servings-plus':

            ui.servings = Math.min(
                100,
                (ui.servings ?? r.servings) + 1
            );

            render();

            break;


        case 'star': {

            ui.stars = Number(v);

            const inp = document.querySelector('[name="review"]');

            const val = inp?.value;

            render();

            document.querySelector('[name="review"]').value = val || '';

            break;

        }


        case 'add-plan':

            mealSelector(0, 1, r.name);

            break;


        case 'edit-recipe':

            if (!r.owner) {

                notice(
                    'Edit recipe',
                    'Only recipes you created in this demo can be edited.'
                );

                break;

            }

            go('edit/' + r.id);

            break;


        case 'delete-recipe':

            if (!r.owner) {

                notice(
                    'Delete recipe',
                    'Only recipes you created in this demo can be deleted.'
                );

                break;

            }

            modal(
                'Delete recipe',
                `<p>Delete ${e(r.name)}?</p>`,
                () => removeRecipe(r.id),
                'Delete'
            );

            break;


        case 'week-view':

            ui.dayMode = false;

            render();

            break;


        case 'day-view':

            ui.dayMode = true;

            render();

            break;


        case 'choose-day':

            ui.dayIndex = Number(v);

            render();

            break;


        case 'meal-slot':

            mealSelector(
                Number(b.dataset.day),
                Number(b.dataset.meal)
            );

            break;


        case 'generate-shopping':

            generateShopping();

            break;


        case 'add-shopping':

            modal(

                'Add item',

                field(
                    'Item',
                    'item',
                    'e.g. Tomatoes — 1 kg',
                    '',
                    'text',
                    true
                ) +

                select(
                    'Group',
                    'group',
                    Object.keys(state.shopping),
                    'Vegetables'
                ),

                f => {

                    state.shopping[f.get('group')].push(

                        String(f.get('item')).trim()

                    );

                    save();

                    render();

                }

            );

            break;


        case 'download-shopping': {

            const value = Object.entries(state.shopping)

                .map(([g, items]) =>

                    g + '\n' +

                    items.map((x, i) =>

                        (state.checked[g + '|' + i]

                            ? '[x] '

                            : '[ ] ') + x

                    ).join('\n')

                ).join('\n\n');

            const url = URL.createObjectURL(

                new Blob([value], {
                    type: 'text/plain'
                })

            );

            const a = document.createElement('a');

            a.href = url;

            a.download = 'MealMate-Shopping-List.txt';

            a.click();

            setTimeout(
                () => URL.revokeObjectURL(url),
                1000
            );

            toast('Shopping list downloaded');

            break;

        }


        case 'profile-diet':

            captureProfile();

            state.profile.diet = toggle(state.profile.diet, v);

            save();

            render();

            break;


        case 'profile-cuisine':

            captureProfile();

            state.profile.cuisines = toggle(
                state.profile.cuisines,
                v
            );

            save();

            render();

            break;


        case 'draft-ingredient':

            captureDraft();

            ui.draft.ingredients.push('');

            render();

            break;


        case 'draft-step':

            captureDraft();

            ui.draft.steps.push('');

            render();

            break;


        case 'draft-diet':

            captureDraft();

            ui.draft.diets = toggle(ui.draft.diets, v);

            render();

            break;


        case 'admin-tab':

            ui.adminTab = v;

            render();

            break;


        case 'review-report': {

            const x = state.reports[Number(v)];

            notice(
                'Review report',
                x.item + ' — ' + x.reason +
                    ' (reported by ' + x.by + ')'
            );

            break;

        }


        case 'resolve-report':

            modal(

                'Resolve report',

                '<p>Mark this demo report as resolved?</p>',

                () => {

                    state.reports.splice(Number(v), 1);

                    save();

                    render();

                    toast('Report resolved');

                },

                'Confirm'

            );

            break;


        case 'admin-delete':

            modal(

                'Remove recipe',

                '<p>Remove this recipe from the demo catalog?</p>',

                () => removeRecipe(id),

                'Remove'

            );

            break;

    }

});


// ==================== FORM SUBMISSION ====================

document.addEventListener('submit', ev => {

    const f = ev.target;

    if (f.id === 'modal-form') return;

    ev.preventDefault();

    const data = new FormData(f);


    // Demo authentication

    if (f.id === 'auth-form') {

        state.profile.email = String(data.get('email'));

        if (data.get('name')) {

            state.profile.name = String(data.get('name'));

        }

        save();

        go('discover');

        toast('Demo session started');

    }


    // Recipe filters

    if (f.id === 'filter-form') {

        captureFilters();

        ui.filtersApplied = true;

        render();

    }


    // User profile

    if (f.id === 'profile-form') {

        captureProfile();

        save();

        toast('Profile saved');

    }


    // Recipe ratings and reviews

    if (f.id === 'review-form') {

        if (!ui.stars) {

            toast('Choose a rating first');

            return;

        }

        const r = getRecipe(route().split('/')[1]);

        r.reviews ??= [];

        r.reviews.push({

            name: state.profile.name || 'You',

            rating: ui.stars,

            text: String(data.get('review')).trim()

        });

        r.reviewCount = (r.reviewCount || 0) + 1;

        ui.stars = 0;

        save();

        render();

        toast('Review posted');

    }


    // Create or edit recipe

    if (f.id === 'create-form') {

        captureDraft();

        const d = ui.draft;

        const summary = d.summary.split('·')
            .map(x => x.trim());

        const time = parseInt(summary[0]) || 30;

        const servings = parseInt(summary[1]) || 4;

        const difficulty = summary[2] || 'Easy';

        const [calories, protein, carbs, fat] =

            d.nutrition.split('·').map(x =>

                x.trim() === ''

                    ? null

                    : Number.parseFloat(x)

            );

        const ingredients = d.ingredients

            .filter(x => x.trim())

            .map(x => {

                const parts = x.split('·')
                    .map(v => v.trim());

                const qty = Number.parseFloat(parts[0]);

                return parts.length === 3 &&
                    Number.isFinite(qty)

                    ? {

                        qty,

                        unit: parts[1],

                        name: parts[2],

                        group: 'Dairy & Others'

                    }

                    : {

                        name: x,

                        qty: null,

                        unit: '',

                        group: 'Dairy & Others'

                    };

            });

        const old = d.id ? getRecipe(d.id) : null;

        const recipe = {

            ...old,

            id: d.id || 'recipe-' + Date.now(),

            name: d.name.trim(),

            title: d.name.trim(),

            category: d.category,

            cuisine: d.cuisine,

            time,

            servings,

            difficulty,

            photo: d.photo,

            ingredients,

            steps: d.steps.filter(x => x.trim()),

            diets: d.diets,

            calories: Number.isFinite(calories) ? calories : null,

            protein: Number.isFinite(protein) ? protein : null,

            carbs: Number.isFinite(carbs) ? carbs : null,

            fat: Number.isFinite(fat) ? fat : null,

            fiber: old?.fiber ?? null,

            rating: old?.rating ?? 0,

            reviews: old?.reviews ?? [],

            owner: true

        };

        if (
            !recipe.name ||
            !ingredients.length ||
            !recipe.steps.length
        ) {

            toast('Add a recipe name, ingredient and step');

            return;

        }

        if (old) {

            state.recipes = state.recipes.map(x =>

                x.id === old.id ? recipe : x

            );

            state.plan = state.plan.map(day =>

                day.map(n =>

                    n === old.name ? recipe.name : n

                )

            );

        } else {

            state.recipes.push(recipe);

        }

        save();

        ui.draft = null;

        go('recipe/' + recipe.id);

        toast(old ? 'Recipe updated' : 'Recipe published');

    }

});


// ==================== LIVE SEARCH ====================

document.addEventListener('input', ev => {

    const x = ev.target;

    if (x.id === 'recipe-search') {

        ui.query = x.value;

        ui.ingredientSearch = false;

        const c = discoverCards();

        document.getElementById('desktop-results').innerHTML =
            c.desktop;

        document.getElementById('mobile-results').innerHTML =
            c.mobile;

        document.querySelector('.rec-heading').textContent =
            recommendationHeading();

    }

    if (
        route() === 'profile' &&
        x.name === 'allergies'
    ) {

        state.profile.allergies = x.value;

        save();

    }

});


// ==================== CHECKBOX AND PHOTO UPLOAD ====================

document.addEventListener('change', ev => {

    const x = ev.target;


    // Shopping checkbox

    if (x.dataset.shopGroup !== undefined) {

        state.checked[
            x.dataset.shopGroup + '|' + x.dataset.shopIndex
        ] = x.checked;

        save();

    }


    // Ingredient checklist

    if (x.dataset.ingredientCheck !== undefined) {

        ui.checkedIngredients[x.dataset.ingredientCheck] =
            x.checked;

    }


    // Reminder settings

    if (
        route() === 'profile' &&
        x.name === 'notifications'
    ) {

        state.profile.notifications = x.value;

        save();

    }


    // Recipe photo upload and preview

    if (
        x.id === 'photo-file' &&
        x.files[0]
    ) {

        captureDraft();

        const file = x.files[0];

        const draft = ui.draft;

        if (![
            'image/jpeg',
            'image/png',
            'image/webp',
            'image/gif'
        ].includes(file.type)) {

            toast('Choose a JPG, PNG, WebP or GIF image.');

            x.value = '';

            return;

        }

        if (file.size > 2 * 1024 * 1024) {

            toast('Choose an image smaller than 2 MB');

            x.value = '';

            return;

        }

        const reader = new FileReader();

        reader.onerror = () =>

            toast('Unable to read the image. Please try again.');

        reader.onload = () => {

            const image = new Image();

            image.onerror = () =>

                toast('This image cannot be opened. Please choose another.');

            image.onload = () => {

                if (ui.draft !== draft) return;

                draft.photo = String(reader.result);

                render();

            };

            image.src = String(reader.result);

        };

        reader.readAsDataURL(file);

    }

});


// ==================== IMAGE FALLBACK ====================

document.addEventListener('error', ev => {

    const img = ev.target;

    if (
        img.tagName !== 'IMG' ||
        img.dataset.fallback !== 'true'
    ) return;

    if (img.getAttribute('src') !== fallbackPhoto) {

        img.src = fallbackPhoto;

        img.alt = 'Recipe photo unavailable';

        img.closest?.(
            '.recipe-card, .mobile-card, section.stack'
        )?.querySelector(
            '.recipe-image-credit'
        )?.remove();

    } else {

        img.hidden = true;

        img.parentElement.append(

            document.createTextNode('Photo unavailable')

        );

    }

}, true);


// ==================== ROUTING ====================

window.addEventListener('hashchange', () => {

    ui.servings = null;

    ui.checkedIngredients = {};

    ui.stars = 0;

    ui.draft = null;

    render();

    window.scrollTo(0, 0);

});

window.addEventListener(
    'resize',
    updateSearchPlaceholder
);


// ==================== START APPLICATION ====================

render();
// ==================== AI IMAGE STATUS ====================

function aiImageStatusText(recipe) {

    if (recipe.imageStatus === "ready") {
        return "AI-generated food illustration";
    }

    if (recipe.imageStatus === "failed") {
        return "Image generation unavailable";
    }

    if (recipe.imageStatus === "generating") {
        return "AI image is generating...";
    }

    return "Image generation queued...";
}

// Preserve existing image credits

const originalRecipeImageCredit = recipeImageCredit;

recipeImageCredit = function (recipe) {

    if (

        recipe.generated &&

        !recipe.imageJobId &&

        !recipe.photo

    ) {

        return `
            <small class="muted">
                No confirmed image for this dish
            </small>
        `;

    }

    if (recipe.imageJobId) {

        return `
            <small class="muted"
                data-ai-image-id="${e(recipe.id)}">

                ${e(aiImageStatusText(recipe))}

            </small>
        `;
    }

    return originalRecipeImageCredit(recipe);

};

// ==================== UPDATE RECIPE IMAGE ====================

function updateGeneratedImageElements(recipe) {

    // Update desktop, mobile and favorite recipe cards

    document
        .querySelectorAll('a[href^="#/recipe/"] img')
        .forEach(img => {

            const link = img.closest("a");

            if (
                link &&
                link.getAttribute("href") ===
                    "#/recipe/" + recipe.id &&
                recipe.photo
            ) {

                img.src = recipe.photo;

                img.alt = "AI-generated illustration of " +
                    recipe.name;

            }

        });

    // Update recipe details page

    if (
        route() === "recipe/" + recipe.id &&
        recipe.photo
    ) {

        const detailImage = document.querySelector(
            ".photo.detail img"
        );

        if (detailImage) {

            detailImage.src = recipe.photo;

            detailImage.alt =
                "AI-generated illustration of " + recipe.name;

        }

    }

    // Update image generation status

    document
        .querySelectorAll("[data-ai-image-id]")
        .forEach(element => {

            if (
                element.dataset.aiImageId === recipe.id
            ) {

                element.textContent =
                    aiImageStatusText(recipe);

            }

        });

}

// ==================== CHECK IMAGE GENERATION ====================

let checkingGeneratedImages = false;

async function checkGeneratedImages() {

    if (checkingGeneratedImages) return;

    const pendingRecipes = state.recipes.filter(recipe =>

        recipe.imageJobId &&

        (
            recipe.imageStatus === "pending" ||

            recipe.imageStatus === "generating"
        )

    );

    if (pendingRecipes.length === 0) {
        return;
    }

    checkingGeneratedImages = true;

    let changed = false;

    try {

        await Promise.all(

            pendingRecipes.map(async recipe => {

                try {

                    const response = await fetch(

                        "/api/recipe-image/" +

                        encodeURIComponent(recipe.imageJobId),

                        {
                            cache: "no-store"
                        }

                    );

                    if (!response.ok) return;

                    const data = await response.json();

                    // Image successfully generated

                    if (

                        data.status === "ready" &&

                        typeof data.photo === "string" &&

                        data.photo.startsWith(

                            "/generated-images/" +

                            recipe.imageJobId +

                            "."

                        ) &&

                        /^\/generated-images\/[a-f0-9]{32}\.(jpg|png|webp)$/
                            .test(data.photo)

                    ) {

                        recipe.photo = data.photo;

                        recipe.imageStatus = "ready";

                        recipe.imageProvider = "Pollinations AI";

                        recipe.imageCredit = null;

                        changed = true;

                        updateGeneratedImageElements(recipe);

                    } else if (

                        data.status === "failed"

                    ) {

                        recipe.imageStatus = "failed";

                        changed = true;

                        updateGeneratedImageElements(recipe);

                    } else if (

                        data.status === "generating" &&

                        recipe.imageStatus !== "generating"

                    ) {

                        recipe.imageStatus = "generating";

                        changed = true;

                        updateGeneratedImageElements(recipe);

                    }

                } catch (error) {

                    console.error(

                        "Image status check failed:",

                        error.message

                    );

                }

            })

        );

        if (changed) {

            save();

        }

    } finally {

        checkingGeneratedImages = false;

    }

}

// Check image generation status every 5 seconds

setInterval(checkGeneratedImages, 5000);

// Check any previously queued images

checkGeneratedImages();

// Refresh existing UI

render();
