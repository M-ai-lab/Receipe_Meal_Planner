'use strict';
import { auth as firebaseAuth, googleProvider } from "./firebase-config.js";

import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signInWithPopup,
    signOut,
    sendPasswordResetEmail,
    onAuthStateChanged,
    updateProfile
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

const API_BASE = "https://mealmate-backend-8bok.onrender.com";

async function apiRequest(path, method = "GET", body = null) {

    const user = firebaseAuth.currentUser;

    if (!user) {
        throw new Error("Please log in first");
    }

    const token = await user.getIdToken();

    const options = {
        method: method,
        headers: {
            "Authorization": "Bearer " + token,
            "Content-Type": "application/json"
        }
    };

    if (body !== null) {
        options.body = JSON.stringify(body);
    }

    const response = await fetch(API_BASE + path, options);

    if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(
            typeof error.detail === "string"
                ? error.detail
                : "API request failed: " + response.status
        );
    }

    return response.status === 204 ? null : await response.json();
}
async function loadRecipes() {

    const uid = firebaseAuth.currentUser.uid;

    const recipes = await apiRequest("/recipes/");

    if (firebaseAuth.currentUser?.uid !== uid) return;

    state.recipes = recipes.map(r => ({
        ...r,
        title: r.name,
        owner: r.owner_id === uid
    }));

}
async function loadUserProfile() {

    const uid = firebaseAuth.currentUser.uid;

    const profile = await apiRequest("/users/" + uid);

    state.profile.name = profile.name;
    state.profile.email = profile.email;
    state.profile.diet = profile.diets || [];
    state.profile.cuisines = profile.preferences || [];
    state.profile.allergies = (profile.allergies || []).join(", ");

    state.favorites = profile.favorites || [];

}
async function saveUserProfile() {

    const user = firebaseAuth.currentUser;
    const p = state.profile;

    await apiRequest(
        "/users/" + user.uid,
        "PUT",
        {
            name: p.name,
            email: user.email,
            diets: p.diet,
            allergies: p.allergies.split(",")
                .map(x => x.trim())
                .filter(Boolean),
            preferences: p.cuisines
        }
    );

}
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

let state = clone(defaults);

function loadUserData(userId) {

    try {

        state = {
            ...clone(defaults),
            ...JSON.parse(
                localStorage.getItem('mealmate-v1-' + userId) || '{}'
            )
        };

    } catch {

        state = clone(defaults);

    }

}

