# My Career as a 3D Walk: Scroll-Story Portfolio 🚶‍♂️

**Scroll, and my 3D avatar walks through my career:** into college in 2016, out with a degree in 2019, then through every company I've worked at, ending at my desk typing. Built with React + Three.js, in **one chat with Claude**.

### 👉 [Live site: rakeshkokkula.github.io/portfolio-3d](https://rakeshkokkula.github.io/portfolio-3d/)

<p align="center">
  <img src="docs/college.jpg" alt="The avatar walking into Malla Reddy College, 2016" width="720">
</p>

> Saw the reel? This is the full code. Telugu lo AI build logs: **[@rkkokkula.dev](https://www.instagram.com/rkkokkula.dev/)**

---

## ✨ What it does

- **Scroll to walk:** the avatar walks down one long road, and the camera follows each chapter of the story
- **College:** walks in through the Malla Reddy College gate (2016), then walks out in a graduation cap with a degree, with confetti (2019)
- **Every company, in order:** walks into each office and back out again (Oneteksol, Musquare, AllServ Events & Services), with a card showing the role, dates and highlights
- **Current job:** walks into the AllServ Technologies tower, goes to the desk, sits down and types
- **Real photo reveal:** at the end, the cartoon flips to my real photo
- **Morning / Night:** switches the time of day (sky, sun, street lamps, window lights)
- **Free mode:** drag to look around the whole world yourself, and click a building to fly to it
- **Timeline:** click a year to jump straight to that chapter
- **Resume:** a plain HTML resume under the 3D story, also readable by search engines and screen readers

| College, 2016 | Graduation, 2019 |
|---|---|
| ![Walking into college at night](docs/college.jpg) | ![Graduation with confetti, morning](docs/graduation.jpg) |
| **Past companies** | **At my desk now** |
| ![The AllServ Events & Services office at night](docs/office.jpg) | ![Typing at the desk](docs/desk.jpg) |

<p align="center">
  <img src="docs/reveal.jpg" alt="The final card with the real photo" width="720">
</p>

---

## 💻 Run it on your laptop

You need **[Node.js](https://nodejs.org) 20.19+ or 22.12+** (the latest LTS works).

```bash
git clone https://github.com/rakeshkokkula/portfolio-3d.git
cd portfolio-3d
npm install
npm run dev
```

Open the link it prints (usually **http://localhost:5173**) and scroll. 🚶‍♂️

To build a production version, run `npm run build`. The output goes to `dist/`, and you can host it free on Vercel, Netlify or GitHub Pages. Before you deploy, put your live address in `.env` (`VITE_SITE_URL=https://...`) so link previews show the right image.

**GitHub Pages:** this repo deploys itself. Every push to `main` runs `.github/workflows/deploy.yml`, which builds the site for `/<repo-name>/` and publishes it. On a fork, turn it on in **Settings → Pages → Source: GitHub Actions**.

---

## 🧱 Tech

| | |
|---|---|
| UI | React 18 + Vite |
| 3D | Three.js with [@react-three/fiber](https://github.com/pmndrs/react-three-fiber) and [drei](https://github.com/pmndrs/drei) |
| Effects | [@react-three/postprocessing](https://github.com/pmndrs/react-postprocessing) (bloom, vignette) |
| Avatar | A [Mixamo](https://www.mixamo.com) character with walk, idle, wave and typing animations, merged into one GLB and compressed from 30 MB to under 700 KB |
| World | Low-poly, built in code: no 3D model files except the avatar |

```
src/
├── App.jsx        ← page, scroll, camera follow, cards, timeline, top bar
├── story.js       ← the walk: where the avatar is, and its pose, at each point of the scroll
├── data.js        ← your profile, college, companies and skills (edit this first)
├── World.jsx      ← road, college, office buildings, sky, Morning/Night themes
├── Character.jsx  ← loads the avatar and plays its animations
├── Resume.jsx     ← the HTML resume section
└── styles.css
public/
├── models/rakesh.glb   ← the compressed avatar
└── img/                ← photo, avatar and favicons
```

## 🛠️ Make it yours

1. **Your details:** edit `src/data.js` (name, LinkedIn, college, companies, roles, highlights and resume bullets).
2. **Your photo:** replace `public/img/me.webp` (the real photo) and `avatar-96.webp` / `avatar-256.webp` (the cartoon), plus the favicons in `public/`.
3. **Your avatar (optional):** make a character on [Mixamo](https://www.mixamo.com), download it and its *Walking*, *Idle*, *Typing* and *Waving* animations as **FBX 7.4** files, and put them in `models-src/` (`character.fbx`, `walk.fbx`, `Idle.fbx`, `Typing.fbx`, `Waving.fbx`). Then run `npm run dev`, open **/convert.html** to merge them into one GLB, and run `npm run models` to compress it.
4. **More or fewer companies:** add or remove entries in `COMPANIES` in `src/data.js`, then adjust the walk stops in `src/story.js`.

---

⭐ **Star this repo** if you liked it, and see more free guides at **[ai-build-logs](https://github.com/rakeshkokkula/ai-build-logs)**.
Made by **Rakesh Kokkula** · [LinkedIn](https://www.linkedin.com/in/rakeshkokkula/) · [@rkkokkula.dev](https://www.instagram.com/rkkokkula.dev/)
