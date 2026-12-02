# Workouts

A workout log for your Android phone (and desktop) where Claude plans each next week for you.

- Log weight and reps for each set right after you do it. Supersets are shown round by round (1A → 1B → 1C).
- The week is a rotation: Strength 1, Strength 2, Zone 2, Strength 3, Strength 4, Strength 5, Intervals. A missed day just moves to the next day, and partial workouts are fine.
- On cardio days, add a screenshot of the Wahoo workout graph. Claude reads it and fills in the numbers.
- When you finish the Interval ride, Claude reviews the rotation and writes the next one: a target for every exercise, a short note on each day about what changed, and a cue for each ride.
- Every weight snaps to your equipment: PowerBlocks 5–70 lb (2.5 lb steps), fixed 10–50 lb dumbbells, a 10–40 lb kettlebell (5 lb steps) and bands.
- Your data lives in a free online database, so the phone and the desktop always show the same thing.

## Setup (about 15 minutes, once)

You need three free accounts. Nothing here needs coding.

### 1. Get an Anthropic API key

This is what lets the app talk to Claude. It's separate from your Claude subscription.

1. Go to **https://console.anthropic.com** and sign in (or sign up).
2. Go to **Settings → Billing** and add a small amount of credit (US$5 lasts months).
3. Go to **Settings → API Keys → Create Key**. Name it `workouts`.
4. Copy the key (it starts with `sk-ant-`). Keep it somewhere safe for step 2.

Expected cost: about US$0.20 for each weekly review and about US$0.02 for each screenshot, so roughly US$1 a month.

### 2. Put the app online with Vercel (free)

1. Go to **https://vercel.com/signup** and choose **Continue with GitHub**. Pick the free **Hobby** plan.
2. Click **Add New… → Project**, find the `fitness` repository and click **Import**.
   (If you don't see it, click **Adjust GitHub App Permissions** and give Vercel access to `fitness`.)
3. Open **Environment Variables** and add two:
   - `ANTHROPIC_API_KEY` = the key from step 1
   - `APP_PASSWORD` = any password you like. This is what you'll type to log in to the app.
4. Click **Deploy**. The first deploy will work, but the app needs a database before you can use it.

### 3. Add the database (free)

1. In your Vercel project, open the **Storage** tab and click **Create Database**.
2. Choose **Neon** (Serverless Postgres), pick the free plan and the region closest to you, and click **Create**.
3. When it asks which environments to connect, leave all of them ticked and click **Connect**.
4. Go to the **Deployments** tab, click the **⋯** menu on the latest deployment and choose **Redeploy**.

The app creates its tables by itself the first time it runs.

### 4. Install it on your phone

1. On your Android phone, open your app's address in Chrome (Vercel shows it on the project page, like `fitness-xxxx.vercel.app`).
2. Log in with your `APP_PASSWORD`.
3. Tap the **⋮** menu → **Add to Home screen** (or **Install app**). It now opens like a normal app.

Open the same address on your computer for the bigger history view.

## Using it

- **Today** shows what's next in the rotation, with Claude's note at the top. Tap **Open workout**.
- In a workout, check the weight, type the reps you did and tap **✓** after each set. Tap ✓ again to undo. Use **+ set** if you do an extra set.
- When you've logged every exercise in a round, a **rest timer** starts (1:30 to begin with). Use −15 / +15 to change it; the app remembers your choice. It beeps and vibrates when rest is over.
- Timed exercises like the farmer's walk have a **▶ 60s** button. Tap it, pick up the weights during the 3-second lead-in, and it beeps and vibrates at the end and fills in the time. Tap it again to stop early.
- Tap **Finish workout** when you're done, even if you only did part of it. Tap **Mark as skipped** to skip a day on purpose.
- Finishing the Interval ride starts Claude's review (about a minute). You'll land on the new **Plan**.
- If you want to finish a rotation early, use **Finish this rotation early** at the bottom of Today.
- On **Plan** you can change any target weight, for example to set your starting weights in week 1.

## For developers

Next.js (App Router) on Vercel, Postgres via `postgres`, Claude via `@anthropic-ai/sdk`.

- `lib/program.ts`: the program and rotation. Edit this to change exercises.
- `lib/equipment.ts`: available weights and snapping.
- `lib/coach.ts`: the coaching prompt, the weekly review and the screenshot reader.
- `lib/data.ts`: database queries and rotation logic. The schema is created on first use in `lib/db.ts`.

```bash
npm install
DATABASE_URL=postgres://... APP_PASSWORD=... ANTHROPIC_API_KEY=... npm run dev
npm test
```