function save() {

    const user = firebaseAuth.currentUser;

    if (!user) return;

    try {

        localStorage.setItem(
            'mealmate-v1-' + user.uid,
            JSON.stringify({
    ...state,
    adminStats: undefined,
    adminUsers: undefined,
    adminCategories: undefined,
    reports: undefined
})
        );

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
    if (credit.provider === "Unsplash") {
    return `
        <small class="muted">
            Illustrative photo by
            <a href="${e(safeLink(credit.creatorUrl))}"
               target="_blank" rel="noopener noreferrer">
                ${e(credit.creator)}
            </a>
            on
            <a href="https://unsplash.com/?utm_source=mealmate&utm_medium=referral"
               target="_blank" rel="noopener noreferrer">
                Unsplash
            </a>
        </small>
    `;
}

    const source = safeLink(credit.source);

    const licenseUrl = safeLink(credit.licenseUrl);

    const license = String(credit.license || "")
        .toUpperCase();

    if (!source || !licenseUrl) {
        return "";
    }

    return `
        <small class="muted" style="font-size:11px">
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

            · ${e(credit.provider || "Openverse")}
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
    </a>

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

        <span>★ ${r.rating || 'New'}</span>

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
        if (currentAIResults()) {
        return "✨ AI Recipe Recommendations";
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
function aiSearchKey() {
    return JSON.stringify([
        firebaseAuth.currentUser?.uid,
        ui.query,
        ui.ingredients,
        ui.category,
        ui.filters,
        ui.filtersApplied,
        state.profile.diet,
        state.profile.cuisines,
        state.profile.allergies
    ]);
}

function currentAIResults() {
    return ui.aiResults?.key === aiSearchKey()
        ? ui.aiResults
        : null;
}

async function generateAIRecipes() {

    if (!ui.ingredients.length) {
        toast("Please add ingredients");
        return;
    }

    if (ui.aiLoading) {
        toast("Generating recipes. Please wait...");
        return;
    }

    ui.aiLoading = true;
    const key = aiSearchKey();

    toast("Generating AI recipes...");

    try {

        const data = await apiRequest(
            "/api/generate-recipes",
            "POST",
            {
                query: ui.query,
                ingredients: ui.ingredients,
                preferences: [
                    ...state.profile.diet,
                    ...state.profile.cuisines
                ],
                allergies: state.profile.allergies
                    .split(",")
                    .map(x => x.trim())
                    .filter(Boolean)
            }
        );

        if (!Array.isArray(data.recipes)) {
            throw new Error("Invalid AI response");
        }

        if (key !== aiSearchKey()) return;

        ui.aiResults = {
            key,
            recipes: data.recipes,
            note: data.note || ""
        };

        if (route() === "discover") {
            render();
            toast(`${data.recipes.length} recipes found`);
        }

    } catch (error) {
        toast(error.message);
    } finally {
        ui.aiLoading = false;
    }
}

function aiRecipeCards(result) {

    const cards = result.recipes.map((r, i) => `

        <article class="card recipe-card">

            <a href="#/ai-recipe/${i}">
                ${photo(r.name, "", r.photo || fallbackPhoto)}
            </a>

            ${recipeImageCredit(r)}

            <h3>
                <a href="#/ai-recipe/${i}">
                    ${e(r.name)}
                </a>
            </h3>

            <p class="muted">
                ${e(r.time)} min · ${e(r.difficulty)}
                · ${e(r.nutrition?.calories ?? "Unknown")} kcal
            </p>

            <a class="btn primary full"
               href="#/ai-recipe/${i}">
                View Recipe
            </a>

        </article>

    `).join("");

    const content = cards || `
        <div class="empty">
            ${e(result.note || "No suitable recipes found")}
        </div>
    `;

    return {
        desktop: content,
        mobile: content
    };
}

function aiRecipeDetail(index) {

    const result = currentAIResults();
    const r = result?.recipes[index];

    if (!r) {
        return page(`
            <p>Recommendation unavailable.</p>
            <a href="#/discover">Back to Discover</a>
        `);
    }

    const n = r.nutrition || {};

    return page(`

        <a href="#/discover">← Back to Discover</a>

        ${head(
            r.name,
            `${r.time} min · ${r.servings} servings · ${r.difficulty}`
        )}

        <div class="grid details-grid">

            <section class="stack">

                ${photo(r.name, "detail", r.photo || fallbackPhoto)}
                ${recipeImageCredit(r)}

                <article class="card">

                    <h3>About this recipe</h3>
                    <p>${e(r.description)}</p>

                    <h3>Preparation steps</h3>

                    <ol>
                        ${(r.steps || []).map(s =>
                            `<li>${e(s)}</li>`
                        ).join("")}
                    </ol>

                </article>

            </section>

            <section class="stack">

                <article class="card">
                    <h3>Ingredients</h3>

                    <ul>
                        ${(r.ingredients || []).map(i =>
                            `<li>${e(i)}</li>`
                        ).join("")}
                    </ul>

                </article>

                <article class="card">
                    <h3>Estimated nutrition per serving</h3>

                    <p>Calories: ${e(n.calories ?? "Unknown")} kcal</p>
                    <p>Protein: ${e(n.protein ?? "Unknown")} g</p>
                    <p>Carbohydrates: ${e(n.carbs ?? "Unknown")} g</p>
                    <p>Fat: ${e(n.fat ?? "Unknown")} g</p>
                    <p>Fiber: ${e(n.fiber ?? "Unknown")} g</p>

                </article>

                <p class="muted">${e(result.note)}</p>

                <p class="muted">
                    AI-generated recipe. Nutrition values are
                    estimates. Check ingredients and allergens
                    before cooking.
                </p>

            </section>

        </div>

    `);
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
        const ai = currentAIResults();

    if (ai) {
        return aiRecipeCards(ai);
    }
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

        · ★ ${r.rating}
    </p>

    <a href="#/recipe/${e(r.id)}">
        ${photo(r.name, '', recipePhoto(r))}
    </a>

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

                ${button('Find recipes', 'ingredient-search', true, true)}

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
    · ${r.time} min · ${r.difficulty} · ${r.diets.join(', ')}`
)}

