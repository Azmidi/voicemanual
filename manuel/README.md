# Manuel: voice assistant for the service manual (new version)

Manuel sits in the corner of the manual page. Click the mic once and just talk.

## What you can say

- Any question, for example "What does error 01/81 mean?" or "How do I remove the battery?"
- "Go to troubleshooting" (or any section name) to jump there
- "Scroll down", "Scroll up", "Go to top"
- "Read this page", "Repeat", "Stop", "Mute"
- "Back to the library" or "Switch to the XPR 7550 manual" to change manuals
- After 15 quiet minutes Manuel rests. Say "Hey Manuel" to wake it.

You can also type a question in the box. Alt+M turns the mic on or off.

## Smarter answers with Gemini (optional)

1. Get a free key at https://aistudio.google.com/apikey
2. Click the gear icon in Manuel, paste the key, and press Save.

Without a key, Manuel still answers by searching the manual itself.
The key is stored only in that browser.

## For a whole team: no keys needed

If your organization runs the assistant server in the `proxy` folder, technicians
don't need a key at all. Point every manual at the server with one line at the top of
`manuals/manuals.json`:

```json
"assistantServer": "api/ask",
```

(To point just one manual somewhere else, add `data-proxy="..."` to its script line.)

Setup steps for IT (company server or Cloudflare): [proxy/DEPLOY.md](../proxy/DEPLOY.md).
If the server can't be reached, Manuel uses a personal key if one is saved, and
otherwise searches the manual itself.

## Why this version won't break when Google retires a model

It doesn't use a fixed model name. It asks Google which models your key can use,
picks the newest stable "Flash" model, and picks again automatically if Google
says the model is gone. You can also choose a model yourself in settings.

## Switching manuals

Manuel answers from the manual that's open, and each manual starts a fresh conversation.

- "Back to the library", "show all manuals" or "switch manual" opens the list of manuals.
- "Switch to the XPR 7550 manual" or "open the XPR 7550 manual" opens that manual and keeps listening.
- The book icon at the top of Manuel's panel also goes back to the list.

## Adding it to a manual page

See "Adding a manual" in the main [README](../README.md). In short, put this line just before
`</body>` of the manual's page, with the manual's id from `manuals/manuals.json`:

```html
<script src="../../manuel/manuel.js" data-manual="sl3500e"></script>
```

Voice listening works in Chrome and Edge. Other browsers can still use the typing box.
