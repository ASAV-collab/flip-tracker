# Flip Tracker

A super simple app for buying cars, fixing them and flipping them. It shows, in big green or red, what each car has cost you and what you made.

It runs in the browser on your **phone** and your **laptop**, works **offline**, and can be installed like an app. Your cars and numbers are saved **on your device only**. It is not linked to Copart, IAA or any auction.

## What it does

### My cars

- **Add a car I bought:** year, make, model, VIN or lot number, where you bought it (Copart, IAA, private seller...), price paid, auction/buyer fees, tow, date bought and a photo.
- **Repairs and other costs:** log parts, labor, title/registration, listing fees and anything else, one line at a time.
- **Mark it sold:** sale price and date.
- Each car shows **total invested** and **profit** (green if you made money, red if you lost money) and **days held**.
- The home screen shows **money tied up** in cars you still have, and **total profit** from cars you sold.

### Good deal? (check before you bid)

1. Type the **car** and the **price** (your max bid), and pick **Copart, IAA or private**.
2. Tap through the **quick checklist** (frame, engine, transmission, flood signs, airbags, radiator, tires, bumpers, lights, glass and more): **Good** or **Bad**.
3. Pick the **main damage**. Each choice has a sign: **green** = usually an easier flip (rear, side, dents, hail), **yellow** = check it (won't start, mechanical), **red** = risky (front, frame, flood, fire, rollover).
4. Add the **days until pickup** and **tow miles**. Open **More numbers** to add the price you think you can sell it for.

It answers right away with a big **GOOD DEAL** (green), **TIGHT** (yellow) or **PASS** (red), the reasons, your **estimated profit**, and the **highest bid that still leaves your target profit** after every fee, storage, tow and repair.

- **Repairs are figured for you.** Every item you mark Bad adds a typical repair cost: parts only by default (you do the work), or shop price. SUVs/trucks cost about 1.25 times more, luxury cars about 1.6 times. These are rough averages, not quotes. Change any price in **⚙ Settings > Repair prices**.
- **Parts links.** Each repair line has search links for that part on your car: Amazon, AutoZone, O'Reilly, RockAuto, eBay (used) and Car-Part.com (junkyards). They are plain search links: no affiliate tags, nothing is bought in the app.
- **Fees are added for you.** Copart and IAA buyer fees (they go up with the bid), online bid fee, gate/service, environmental and title fees, storage after the free days, and tow (miles x rate with a minimum, or a flat price). Each one shows as its own line. Tap **Copart fees the app is using** on the same page to see or change the chart. These are typical fees, not the auction's exact chart: the auctions change their fees, and they differ by member type and title, so check the listing.
- Tap **I bought it: track this car** to turn the check into a tracked car. The bad checklist items become a **Parts to get** list on the car page, with the links and a **Log it** button.

The **profit you want per car** (starts at $1,500) is in **⚙ Settings**. Risky damage or big problems on the checklist need more room (up to 1.5 times your target) before it says Good deal.

### Backup

Your cars are saved in this browser only. In **⚙ Settings**, tap **Save backup file** now and then, and **Restore from file** on a new phone.

## Open the app

### Option A: a web link for your phone and laptop (GitHub Pages)

This gives you a link like `https://asav-collab.github.io/flip-tracker/` that works on both.

1. On GitHub, open this repository and go to **Settings > General**, scroll to **Danger Zone**, and **Change visibility** to **Public** (free GitHub Pages needs a public repo).
2. Go to **Settings > Pages**. Under **Build and deployment**, set **Source** to **Deploy from a branch**, pick **main** and **/ (root)**, and press **Save**.

After a minute or two the link works.

**Install it:** open the link in Chrome, then tap the menu (⋮) > **Add to Home screen** / **Install app**. On iPhone use Safari > Share > **Add to Home Screen**.

### Option B: on your laptop with no setup

Download the repo (**Code > Download ZIP**), unzip it, and double-click `index.html`. It works right away, and saves your cars in that browser.

## For developers

No build step. Plain HTML, CSS and JavaScript.

- `index.html` - the page
- `styles.css` - the look (dark theme, big text)
- `js/calc.js` - the math (invested, profit, days held, deal check, repair prices, fees, part links)
- `js/app.js` - the screens and saving
- `sw.js` - offline copy (bump `VERSION` when you change files)

Run the tests with `npm test` (Node 18+).