<div class="grid details-grid">

    <section class="stack">

        ${photo(r.name, 'detail', recipePhoto(r))}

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
    const days = weekDates();

    const shown = ui.dayMode

        ? [ui.dayIndex]

        : days.map((_, i) => i);

    const count = state.changedPlan

        ? state.plan.flat().filter(Boolean).length

        : 21;

    return page(`

${head('Meal calendar', 'Current week')}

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
    <p>Calories: ${state.foodIntake?.total_nutrition?.calories ?? '—'} kcal</p>
    <p>Protein: ${state.foodIntake?.total_nutrition?.protein ?? '—'} g</p>
    <p>Carbs: ${state.foodIntake?.total_nutrition?.carbs ?? '—'} g</p>
    <p>Fat: ${state.foodIntake?.total_nutrition?.fat ?? '—'} g</p>
</div>

${button('Log food', 'log-food', true, true)}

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

    const summary = d.summary.split('·').map(x => x.trim());
    const nutrition = d.nutrition.split('·').map(x => x.trim());

    const numberField = (label, name, value, min, step, required = false) =>
        field(label, name, '', value, 'number', required)
            .replace(
                'type="number"',
                `type="number" min="${min}" step="${step}"`
            );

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
                            alt="Recipe photo"
                            data-fallback="true">`
                        : '＋ Upload photo'}

                    <input type="file"
                        id="photo-file"
                        class="visually-hidden"
                        accept="image/jpeg,image/png,image/webp,image/gif">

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

                ${numberField(
                    'Preparation time (minutes)',
                    'prep-time',
                    parseInt(summary[0]) || 30,
                    1,
                    1,
                    true
                )}

                ${numberField(
                    'Number of servings',
                    'servings',
                    parseInt(summary[1]) || 4,
                    1,
                    1,
                    true
                )}

                ${select(
                    'Difficulty',
                    'difficulty',
                    ['Easy', 'Medium', 'Hard'],
                    summary[2] || 'Easy'
                )}

            </div>

        </article>

        <article class="card">

            <h3>Ingredients &amp; steps</h3>

            <div class="form-stack">

                ${d.ingredients.map((v, i) => {

                    const parts = v.split('·').map(x => x.trim());

                    const qty = parts.length > 1 ? parts[0] : '';

                    const unit = parts.length === 3
                        ? parts[1] || 'pieces'
                        : 'pieces';

                    const name = parts.length > 1
                        ? parts[parts.length - 1]
                        : parts[0];

                    const units = [...new Set([
                        'pieces', 'g', 'kg', 'ml', 'l',
                        'cup', 'cups', 'tsp', 'tbsp',
                        'pinch', 'bunch', unit
                    ])];

                    return `

                        <div class="card">

                            <h3>Ingredient ${i + 1}</h3>

                            ${field(
                                'Ingredient name',
                                'ingredient-name-' + i,
                                'e.g. Rice',
                                name,
                                'text',
                                true
                            )}

                            <div class="grid two">

                                ${numberField(
                                    'Quantity',
                                    'ingredient-qty-' + i,
                                    qty,
                                    0.001,
                                    'any',
                                    true
                                )}

                                ${select(
                                    'Unit',
                                    'ingredient-unit-' + i,
                                    units,
                                    unit
                                )}

                            </div>

                        </div>

                    `;

                }).join('')}

                ${button('+ Add ingredient', 'draft-ingredient', false, true)}

                <h3>Cooking steps</h3>

                ${d.steps.map((v, i) =>
                    field(
                        'Step ' + (i + 1),
                        'step-' + i,
                        'Describe the step',
                        v,
                        'text',
                        i === 0
                    )
                ).join('')}

                ${button('+ Add step', 'draft-step', false, true)}

                <h3>Dietary preferences</h3>

                <div class="chips">

                    ${[
                        'Vegetarian',
                        'Vegan',
                        'Gluten-free'
                    ].map(x =>
                        chip(x, 'draft-diet', d.diets.includes(x))
                    ).join('')}

                </div>

                <h3>Nutrition per serving (optional)</h3>

                <div class="grid two">

                    ${numberField(
                        'Calories (kcal)',
                        'calories',
                        nutrition[0] || '',
                        0,
                        'any'
                    )}

                    ${numberField(
                        'Protein (g)',
                        'protein',
                        nutrition[1] || '',
                        0,
                        'any'
                    )}

                    ${numberField(
                        'Carbohydrates (g)',
                        'carbs',
                        nutrition[2] || '',
                        0,
                        'any'
                    )}

                    ${numberField(
                        'Fat (g)',
                        'fat',
                        nutrition[3] || '',
                        0,
                        'any'
                    )}

                </div>

                <button type="submit" class="btn primary full">
                    ${r ? 'Save recipe' : 'Publish recipe'}
                </button>

            </div>

        </article>

    </form>

    `);

}


// ==================== ADMIN DASHBOARD ====================

async function loadAdminData() {
    try {
        state.adminStats = await apiRequest("/admin/dashboard");
        state.adminUsers = await apiRequest("/admin/users");
        state.adminCategories = await apiRequest("/admin/categories");
        state.reports = await apiRequest("/admin/reports");

        render();

    } catch (error) {
        toast(error.message);
    }
}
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

    contents = button('Add category', 'add-category', true) +

        (state.adminCategories || []).map(c => `
            <p>
                ${e(c.name)}
                ${button('Edit', 'edit-category', false, false,
                    `data-id="${e(c.id)}"`)}
                ${button('Delete', 'delete-category', false, false,
                    `data-id="${e(c.id)}"`)}
            </p>
        `).join('');

} else {

    contents = (state.adminUsers || []).map(u => `
        <p>
            ${e(u.name)} — ${e(u.email)}

            ${u.id !== firebaseAuth.currentUser.uid
                ? button('Delete profile', 'delete-user', false, false,
                    `data-id="${e(u.id)}"`)
                : ''}
        </p>
    `).join('');

}
return `

