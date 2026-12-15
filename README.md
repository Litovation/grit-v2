# GRIT 2026-27 · Season 1 finale

An intro film and a scroll-driven site for [grit.niatindia.com](https://www.grit.niatindia.com/), in the GRIT brand
(Familjen Grotesk / DM Sans, #1E0404 · #FFFEF7 · #D74247 · #F4DF38 · #70449C · #4277FB, the NIAT / GRIT lockup).

One story, three WebGL scenes (three.js), shared by both:

1. **Descent**: above the clouds at dusk, through the deck, onto a night map of Japan built from prefecture data.
2. **The climb**: a topographic Mt Fuji; contour lines light up as the altitude counter climbs to 3,776 m.
3. **Boarding**: 150 arrows, cut from the arrow in the GRIT logo, lock into one formation.

The transitions are brand marks too: the red sun (hinomaru) opens between 1 and 2, the GRIT arrow wipes between 2 and 3.

## Run the site

```bash
python3 -m http.server 8123 -d site
```

Then open http://localhost:8123/ (the page uses an import map, so it must be served over http).
The film page plays in real time at http://localhost:8123/film/ (`?t=12` holds one frame).

## Render the film

Needs Node with Playwright (Chromium) and ffmpeg, plus Python with numpy and scipy for the score.

```bash
python3 -m http.server 8123 -d site &
node film/render.mjs film/out/frames 3 30
python3 film/soundtrack.py film/out/score.wav
ffmpeg -framerate 30 -i film/out/frames/f%05d.jpg -i film/out/score.wav -c:v libx264 -preset slow -crf 23 -maxrate 11M -bufsize 22M -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart film/out/GRIT_S1_Finale_Intro.mp4
```

`film/stills.mjs <dir> t1 t2 …` grabs single frames for checking; `film/site_shots.mjs <dir>` screenshots the site.

## Layout

- `site/index.html`, `site/css/home.css`, `site/js/home.js`: the homepage (Japan theme, Season 1). Live numbers, ticket holders and student voices are set in the `GRIT` object at the top of `home.js`; the holders and voices sections stay hidden until they have entries
- `site/story.html`: the earlier scroll-driven 3D story page
- `site/js/story.js`: the shared timeline and scene compositing
- `site/js/scenes/`: `japan.js`, `fuji.js`, `flight.js`, `clouds.js`
- `site/js/core/pipeline.js`: render targets, transitions, pointer trail, final pass (aberration, grain, vignette)
- `site/js/main.js`, `site/css/site.css`: the story page (Lenis smooth scroll, GSAP loader)
- `site/film/`: the 1920×1080 film page with a deterministic `renderFrame(t)`
- `tools/`: builders for the Japan map data and the kanji font subset

## Facts used

From grit.niatindia.com and the Season 1 / Season 2 draft: Japan finale in June 2027, 150 fully sponsored seats
(90 from the Qualiflyers board, 45 Direct Tickets, 15 Surprise Tickets), leaderboard freeze 28 Feb 2027,
5,100+ students, 75,514 contest attempts, 61,678 Try Agains, 1 in 20 attempts ends in Gold, Japan facts
(123M, Tokyo, $4.28T), eligibility and the destination disclaimer. Check them before publishing.
