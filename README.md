# MealMate — Recipe & Meal Planner Frontend

Frontend implementation based on your 9-page **Recipe & Meal Planner UI** Figma PDF.

## Run locally (Windows / VS Code)

1. Extract the ZIP into a folder.
2. Open the `MealMate-Frontend` folder in VS Code.
3. Open the VS Code terminal in that folder and run:

   ```powershell
   python -m http.server 5500
   ```

4. Open **http://localhost:5500** in Chrome. The initial page is the login screen.
5. Enter any valid-format email and a password to start a **demo** session, or navigate directly to **http://localhost:5500/#/discover**.

No npm installation or external API key is needed. You may alternatively use VS Code Live Server. The project loads its bundled Inter fonts locally.

## Files

- `index.html` — main document, application mount point, dialog and notification elements
- `styles.css` — Figma palette, typography, components, desktop grid layouts, mobile frame and responsive rules
- `data.js` — initial recipes, meal plan, shopping list and reports matching the design
- `app.js` — screen rendering, routing, form interactions, local demo state
- `assets/` — local Inter typefaces, font license and locally bundled WebP food images
- `tests/frontend.test.cjs` — dependency-free markup/state smoke tests (run `node tests/frontend.test.cjs`)

## Routes / reference screens

| Figma page | Route |
|---|---|
| 1. Login and registration | `/#/login` |
| 2. Discover | `/#/discover` |
| 3. Recipe details | `/#/recipe/veg-pulao` |
| 4. Meal calendar | `/#/planner` |
| 5. Shopping list | `/#/shopping` |
| 6. Profile and favorites | `/#/profile` |
| 7. Create a recipe | `/#/create` |
| 8. Admin dashboard | `/#/admin` |
| 9. Mobile discovery | `/#/discover` at 390px width |

The Favorites navigation also opens `/#/favorites`, reusing the profile's favorite recipe cards. Register, meal-slot edits, reminders, ingredient creation, and other secondary states were added in the same visual style because the PDF only shows the initial states. This image-integrated version replaces the original photo placeholders with generated illustrative food photos while retaining the original frame sizes, colors, typography and overall layout. The images are bundled as WebP assets in `assets/images/`; no image URLs or external service is required. The existing browser-stored recipes and user preferences are compatible with this version. User-uploaded photos overwrite the default display image for that recipe. The desktop reference width is 1440px; the mobile reference width is 390px. The original PDF uses mock data, including the calendar week of 28 Dec – 3 Jan and sample nutrition and admin counts.

## Functional frontend features

- Navigation, login/register form validation and demo logout.
- Recipe search by name, cuisine, category, ingredient and dietary tags.
- Preparation-time, difficulty, calorie and diet filter controls.
- Ingredient-based recipe matching (local rule-based scoring, not a trained model).
- Recipe detail, ingredient checklist, serving quantity scaling, ratings/reviews.
- Favorite recipe list and profile preference editing.
- Recipe create/edit/delete for user-created demo recipes and local photo uploads.
- Week/day meal plans and adding/replacing meals.
- Shopping-list generation, checking items, manual additions, text download.
- Reminder preference controls and sample admin report moderation.

Demo data and edits are saved to browser localStorage. Clear the site's local storage to reset it.

## Integration boundaries

This is the frontend, not a production full-stack application. The authentication form only starts a demo session, never stores passwords, and does not actually verify credentials. Google login, password reset, server-side authorization, actual notification delivery, real nutrition tracking, real AI inference, and user/admin management with a database must be implemented by a backend. The recommendation and admin figures, intake summary and initial calendar week are reference/demo content. The nutrition values are sample estimates, not calculated or verified dietary advice.

The source was checked with Node syntax validation and smoke tests. Pixel-level verification in a browser was not possible in the execution environment because the local Chromium executable was missing; the styles were implemented from the exported PDF's dimensions, colors and spacing. Browser/font rendering can cause small differences. Check Chrome DevTools at 1440px and 390px when reviewing.

## Image assets

All 15 demo recipes and the login/register hero have separate locally bundled generated food images. These are illustrative photographs, not photographs of the exact prepared recipe. The neutral `no-photo.webp` is used for newly created recipes without photos and if an image fails to load. The upload control remains unchanged visually, supports JPG, PNG, WebP and GIF up to 2 MB, and previews a successfully decoded image before saving it.
