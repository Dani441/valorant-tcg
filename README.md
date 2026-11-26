# Radiant Tactics — putting your game online

You have **4 files**. Keep them together in one folder, and don't rename them:

| File | What it is |
| --- | --- |
| `index.html` | The game itself |
| `server.js` | The small server: shows the game and connects two players |
| `package.json` | A label that tells the hosting website how to start the server |
| `README.md` | This guide |

When you're done, you'll have **one link** (like `https://valorant-tcg-ab12.onrender.com`). Anyone who opens it can play, and you and a friend can play each other from anywhere.

It's free, and you don't need to write any code. It takes about 15 minutes the first time.

---

## Part 1 — Put the files on GitHub (5 min)

GitHub is a free website that stores your files. The hosting site (Render) will read them from there.

1. Go to **https://github.com** and click **Sign up**. Make an account (email, password, username) and confirm your email.
2. Once you're logged in, click the **+** button in the top-right corner, then **New repository**.
3. Fill in the form:
   - **Repository name:** `valorant-tcg`
   - Choose **Public**.
   - Leave everything else as it is.
   - Click the green **Create repository** button.
4. You'll land on a mostly empty page. Find the small link that says **"uploading an existing file"** and click it.
5. Drag all 4 files (`index.html`, `server.js`, `package.json`, `README.md`) from your computer into the box on the page.
   - Drag the **files**, not a zip file. If you downloaded a zip, unzip it first (double-click it).
6. Wait until all 4 file names show up under the box. Then scroll down and click the green **Commit changes** button.
7. You should now see your 4 files listed on the page. ✅

## Part 2 — Turn it on with Render (5–10 min)

Render is a free website that runs your server 24/7 and gives you a link.

1. Go to **https://render.com** and click **Get Started**. Choose **Sign up with GitHub**, then click **Authorize** when GitHub asks. That's easiest because it links the two accounts.
2. On your Render dashboard, click **+ New** (top-right), then **Web Service**.
3. Under **Git Provider**, pick **GitHub**. Find **valorant-tcg** in the list and click it (or click **Connect**).
   - **Don't see it?** Click **Configure account** or **Configure GitHub App**. Give Render access to the `valorant-tcg` repository, save, and come back.
4. A form appears. Fill in only these fields and leave the rest alone:

   | Field | What to put |
   | --- | --- |
   | **Name** | `valorant-tcg` (this becomes part of your link) |
   | **Language** | `Node` |
   | **Branch** | `main` |
   | **Region** | The one closest to where you and your friends live |
   | **Build Command** | `npm install` |
   | **Start Command** | `node server.js` |
   | **Instance Type** | **Free** |

5. Click **Deploy Web Service** (it might say **Create Web Service**) at the bottom.
6. Wait. You'll see a black box of text (the "logs"). After 1–5 minutes it should say:
   `Radiant Tactics server running`
   and a green **Live** badge will appear at the top. ✅
7. At the top of the page there's a link ending in **.onrender.com**. **That's your game!** Click it to open it.

> 💡 Bookmark that link. That's the address you and your friends will use every time.

## Part 3 — Play with a friend

**You (the host):**
1. Open your `.onrender.com` link.
2. Click **Online** in the top menu.
   - The **Server address** box is already filled in. Leave it.
3. In **Create a room**, pick your deck, map and match length, type your name, and click **Create room**.
4. You'll see a 4-letter code, like **K7QX**. Click **Copy invite link** and send it to your friend (WhatsApp, Discord, anything).

**Your friend (the guest):**
1. Open the invite link. The code fills itself in.
2. Pick a deck, type a name, and click **Join room**.

The game starts for both of you. 🎉

**Good to know:**
- **If someone's internet drops,** the match pauses and continues when they're back. A green **● Online** tag at the top of the game means you're both connected.
- **If the guest closes or refreshes the page,** they open the link, go to **Online**, and click **Rejoin room ____**.
- **If the host closes or refreshes the page,** the host goes to **Online** and clicks **Resume hosting room ____**.
  - The host's browser is the one running the match, so the game waits for the host to come back.

## Want to try it on your own computer first? (optional)

1. Install **Node.js** from **https://nodejs.org**. Pick the **LTS** button and click through the installer.
2. Put the 4 files in a folder, for example on your Desktop.
3. Open a terminal **in that folder**:
   - **Windows:** open the folder, click the address bar at the top, type `cmd` and press Enter.
   - **Mac:** right-click the folder, then **Services**, then **New Terminal at Folder**.
4. Type `node server.js` and press Enter. You'll see `Radiant Tactics server running`.
5. Open **http://localhost:8080** in your browser.
6. To test both players on one computer, open the same link in a normal window and in a **private / incognito** window. Create a room in one and join from the other.
7. To stop the server, click the terminal and press **Ctrl + C**.

## Updating your game later

When you get a new `index.html` (or any other file):
1. Open your repository on GitHub, then click **Add file**, then **Upload files**.
2. Drag in the new file, then click **Commit changes**. It replaces the old one.
3. Render notices by itself and restarts with the new version in a couple of minutes. You don't need to do anything else.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| The link takes a long time to load, or Render shows a loading page | Normal on the free plan. If nobody has used it for 15 minutes, the server goes to sleep, and the first visit wakes it up (up to about a minute). |
| "No room with that code" | Check the code with your friend. The host must click **Create room** first and keep their page open. |
| "Your opponent disconnected" | Wait. When they come back (or click Rejoin / Resume), the match continues. |
| "Online play can't connect from inside claude.ai" | You're on the claude.ai copy. Open your own `.onrender.com` link instead. |
| The page says `index.html is missing` | `index.html` didn't upload to GitHub. Upload it again (see "Updating your game later"). |
| Render says **Deploy failed** | In Render, open **Settings** and make sure **Start Command** is exactly `node server.js`. Then click **Manual Deploy**, then **Deploy latest commit**. |
| It worked yesterday but the link won't open now | Check Render's dashboard. If the service says **Suspended**, click **Resume**. |

## How it works (for the curious)

- The **host's browser** runs all the game rules. It only sends the guest what the guest is allowed to see (hidden agents, the host's hand and credits stay secret), and it rejects illegal moves.
- `server.js` just passes messages between the two players in a room. It never sees the game rules, so it's tiny and needs no extra installs.
- Rooms are kept for an hour after both players leave, so you can come back to a dropped match.
