# Inman Social Recipes

Recipes, food cost, nutrition, inventory and ordering for a restaurant kitchen. Built with Next.js, React, Tailwind, shadcn/ui and Postgres.

This folder stands on its own. It doesn't use or change any file outside `web/`, and it has its own dependencies, settings and database. The app in the rest of this repository is separate and has its own README.

## Getting started

You need Node 22 or newer, and either Docker or your own Postgres.

```bash
cd web
npm install
cp .env.example .env
npm run db:start        # starts Postgres in Docker
npm run db:setup        # creates the tables, loads nutrition and yields
npm run db:seed:demo    # optional: an invented kitchen to try things with
npm run dev             # http://localhost:3000
```

**Using your own Postgres?** Skip `db:start`, create a database, and set `DATABASE_URL` in `.env`.

## Everyday commands

| Command                          | What it does                                                         |
| -------------------------------- | -------------------------------------------------------------------- |
| `npm run dev`                    | Runs the app and reloads as you edit                                 |
| `npm run check`                  | Formatting, lint, types and tests. Run it before every commit        |
| `npm test`                       | Tests only. They use `TEST_DATABASE_URL`, which is emptied each time |
| `npm run format`                 | Fixes formatting                                                     |
| `npm run db:generate`            | Writes a migration after you change `schema.ts`                      |
| `npm run db:migrate`             | Applies migrations                                                   |
| `npm run db:studio`              | Opens a browser view of the database                                 |
| `npm run db:import -- file.json` | Brings a kitchen over from the original app                          |

## How the code is organized

```
src/
  app/          Pages. Each one loads data and hands it to a feature.
  features/     One folder per part of the app: its screens, form rules and actions.
  domain/       The kitchen maths. Plain functions, no React and no database.
  server/       Every database query, plus who may edit.
  components/   Shared building blocks. ui/ is shadcn, shared/ is ours.
  hooks/, lib/  Small helpers used across features.
database/       Migrations, reference figures and the demo kitchen.
scripts/        Seeding and importing.
tests/          unit/ covers domain/. integration/ runs actions against Postgres.
```

The rule that keeps it easy to follow: **`domain/` never imports from the rest of the app, and every database query lives in `server/`.** (`domain/` does read `config.ts`, for the time zone.)

### Where to look

| To change                      | Start in                                              |
| ------------------------------ | ----------------------------------------------------- |
| How a recipe is costed         | `domain/recipe-costing.ts`                            |
| Which supplier price is used   | `domain/products.ts`                                  |
| Unit conversions               | `domain/units.ts`                                     |
| Allergen rules                 | `domain/nutrition.ts` and `domain/guest-allergies.ts` |
| When a price alert fires       | `domain/price-alerts.ts`                              |
| What voice commands understand | `domain/voice/`                                       |
| Colors and fonts               | `app/globals.css`                                     |
| Tables and columns             | `server/db/schema.ts`                                 |

### What happens when someone saves

Take "Set price to $17" on a recipe:

1. The button in `menu-pricing-card.tsx` calls `run(() => setMenuPrice(...))`. The `useKitchenAction` hook shows the pending state, the message, the Undo button and any error.
2. `setMenuPrice` in `features/recipes/actions.ts` runs on the server and checks the input.
3. `runKitchenAction` in `server/kitchen-action.ts` wraps every change. It checks who may edit, keeps the day's restore point, runs everything in one transaction, and refreshes the screen.
4. `changeRecipe` in `server/repositories/recipes.ts` keeps the old version and writes the new one.

A new action only needs steps 2 and 4. The rest comes with `runKitchenAction` and `useKitchenAction`.

### Adding a field, for example "prep time" on recipes

1. Add the column in `server/db/schema.ts`, then run `npm run db:generate` and `npm run db:migrate`.
2. Add it to `Recipe` in `domain/types.ts`. TypeScript then points at each place that needs it.
3. Add its rule to `features/recipes/recipe-input.ts` and its text to `recipe-draft.ts`.
4. Add the box in `recipe-form.tsx`, and show it in `recipe-detail.tsx`.

## Bringing over data from the original Claude app

The original keeps its data in a Claude artifact's private database, so it has to be exported by the account that owns the artifact. The file needs one object per collection, with documents keyed by id:

```json
{ "products": { "id": {} }, "recipes": {}, "order": {}, "counts": {}, "trash": {}, "settings": {} }
```

Then run `npm run db:import -- kitchen-export.json`. It imports everything or nothing, and lists anything it couldn't match. Import before adding demo data. The original's own restore points aren't carried over.

## Before this goes live

- **There is no sign-in yet.** Anyone who can open the app can change it. Cook view hides prices on a shared tablet, but anyone can switch it off. Every page and action already checks `server/access.ts`, so that is the one file to change when accounts are added.
- **Trusted suppliers are set in the database.** `suppliers.is_trusted` decides whose prices can be ordered without approval. There is no screen for it, as in the original.
- **Allergens still need checking against labels.** Nutrition figures are estimates, mostly from the USDA. Don't rely on them alone for a guest with an allergy.
