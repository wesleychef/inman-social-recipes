# How the app works

A plain-English description of Inman Social Recipes, for anyone (or any AI) changing it. Read this first. If a change makes something here untrue, update this file too.

## Who it's for

A restaurant kitchen, mostly on phones. Managers cost recipes, count inventory and order. Cooks look up and scale recipes.

## The pieces

- **Product**: something the restaurant stocks. Has a category, a stock unit and one or more supplier prices, each with a pack size.
- **Recipe**: either an **Inman recipe** (a finished plate with a menu price) or a **sub recipe** (a batch, such as a sauce). Each ingredient is a product, a sub recipe, an item priced for that recipe only, or plain text such as water.
- **Order line**: how many packs of a product to buy.
- **Inventory**: a dated count, which is open, closed, unlocked or canceled.

## What each tab does

- **Recipes**: search, scale and edit recipes. Shows cost, food cost % and a recommended menu price based on a target food cost.
- **Nutrition**: nutrition and the 9 common allergens for every recipe, plus a guest allergy check for dishes on the menu.
- **Inventory**: count by typing or by voice, and look back at past inventories.
- **Order guide**: every inventory item in inventory order, with a par and a blank order box. Starts blank each day. Extras can be written in. A submitted order is kept in Past orders with that day's prices. Nothing is suggested and nothing is sent to suppliers. Price changes show in a ticker.

## Rules that must not break

1. **Never guess a match.** An ingredient links by itself only when the name is exact and matches one item. Anything close is asked about. Basil is not basil oil.
2. **Costs use the cheapest approved supplier.** If none is approved, the cheapest price is used and the order guide marks it "Not approved". The order total includes approved suppliers only.
3. **Recipe amounts are after trimming.** The yield % works out how much to buy: 1 lb needed at a 50% yield means buying 2 lb.
4. **Missing prices are never hidden.** A cost with a missing price shows a "+", because the real cost is higher. Recipes shows a **Needs prices** button that lists every ingredient not matched to inventory. Each answer fixes every recipe that uses that name.
5. **Closed inventories are locked.** They keep the counts and prices from the day they closed. New prices never change them. Only the owner should unlock one, or give permission to. On the website the server enforces this. In the Claude version the app doesn't check who is asking, so whoever makes a change has to respect it.
6. **House-made prep is counted, never ordered.**
7. **Only one inventory is open at a time**, and no two share a date (canceled ones don't count).
8. **Allergy answers lean safe.** A dish is "Can eat" only if every ingredient is known and clear. Anything uncertain goes under "Check first".
9. **Nothing is lost by accident.** Deleted recipes and older versions stay in the trash for 90 days. A full restore point is saved each day the app is used and kept for 30 days.

## Price alerts

By default, the app flags a price change of 5% or more, or 2% on expensive items. Expensive means a pack costing $100 or more, or meat or seafood at $10 a pound or more. The owner can change these limits.

## Invoice prices

Each morning, new supplier invoices are read and price changes are locked into `prices/updates.json`. The website opens them and changes a price only when the item, supplier, item number and pack size all match, the invoice is newer, and the price moved 40% or less. Anything else is skipped and listed under **Logins, Who changed what**. It can never change inventories or logins.

The owner can also say in chat which item an ingredient is. That pick is locked the same way, and the website links that ingredient to that item in that recipe. It can only link to an item already in the inventory. It can't change amounts, units, notes or steps, delete anything, or touch inventories or logins. Each one is listed under **Logins, Who changed what**.

## Look and feel

Light theme, simple iPhone style, small type, uncluttered. Both US and metric units work.

## Known limits

- **Cook view is a preview, not a login.** It hides costs and editing, but anyone can tap back to the manager view.
- The app only loads its data when opened as its Claude artifact.
- Nutrition figures are estimates. A new or renamed product shows none until its own figures are added to `nutrition.json`.

## Asking for a change

Say who it's for, what they should be able to do, a real example with the right answer, and what must not change.
