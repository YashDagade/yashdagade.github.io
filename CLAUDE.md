# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

yashdagade.com: a personal site on GitHub Pages (custom domain in [CNAME](CNAME)), published from `main`. Vanilla HTML, CSS and JavaScript with no build step and no framework: files are served as they are. The design (white, deep-blue accent `#1432F5`, hairline line art, mono + serif type) is inspired by paradigm.xyz.

## Running locally

```bash
npm start
# http-server on port 8000
```

Any static server works (`python3 -m http.server`).

## Structure

### Home page: interactive scenes ([index.html](index.html))
- [site/js/core.js](site/js/core.js): the shell. Scene registry (`Site.register`), routing (`#lpwm` …), the [1]–[5] index row, keys (1–5, ← →), the Find palette [F], the menu [M], the wordmark, sound toggle. Also used by every text page (`Site.boot({ page: … })`).
- [site/js/audio.js](site/js/audio.js): the Web Audio engine (`Site.audio`): buses, voices, granular beds, a 16th-note clock.
- [site/js/scenes/](site/js/scenes/): one file per scene: `lpwm.js` [1], `lpjepa.js` [2], `skywindfarm.js` [3], `robot.js` [4], `radialvcreg.js` (hidden: menu and Find only), `build.js` (the Build film; hidden: no key, at `/build`) with its soundtrack `build-score.js`.
- Key [5] is the About page ([me.html](me.html)), not a scene.

### Text pages (page mode)
- [me.html](me.html): About: text on the left, every project ("Stints") on the right, background music when sound is on.
- [books.html](books.html): books read (covers in `site/img/books/`, 360 px tall, `hd/` 500 px).
- [press.html](press.html), [credits.html](credits.html) (portrait credits for the Build film), [goals.html](goals.html) (hidden: linked from nowhere, `noindex`).
- Essays: [dearmoderneducation.html](dearmoderneducation.html), [fromsubtoexp.html](fromsubtoexp.html) (with [site/css/essay.css](site/css/essay.css), [site/js/essay.js](site/js/essay.js)).
- Redirect stubs: `about.html` → `/me`, `build.html` → `#build`, `robot.html` → `#robot`, `dearmorderneducation.html` (old misspelling).
- [old/](old/): the previous site, archived (it uses `scripts/` and `styles/`).

### Data and assets
- [site/js/stints.js](site/js/stints.js): the project catalog (`Site.STINTS`), one row per project; shared by the About page's list (`Site.renderStints`) and the Build film.
- `site/img/`: projects, photos, SkyWindFarm figures, robot renders, builders' portraits, book covers, icons. `assets/`: PDFs and older images.
- [tex/main.tex](tex/main.tex): the resume; build with `latexmk -pdf main.tex` in `tex/` (the PDF is committed; LaTeX build files are not).

## Conventions
- Cache busting: pages load scripts and styles with `?v=rN`. Bump the number on every page that loads a file when that file changes.
- Book covers: resize to 360 px tall (1x) and 500 px tall (`hd/`, 2x), JPEG, no metadata.
- Photos: strip EXIF/GPS. Personal photos not used by the site are kept out of git (see `.gitignore`).
