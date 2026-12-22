# Nairayah-1 Routes Tracker

Mobile-first Progressive Web App (PWA) for the **Nairayah-1 EPC Project Medical Facility** and **Site Safety Team**. Works across **iPhone, iPad, Android, Mac, and Windows** directly from the browser with one-tap **Add to Home Screen** support—no App Store or Play Store required.

## Core Capabilities

- **Emergency Routing View (Medical Team):**
  - Fixed **Medical Clinic (Office Area)** origin with interactive zoom/pan SVG overlay on the site layout map.
  - Click any destination zone pin or pick from the quick-search list to immediately calculate the **Auto-Traced Shortest Open Route** (client-side Dijkstra weighted by Euclidean distance and caution penalties).
  - Closed roads render in thick dashed red with a barrier badge; tapping reveals the closure reason, timestamp, and Safety Officer's email.
  - **Safety Recommended Alternate Routes** render in bright emerald green with the badge `Recommended by Safety (<email>)`, plus a 1-click toggle between **Safety Recommended Route** and **Auto Shortest Route** whenever both exist and differ.
  - High-priority red alert banner whenever all routes to a selected zone are blocked.
- **Site Safety Mode (Field Officer):**
  - Thumb-friendly controls to mark any road segment as **Open**, **Closed / Blocked**, or **Caution / Partial** with a reason and preset tags. Automatically logs `updated_by_email` and `updated_at`.
  - **Click-to-Recommend Alternate Route:** Immediately after closing a road (or anytime in Safety Mode), tap open road segments on the map, add an ambulance note, and publish live to all connected screens. Clear or delete recommendations in one tap.
- **Admin / Map Editor Mode (Project Doctor):**
  - **Layout Versioning:** Upload new PNG/JPG site layouts to Supabase Storage (`site-layouts`), archive older versions, and switch the active layout anytime.
  - **Visual Graph Builder:** Click to add intersections, named zones, or relocate the Medical Clinic; drag nodes on touchscreens or desktop mice; click two nodes to connect road segments; undo or delete nodes/edges.
  - **User Role Manager:** Toggle signed-in team members between `admin`, `safety`, and `medical`.
- **Instant Demo / Local Preview Mode:**
  - Pre-seeded with the **Nairayah-1 EPC Master Layout v3.2**, **Medical Clinic (Office Area)**, a sample road closure, a caution zone, and a Safety-recommended alternate route so you can test every workflow immediately before connecting Supabase.

---

## 1. Run Locally (Instant Demo Mode)

```bash
cd "D:\Road Closure\site-emergency-routing"
npm.cmd install
npm.cmd run dev
```

Open `localhost:3000` in your browser and click **Launch Demo / Local Preview Mode** to test all three roles (Emergency, Safety, Admin) immediately.

---

## 2. Connect Supabase (Auth, Database, Realtime & Storage)

1. Create a free project in the **Supabase Dashboard**.
2. Open **SQL Editor** in your Supabase project, paste the entire contents of `supabase/schema.sql`, and click **Run**.
   - This creates the `profiles`, `layouts`, `map_nodes`, `road_edges`, and `recommended_routes` tables with Row Level Security (RLS) policies, auto-promotes the first registered user to `admin`, creates the `site-layouts` Storage bucket, and enables Supabase Realtime on `road_edges`, `recommended_routes`, `map_nodes`, and `layouts`.
3. In **Project Settings -> API**, copy your **Project URL** and **anon public key**.
4. Create a file named `.env.local` in the project root (`D:\Road Closure\site-emergency-routing\.env.local`) with:

```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
NEXT_PUBLIC_ADMIN_EMAIL=doctor@yourcompany.com
```

5. Restart the dev server (`npm.cmd run dev`).

---

## 3. Enable Google (Gmail) OAuth & Email Login

### Email Login (Magic Link & Email/Password)
1. In the Supabase Dashboard, go to **Authentication -> Providers -> Email** and ensure **Email** is enabled.
2. Under **Authentication -> URL Configuration**:
   - Set **Site URL** to your production domain (or `localhost:3000` during local testing).
   - Add `<your-domain>/auth/callback` and `localhost:3000/auth/callback` under **Redirect URLs**.

### Google (Gmail) Sign-In
1. Open **Google Cloud Console -> APIs & Services -> Credentials**.
2. Create an **OAuth 2.0 Client ID** (Application type: **Web application**).
3. Add your Supabase callback URI as an **Authorized redirect URI**:
   - `<your-supabase-project-url>/auth/v1/callback`
4. Copy the generated **Client ID** and **Client Secret**.
5. In the Supabase Dashboard, go to **Authentication -> Providers -> Google**, toggle it **On**, paste the **Client ID** and **Client Secret**, and save.

---

## 4. Deploy Free on Vercel

1. Push this project folder to a GitHub, GitLab, or Bitbucket repository.
2. Sign in to **Vercel**, click **Add New -> Project**, and import the repository.
3. Under **Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_ADMIN_EMAIL`
4. Click **Deploy**.
5. Once deployed, copy your Vercel domain and add it to **Supabase -> Authentication -> URL Configuration** (both **Site URL** and `<your-vercel-domain>/auth/callback` in **Redirect URLs**).

---

## 5. Add to Home Screen (All Devices)

Once live on your Vercel URL, users can tap the in-app **Add to Home Screen** button in the top bar, or follow their device's native shortcut flow:

- **Android (Chrome / Samsung Internet):** Tap **Install / Add to Home Screen** in the header (or tap the browser menu `⋮` -> **Add to Home screen** / **Install app**).
- **iPhone & iPad (Safari):** Tap the **Share** button (square with upward arrow) -> scroll down and tap **Add to Home Screen** -> tap **Add**.
- **Mac (Safari / Chrome):** In Safari, click **File -> Add to Dock**. In Chrome, click the **Install** icon in the address bar.
- **Windows PC / Laptop (Chrome / Edge):** Click the **Install** icon on the right side of the address bar (or click **Add to Home Screen** in the app header).
