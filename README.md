# OneNote Code Helper for Mac

A standalone browser tool for copying syntax-highlighted code into Microsoft OneNote on Mac. Open [`index.html`](index.html) in a browser. No installation, account, connection, or server is needed to use it.

## Use it

1. Pick **C#**, **Java**, **Python**, **JavaScript**, **JSON**, **XML**, or **YAML** to load an example. Paste into **Your code** to replace the entire sample. Once you're editing your own draft, paste behaves normally. If you clear the editor or load a different sample by mistake, **Undo** restores the previous contents and language.
2. Choose **Line numbers** or **Tinted background** if you want them. Both are off by default. The preview and rich clipboard payload use the same inline formatting.
3. Click **Copy for OneNote** (or press **⌘ Enter**) and paste with **⌘ V**. If the browser blocks copying, click **Select preview**, then copy with **⌘ C**.

The helper sends both rich HTML and a plain-text fallback to the clipboard. OneNote controls how it imports the HTML: it may change spacing, remove shading, or show the tinted block as a one-cell table. If a paste looks different, try turning the tint off. Drafts are not uploaded or saved across reloads.

## Develop

With Node.js 22 or newer:

```sh
npm ci
npm run build
npx playwright install chromium
npm test
```

Edit the files under `src/`, then rebuild the self-contained `index.html`. The browser tests open that file directly and exercise the sample and draft flows, preview and clipboard parity, and the fallback if clipboard access fails. To use an already installed Google Chrome, run `BROWSER_CHANNEL=chrome npm test` instead of installing Chromium.

To publish, commit the repo files, including the generated `index.html`. For GitHub Pages, select **Settings → Pages → Deploy from a branch**, then choose the default branch and **/ (root)**. You can also attach `index.html` to a GitHub Release for offline use.

## Credits

Built with assistance from GitHub Copilot (GPT‑6.2 Sol). Syntax highlighting is powered by [highlight.js](https://highlightjs.org/); its BSD 3-Clause license is included in the generated HTML.
