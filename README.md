# Voice Manual

A library of service manuals with **Manuel**, a hands-free voice assistant.

The home page lists every manual. Pick one and tap **Start voice assistant**: the manual opens and
Manuel starts listening, answering only from that manual. You can also tap the mic on the home page
and say a manual's name or model ("SL3500"). Inside a manual, say "back to the library" or
"switch to the XPR 7550 manual" to change manuals by voice.

Today the library holds one manual: the MOTOTRBO SL3500e / SL3500Max Basic Service Manual.

## Adding a manual

Manuals are bundled with the app. Each one is a web page (for example an HTML export from the
doc portal) in its own folder under `manuals/`.

1. Make a folder named after the manual, for example `manuals/xpr7550/`, and put the manual's
   `index.html` and its `img/` and `res/` folders in it.
2. Add these two lines just before `</body>` in that `index.html`. `data-manual` is the folder name:
   ```html
   <script src="../../manuel/manuel.js" data-manual="xpr7550"></script>
   <script src="../../pwa.js"></script>
   ```
   (Optional, so it installs as an app from that page too: in `<head>` add
   `<link rel="manifest" href="../../manifest.webmanifest" />`.)
3. Add an entry to `manuals/manuals.json`:
   ```json
   {
     "id": "xpr7550",
     "title": "XPR 7550 Detailed Service Manual",
     "product": "MOTOTRBO XPR 7550 portable radio",
     "category": "Two-way radios",
     "description": "One line about what's in it.",
     "keywords": ["xpr", "7550"],
     "suggestions": [{ "label": "Troubleshooting", "say": "go to troubleshooting" }]
   }
   ```
   Only `id` and `title` are required. `keywords` help people find it by voice or search.
   `suggestions` become quick buttons in Manuel's panel for that manual. If the manual's page
   isn't `manuals/<id>/index.html`, add `"path": "manuals/<folder>/<file>.html"`.
4. Push to `main`. The website updates by itself, and installed apps pick up the new manual the
   next time they open with a connection.

Manuel finds a manual's sections from its table of contents (links to `#ids` inside an element
with `id="contents"`), or failing that from `<main id>` and `<section id>` blocks with headings.

## Using it

**Use it like an app on a phone, with no APK.** The manual is an installable web app. Once it's published (GitHub Pages does this by itself, see `.github/workflows/pages.yml`), staff open the link and tap **Install** or **Add to Home screen**. It then opens full screen with its own icon, works without signal for pages already opened, and picks up updates by itself.

- How to use Manuel, and how to add a free Gemini key for smarter answers: see [manuel/README.md](manuel/README.md)
- For many technicians: run the small assistant server in [proxy/](proxy/DEPLOY.md). It holds one key on the server (for your company's internal AI gateway, or Gemini) so nobody needs their own key. It can run on the same server as the manual.
- Manuel picks the Gemini model automatically, so it keeps working when Google retires old models.

To try it on your computer, serve the folder (for example `python3 -m http.server`) and open http://localhost:8000. The library can't load when `index.html` is opened straight from a file, and the microphone only works on `localhost` or an `https://` address.
