# Unjeweled tests

Headless checks for `../index.html`. Nothing here is served by GitHub Pages; the game is still the single `index.html`.

```
cd tests
npm install          # jsdom, once
npm test             # regression tests + move fuzzer (jsdom, about 1 minute)
npm run test:browser # layout at 7 screen sizes + touch/keyboard smoke test (needs Python Playwright and Chrome)
```

- `regress.js`: one test per bug fixed, plus keyboard/accessibility and save/reload checks.
- `fuzz.js [moves] [seed]`: plays random moves (including mid-air moves) in every mode and checks after each one that
  the board is full, every gem has exactly one element, no matches are left, a move exists and no move is left queued.
- `layout.py [--safe 59,34] [--shots DIR]`: real Chrome layout check; `--safe` simulates an iPhone notch.
- `browser.py`: real Chrome touch swipes (including two fingers), keyboard play, dialog focus and reduced motion.
- Set `UNJ_HTML=path/to/other.html` to run the jsdom tests against another copy of the game.
