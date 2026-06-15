<p align="center">
  <img src="img/iqralogoroman.png" alt="Iqra logo" width="128" />
</p>

# Iqra

Iqra is a small browser-based study app for practicing vocabulary and short question sets. It is built as a static site, so it can run from any simple local web server without a build step.

The current sets focus on Qur'anic Arabic, but the app works with any sets regardless of what they're about.

## Features

- Discover built-in study sets from CSV files.
- Create a custom set in the browser.
- Import CSV files in either simple term/definition format or the newer quiz format.
- Study with four answer choices and keyboard shortcuts for answers 1-4.
- Use Mastery mode to keep practicing weaker cards until the whole set is mastered.
- Track per-card mastery, misses, and overall set progress during a study session.
- Add lightweight rich text to terms and definitions, including bold, italics, links, images, colors, and size hints.

## Running Locally

Install dependencies once:

```bash
npm install
```

Start the local server:

```bash
npm run dev
```

Then open:

```text
http://localhost:4173
```

Iqra uses browser ES modules and fetches CSV files, so opening `index.html` directly from the filesystem won't work reliably. Use a local server.

Other server commands that work:

```bash
python3 -m http.server 4173
npx serve . -l 4173
npx http-server . -p 4173
busybox httpd -f -p 4173
```

## CSV Formats

### Simple Format

Use this format for basic flashcard-style sets:

```csv
term,definition
Book,A written text
Read,To recite or study
```

The first row may be a header. The app reads the first two columns as the term and definition.

### Quiz Format

Use this format when you want fixed multiple-choice answers:

```csv
set_title,Example Set
set_description,A short description of what this set practices.

question,a,b,c,d,correct,time_limit
Question text,Answer A,Answer B,Answer C,Answer D,a,15
Another question,Answer A,Answer B,Answer C,Answer D,c,15
```

`correct` should be one of `a`, `b`, `c`, or `d`. `time_limit` is currently parsed and stored with each card, but the study screen does not enforce it yet.

**If you open an issue about Arabic wording in a set, please include the set file name, the row or term, and the corrected Arabic definition if you know it.**

## Rich Text

Terms and definitions can include a small Markdown-like syntax:

```text
**bold**
*italic*
__underline__
`inline code`
[link text](https://example.com)
![alt text](img/markdown-sample.svg)
{color:red|colored text}
{size:large|large text}
{color:purple;size:large|large purple text}
```

See `sets/markdown-example-set.csv` for a working example.

## Development Notes

This project is intentionally lightweight: plain HTML, CSS, and JavaScript modules. There is no bundler, compile step, or framework. When adding code, prefer keeping reusable parsing/data/effect logic in the smaller modules and leaving `js/app.js` focused on user flow and DOM rendering.

## Credits

- [Freesound](https://freesound.org/) - Sound Effects
- [Blooket](https://blooket.com/) - UI Inspiration & Mastery features
- [tsparticles](https://github.com/tsparticles/tsparticles) - Confetti FX
- [Font Awesome](https://github.com/FortAwesome) - Icons
- [SVG Repo](https://svgrepo.com/) - Image used in Markdown demo
- [King Fahd Glorious Qur'an Printing Complex](https://qurancomplex.gov.sa/) - for being down when i needed fonts >:/
- [Online Fonts](https://online-fonts.com/) - Archiving some of the fonts needed for proper Arabic display

## License
Iqra is released under the GNU General Public License version 2. See `LICENSE` for details.

## Disclaimer

Iqra is not affiliated with Blooket, Quizlet, Kahoot, or any other study platform.