<main class="page admin-page">

    ${head(
        'Admin dashboard',
        'Manage users, recipes, categories and reports'
    )}

    <div class="grid four admin-stats">

        ${[
            ['Users', state.adminUsers?.length ?? 0],
            ['Recipes', state.recipes.length],
            ['Categories', state.adminCategories?.length ?? 0],
            ['Open reports', (state.reports || []).filter(
                r => r.status === 'open'
            ).length]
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

    if (!firebaseAuth.currentUser && p !== 'login') {

        go('login');

        return;

    }

    if (firebaseAuth.currentUser && p === 'login') {

        go('discover');

        return;

    }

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

if (!state.adminStats) {
    loadAdminData();
}

    } else if (p.startsWith('ai-recipe/')) {

    app.innerHTML = aiRecipeDetail(
        Number(p.split('/')[1])
    );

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

function weekDates() {
    const today = new Date();
    today.setDate(today.getDate() - (today.getDay() + 6) % 7);

    return Array.from({length: 7}, (_, i) => {
        const d = new Date(today);
        d.setDate(d.getDate() + i);
        return d.toLocaleDateString("en-CA");
    });
}

async function loadMealPlan() {
    const uid = firebaseAuth.currentUser.uid;
    const dates = weekDates();

    state.mealEntries = await apiRequest(
        "/meal-plans/" + uid +
        "?start_date=" + dates[0] +
        "&end_date=" + dates[6]
    );

    state.plan = Array.from(
        {length: 7}, () => ["", "", "", ""]
    );

    for (const m of state.mealEntries) {
        const day = dates.indexOf(m.date);
        const slot = meals.indexOf(m.meal_type);
        const recipe = getRecipe(m.recipe_id);

        if (day >= 0 && slot >= 0 && recipe) {
            state.plan[day][slot] = recipe.name;
        }
    }

    state.changedPlan = true;
}

function mealSelector(day = 0, slot = 1, recipeName = "") {
    const dates = weekDates();

    modal(
        "Add to meal plan",
        select("Day", "day", days, days[day]) +
        select("Meal", "meal", meals, meals[slot]) +
        select(
            "Recipe",
            "recipe",
            ["+ Add", ...state.recipes.map(r => r.name)],
            recipeName || state.plan[day][slot] || "+ Add"
        ) +
        field("Servings", "servings", "", "1", "number"),

        async f => {
            try {
                const uid = firebaseAuth.currentUser.uid;
                const date = dates[days.indexOf(f.get("day"))];
                const meal = f.get("meal");

                const recipe = state.recipes.find(
                    r => r.name === f.get("recipe")
                );

                const old = state.mealEntries.find(
                    m => m.date === date && m.meal_type === meal
                );

                const path = "/meal-plans/" + uid;

                if (recipe) {
                    await apiRequest(
                        old ? path + "/" + old.id : path,
                        old ? "PUT" : "POST",
                        {
                            date: date,
                            meal_type: meal,
                            recipe_id: recipe.id,
                            servings: Number(f.get("servings"))
                        }
                    );
                } else if (old) {
                    await apiRequest(
                        path + "/" + old.id,
                        "DELETE"
                    );
                }

                await loadMealPlan();
                render();
                toast("Meal plan saved");

            } catch (error) {
                toast(error.message);
            }
        }
    );
}

async function generateShopping() {
    try {
        const uid = firebaseAuth.currentUser.uid;
        const dates = weekDates();

        const data = await apiRequest(
            "/meal-plans/" + uid + "/shopping-list" +
            "?start_date=" + dates[0] +
            "&end_date=" + dates[6]
        );

        state.shopping = {
            "Vegetables": [],
            "Grains & Pulses": [],
            "Dairy & Others": []
        };

        const items = data.shopping_list || data;

        for (const item of items) {
            const group = item.group || "Dairy & Others";

            if (!state.shopping[group]) {
                state.shopping[group] = [];
            }

            state.shopping[group].push(
                item.name + " — " +
                item.qty + " " + item.unit
            );
        }

        state.checked = {};
        save();
        go("shopping");
        toast("Shopping list generated");

    } catch (error) {
        toast(error.message);
    }
}

// ==================== RECIPE DELETION ====================

async function removeRecipe(id) {

    try {

        const uid = firebaseAuth.currentUser.uid;

        await apiRequest(
            "/recipes/" + id,
            "DELETE"
        );

        if (firebaseAuth.currentUser?.uid !== uid) return;

        await loadRecipes();

        state.favorites = state.favorites.filter(x => x !== id);

        save();

        go(route() === 'admin' ? 'admin' : 'discover');

        toast('Recipe removed');

    } catch (error) {

        toast(error.message);

    }

}


// ==================== FORM MANAGEMENT ====================

function captureDraft() {

    const form = document.getElementById('create-form');

    if (!form || !ui.draft) return;

    const f = new FormData(form);

    const d = ui.draft;

    d.name = String(f.get('name') || '');
    d.category = String(f.get('category') || '');
    d.cuisine = String(f.get('cuisine') || '');

    d.summary = [
        f.get('prep-time'),
        f.get('servings'),
        f.get('difficulty')
    ].join(' · ');

    d.ingredients = d.ingredients.map((_, i) => [

        f.get('ingredient-qty-' + i),
        f.get('ingredient-unit-' + i),
        f.get('ingredient-name-' + i)

    ].join(' · '));

    d.steps = d.steps.map(
        (_, i) => String(f.get('step-' + i) || '')
    );

    d.nutrition = [
        f.get('calories'),
        f.get('protein'),
        f.get('carbs'),
        f.get('fat')
    ].join(' · ');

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

async function loadReminders() {
    const uid = firebaseAuth.currentUser.uid;
    const data = await apiRequest("/reminders/" + uid);

    state.reminders = data.map(r => ({
        id: r.id,
        meal: r.meal_type,
        time: r.time,
        on: r.enabled
    }));
}

function showReminders() {
    modal(
        "Meal reminders",

        select("Meal", "meal", meals, "Breakfast") +
        field("Time", "time", "", "08:00", "time") +
        select("Status", "status", ["On", "Off"], "On"),

        async f => {
            try {
                const uid = firebaseAuth.currentUser.uid;
                const meal = f.get("meal");

                const old = state.reminders.find(
                    r => r.meal === meal
                );

                const path = "/reminders/" + uid;

                await apiRequest(
                    old ? path + "/" + old.id : path,
                    old ? "PUT" : "POST",
                    {
                        meal_type: meal,
                        time: f.get("time"),
                        enabled: f.get("status") === "On"
                    }
                );

                await loadReminders();
                render();
                toast("Reminder saved");

            } catch (error) {
                toast(error.message);
            }
        }
    );
}

async function loadFoodLogs() {
    const uid = firebaseAuth.currentUser.uid;
    const date = new Date().toLocaleDateString("en-CA");

    state.foodIntake = await apiRequest(
        "/food-logs/" + uid + "?date=" + date
    );
}

function logFood() {
    modal(
        "Log food",

        select(
            "Recipe",
            "recipe",
            state.recipes.map(r => r.name),
            state.recipes[0]?.name
        ) +
        select("Meal", "meal", meals, "Lunch") +
        field("Servings", "servings", "", "1", "number"),

        async f => {
            try {
                const uid = firebaseAuth.currentUser.uid;

                const recipe = state.recipes.find(
                    r => r.name === f.get("recipe")
                );

                await apiRequest(
                    "/food-logs/" + uid,
                    "POST",
                    {
                        recipe_id: recipe.id,
                        date: new Date().toLocaleDateString("en-CA"),
                        meal_type: f.get("meal"),
                        servings: Number(f.get("servings"))
                    }
                );

                await loadFoodLogs();
                render();
                toast("Food logged successfully");

            } catch (error) {
                toast(error.message);
            }
        }
    );
}

// ==================== CLICK EVENT HANDLERS ====================

document.addEventListener('click', async ev => {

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

    const email = document.querySelector(
        '#auth-form input[name="email"]'
    ).value.trim();

    if (!email) {

        toast('Please enter your email address');

        break;

    }

    try {

        await sendPasswordResetEmail(firebaseAuth, email);

        toast('Password reset email sent');

    } catch (error) {

        toast(error.message);

    }

    break;

        case 'google':

    try {

        const result = await signInWithPopup(
            firebaseAuth, googleProvider
        );

        state.profile.name = result.user.displayName || '';
        state.profile.email = result.user.email;

        go('discover');

        toast('Google login successful');

    } catch (error) {

        toast(error.message);

    }

    break;

        case 'menu':
            case 'logout':

    try {

        await signOut(firebaseAuth);

        if (dialog.open) {
            dialog.close();
        }

        go('login');

        toast('Logged out successfully');

    } catch (error) {

        toast(error.message);

    }

    break;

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

                    <button type="button"
    class="text-button"
    data-action="logout">

    Log out

</button>

                </div>`,

                () => {},

                'Close'

            );

            break;


        case 'close-modal':

            dialog.close();

            break;
        case 'log-food':
            logFood();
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

                    }

                    render();

                }

            );

            break;


        case 'remove-ingredient':

            ui.ingredients = ui.ingredients.filter(x => x !== v);

            render();

            break;


        // Run AI recommendation engine

        case 'ingredient-search':

    generateAIRecipes();

    break;


        case 'favorite': {

    try {

        const uid = firebaseAuth.currentUser.uid;

        const isFavorite = state.favorites.includes(id);

        await apiRequest(
            "/users/" + uid + "/favorites/" + id,
            isFavorite ? "DELETE" : "POST"
        );

        if (firebaseAuth.currentUser?.uid !== uid) {
            break;
        }

        state.favorites = toggle(state.favorites, id);

        save();
        render();

        toast(
            isFavorite
                ? 'Removed from favorites'
                : 'Saved to favorites'
        );

    } catch (error) {

        toast(error.message);

    }

    break;
}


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
        case 'add-category':
case 'edit-category':

    modal(
        "Category",
        field(
            "Category name",
            "name",
            "Enter category",
            state.adminCategories?.find(c => c.id === id)?.name || ""
        ),

        async f => {
            try {
                await apiRequest(
                    a === 'edit-category'
                        ? "/admin/categories/" + id
                        : "/admin/categories",
                    a === 'edit-category' ? "PUT" : "POST",
                    {name: f.get("name")}
                );

                await loadAdminData();
                toast("Category saved");

            } catch (error) {
                toast(error.message);
            }
        }
    );

    break;

case 'delete-category':
case 'delete-user':

    modal(
        "Confirm deletion",
        "<p>Are you sure you want to delete this database record?</p>",

        async () => {
            try {
                await apiRequest(
                    a === 'delete-category'
                        ? "/admin/categories/" + id
                        : "/admin/users/" + id,
                    "DELETE"
                );

                await loadAdminData();
                toast("Deleted successfully");

            } catch (error) {
                toast(error.message);
            }
        },

        "Delete"
    );

    break;

        case 'resolve-report':

    modal(
        'Resolve report',
        '<p>Mark this report as resolved?</p>',

        async () => {
            try {
                const report = state.reports[Number(v)];

                await apiRequest(
                    "/admin/reports/" + report.id + "/resolve",
                    "PUT"
                );

                await loadAdminData();
                toast("Report resolved");

            } catch (error) {
                toast(error.message);
            }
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

document.addEventListener('submit', async ev => {

    const f = ev.target;

    if (f.id === 'modal-form') return;

    ev.preventDefault();

    const data = new FormData(f);


    // Demo authentication

    // Firebase authentication

if (f.id === 'auth-form') {

    const email = String(data.get('email')).trim();
    const password = String(data.get('password'));
    const name = String(data.get('name') || '').trim();

    try {

        let result;

        if (ui.auth === 'Register') {

            result = await createUserWithEmailAndPassword(
                firebaseAuth, email, password
            );

            await updateProfile(result.user, {
                displayName: name
            });

            toast('Registration successful');

        } else {

            result = await signInWithEmailAndPassword(
                firebaseAuth, email, password
            );

            toast('Login successful');

        }

        state.profile.name = result.user.displayName || '';
        state.profile.email = result.user.email;

        go('discover');

    } catch (error) {

        toast(error.message);

    }

    return;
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

    try {

        await saveUserProfile();

        state.profile.email = firebaseAuth.currentUser.email;

        save();
        render();

        toast('Profile saved successfully');

    } catch (error) {

        toast(error.message);

    }

}


    // Recipe ratings and reviews

    if (f.id === 'review-form') {

    if (!ui.stars) {
        toast('Choose a rating first');
        return;
    }

    const r = getRecipe(route().split('/')[1]);

    try {

        const uid = firebaseAuth.currentUser.uid;

        await apiRequest(
            "/recipes/" + r.id + "/reviews",
            "POST",
            {
                user_id: uid,
                rating: ui.stars,
                text: String(data.get('review')).trim()
            }
        );

        if (firebaseAuth.currentUser?.uid !== uid) return;

        await loadRecipes();

        ui.stars = 0;

        save();
        render();

        toast('Review posted successfully');

    } catch (error) {

        toast(error.message);

    }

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

        if (ingredients.some(i => !Number.isFinite(i.qty) || i.qty <= 0)) {
    toast('Enter a valid quantity for every ingredient');
    return;
}

try {

    const uid = firebaseAuth.currentUser.uid;

    const result = await apiRequest(
        old ? "/recipes/" + old.id : "/recipes/",
        old ? "PUT" : "POST",
        recipe
    );

    if (firebaseAuth.currentUser?.uid !== uid) return;

    await loadRecipes();

    save();

    ui.draft = null;

    go('recipe/' + (old ? old.id : result.id));

    toast(old ? 'Recipe updated' : 'Recipe published');

} catch (error) {

    toast(error.message);

}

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

onAuthStateChanged(firebaseAuth, async user => {

    if (user) {

        loadUserData(user.uid);

        state.profile.name = user.displayName || '';
        state.profile.email = user.email || '';

        try {

            const token = await user.getIdToken();

            const response = await fetch(
                "https://mealmate-backend-8bok.onrender.com/auth/sync",
                {
                    method: "POST",
                    headers: {
                        Authorization: "Bearer " + token
                    }
                }
            );

            if (!response.ok) {
                throw new Error("Profile sync failed");
            }

            console.log("User synced with MongoDB");
            await loadRecipes();
            await loadUserProfile();
            await loadMealPlan();
            await loadReminders();
            await loadFoodLogs();

        } catch (error) {

            console.error("User sync failed:", error);

        }

        if (firebaseAuth.currentUser?.uid !== user.uid) {
            return;
        }

        if (route() === 'login') {
            go('discover');
        } else {
            render();
        }

    } else {

        state = clone(defaults);

        go('login');

    }

});
