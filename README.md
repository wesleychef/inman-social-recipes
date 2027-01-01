# Inman Social Recipes

Recipes, food costing, inventory and ordering for Inman Social in Cleveland, Tennessee.

This repository holds the app only. Recipes, prices and inventory counts live in a private database and are never stored here.

## Put it on Vercel

1. In Vercel, choose **Add New, Project** and import this repository.
2. Under **Environment Variables**, add `SETUP_CODE` with a private code of 8 or more characters. Deploy.
3. In the project, open **Storage**, create a **Neon Postgres** database and connect it to the project. This adds `DATABASE_URL`.
4. Redeploy, open the site and create the owner login with the setup code.
5. Go to **Logins, Copy or load data** and load your Inman Social file.

## Logins

| Type | Can do |
| --- | --- |
| Owner | Everything, plus logins, restore points, unlocking closed inventories and emptying the trash |
| Manager | Change recipes, prices and orders, count and close inventories |
| Cook | Search and scale recipes. No prices |

The server checks these limits on every request.

## Files

- `public/` the app. `web.js` handles sign-in and live data
- `api/index.js` the server
- `prices/` price updates from the morning invoice check, and ingredient picks the owner gave in chat. They are locked, and only the website can open them. `seal.js` makes one
- `dev.js` runs it on your own computer: `DATABASE_URL=... SETUP_CODE=... npm run dev`
- `SPEC.md` how the app works, in plain English. Read it before changing anything
