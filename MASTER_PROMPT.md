# SkyRelief Sentinel website: master build prompt

You are building the public website for **SkyRelief Sentinel**, a dual-drone disaster-relief delivery system made by **Skylab Dynamics**, a team of high-school students in Ahmedabad, India. Read this whole file before writing any code. Then read `data/facts.json`, `data/evidence.json`, `data/build-log.csv` and `data/drop-error.csv`, and look at every image in `assets/`.

This prompt is long on purpose. Where it gives a value, use that value. Where it says TODO, leave a visible placeholder in the dev build and a hidden one in production (see "Placeholders"). Never fill a gap with something that sounds plausible.

---

## Part A. Why this site exists

**Goal.** A disaster-management officer, NGO director, professor or competition judge lands on the site from a WhatsApp link on their phone. Within 30 seconds they should believe three things: these students built and flew this themselves, they are honest about what works and what doesn't, and backing a pilot with them is low-risk. Then they should press "Become a pilot partner" or download the press kit.

**Primary actions, in priority order.**
1. Send a pilot-partner or letter-of-support enquiry (form on `/partners`).
2. Open the evidence locker (`/evidence`).
3. Download or copy press-kit material (`/press-kit`).

**Tone.** Plain, specific, confident and modest. Write like engineers writing to a district collector, not like a startup pitching investors. Short paragraphs. Numbers with units. No hype adjectives.

---

## Part B. Truth rules (non-negotiable)

1. Every number, award, name and claim must come from `data/facts.json`. If it isn't there, it doesn't go on the site: not in copy, alt text, meta tags, OG images or JSON-LD.
2. Nothing listed in `facts.json → excluded_until_proven` may appear anywhere. That includes letters of intent, professors, media, patents, missions, follower counts, thrust and efficiency figures, benchmark comparisons and casualty statistics.
3. No testimonials, partner logos, "as seen in" strips or quote cards unless a matching entry with a `proof` file exists in `data/evidence.json`. The validation section is data-driven and renders an honest empty state (copy below) when there are no entries.
4. The two next-generation safety mechanisms are **designs**. Always label them "Design stage" and never show them as built or tested.
5. The 0.6 m figure is **drop error at a 1 m release height**. It is never "GPS precision" or "accuracy".
6. CREST is the **CREST Gold Award**, project GO-0000013393. It is never "CREST Gold Award for Innovation".
7. Conrad is "advanced to the Innovation Stage of the Conrad Challenge 2026-27". It is never "finalist" or "winner".
8. All team members are minors. Never publish phone numbers, home addresses, birthdays or personal emails, including those listed on the ReWorth site. Use one team inbox (TODO: `hello@<domain>`).
9. Interactive exhibits that illustrate logic or simulate data carry a one-line label saying so, placed directly under the exhibit in 13px text. Exact wording is given per exhibit below.
10. Do not use any image from the old slide decks except those already copied into `assets/`. No stock photos, no AI-generated imagery, no drone renders.

---

## Part C. Tech stack and project structure

- **Framework:** Astro 5 (static output), TypeScript strict. Components are `.astro` files. Use islands (`client:visible`) only for interactive exhibits.
- **Styling:** plain CSS with custom properties in `src/styles/tokens.css`, `base.css` and one CSS file per component. No Tailwind and no CSS-in-JS. Use logical properties everywhere (`margin-inline`, `padding-block`, `inset-inline-end`) so RTL works.
- **3D:** `three` pinned to an exact version. Lazy-loaded only for the wireframe exhibit.
- **Search:** Pagefind (`astro-pagefind`), built at build time.
- **Theme icon morph:** `flubber` (or hand-interpolated SVG paths, 2 KB max).
- **Forms:** Formspree (endpoint in `PUBLIC_FORMSPREE_ENDPOINT`), with a honeypot field. If the variable is missing, the form shows a disabled state explaining that the inbox isn't connected yet. It must not pretend to send.
- **Analytics:** Plausible (cookieless), script loaded with `defer`, domain from `PUBLIC_PLAUSIBLE_DOMAIN`. Off if the variable is missing.
- **Images:** Astro `<Image>`/`<Picture>` with AVIF and WebP plus a JPEG fallback, explicit width and height, `sizes` set, a blur-up placeholder (LQIP), and `fetchpriority="high"` on the hero image only.
- **Fonts:** self-hosted via `@fontsource-variable/archivo` and `@fontsource/jetbrains-mono` (weights 400 and 600 only). Preload the Archivo woff2 file. Use `font-display: swap` with size-adjusted fallbacks to avoid layout shift.
- **Hosting:** Vercel or Netlify, with a `_headers`/`vercel.json` that sets long cache times for `/_astro/*`.

```
/
├─ public/            favicon.svg, favicon-32.png (pixel-art drone), og/*.png, press-kit/*.zip
├─ src/
│  ├─ data/           facts.json, evidence.json, build-log.csv, drop-error.csv, faq.ts, validation.json ([] for now), videos.json ([] for now)
│  ├─ assets/         every image from this kit's assets/ folder
│  ├─ components/     Header, Footer, ThemeToggle, Search, CookieNote, ScrollProgress, ToTop, FloatingContact, Modal, CopyButton, SplitFlap, LiquidLens, KineticTitle, IsoSystem, WireframeDrone, MissionSim, DropInstrument, Blueprint, HalftonePhoto, VhsTapes, FailureComic, HoloAward, BauhausRoadmap, PartnerForm, FAQ, AsciiDrone
│  ├─ layouts/        Base.astro (head, theme script, skip link, header, footer)
│  ├─ pages/          index, evidence, technology, partners, press-kit, privacy, 404
│  └─ styles/         tokens.css, base.css, print.css
└─ scripts/slop-lint.sh   (copy from this kit; must pass in CI)
```

---

## Part D. Design system

### Concept: "field instrument at night"

The site should feel like a piece of rescue equipment: dark, legible from arm's length, one hot signal colour (search-and-rescue orange), precise mono readouts, and photographs of the hardware. Light enters as **instruments**, not decoration. Each style experiment in Part F is an exhibit mounted on this calm, rigorous base. The base never changes; the exhibits do.

### Colour tokens (`tokens.css`)

```css
:root{
  color-scheme: dark light;
  --bg:      #0A0F0D;  /* night field: near-black with a green-grey cast */
  --bg-2:    #111915;  /* raised band */
  --line:    #24322C;  /* hairlines, 1px */
  --ink:     #EAF2EE;  /* body text on --bg (contrast 16.9:1) */
  --ink-2:   #A9BBB3;  /* secondary text on --bg (≥ 8:1). Never use on --bg-2 below 15px */
  --signal:  #FF5B1F;  /* SAR orange: primary buttons, key numbers, focus ring */
  --signal-ink: #0A0F0D; /* text on --signal */
  --go:      #3DDC97;  /* ONLY the GO state of the mission simulator */
  --abort:   #FF2D55;  /* ONLY the ABORT state of the mission simulator (neon) */
  --blueprint:#0D3A78; /* ONLY the hardware blueprint band */
  --paper:   #F5F7F5;  /* light theme background: cool white, never cream */
}
:root[data-theme="light"]{
  --bg:#F5F7F5; --bg-2:#E9EEEB; --line:#CBD5D0; --ink:#0A0F0D; --ink-2:#3C4B45;
  --signal:#D9480F; --signal-ink:#FFFFFF;
}
```

Rules:
- The dark theme is the default. On first visit, follow `prefers-color-scheme`; after a toggle, follow the stored choice.
- Never put grey text on a grey surface. `--ink-2` is allowed only on `--bg` in dark mode. On `--bg-2`, use `--ink`.
- `--signal` covers at most about 5% of any screen: primary buttons, the proof numbers, the focus ring and the progress bar. Never use it for paragraphs.
- No gradients anywhere except inside the exhibits that call for them (holographic award, gradient-mesh partner band).
- No drop shadows, except the neo-brutalist hard shadow on the partner form.

### Typography

- **Two families only.** `Archivo Variable` for everything, using its width axis for display, and `JetBrains Mono` for readouts, data labels, timestamps and code.
- Display (h1): Archivo `wdth 118`, `wght 800`, `clamp(44px, 7.2vw, 112px)`, line-height 0.94, letter-spacing −0.025em. Never italic.
- h2: Archivo `wdth 112`, `wght 750`, `clamp(32px, 4.4vw, 64px)`, line-height 1.0.
- h3: Archivo `wdth 100`, `wght 650`, 22–26px, line-height 1.15.
- Body: Archivo `wdth 100`, `wght 400`, 17px/1.6 on desktop and 16px/1.6 on mobile, max 68 characters per line.
- Mono readouts: JetBrains Mono 600, sized per exhibit, with tabular numbers.
- Nothing below 13px. Labels in sentence case. No tracked-out uppercase labels.

### Grid and layout

- 12-column grid, max width 1320px, gutters `clamp(16px, 4vw, 48px)`, column gap 24px.
- **Everything is left-aligned.** Nothing is centred except the ASCII drone in the footer and the 404 page. Headlines start at column 1. Body copy sits in columns 1–7 or 6–12, so layouts are asymmetric.
- Sections are full-bleed bands that alternate between `--bg` and `--bg-2`, separated by a 1px `--line` rule, not by cards.
- Use cards only where the content is a set of comparable objects: team members, evidence items and FAQ. Everything else is laid out on the grid with typography and rules.
- Vertical rhythm: section padding `clamp(72px, 10vw, 160px)` block.

### Motion

- Motion happens **only** inside exhibits, on hover/focus states, and in the header hide/show. **Sections never fade, slide or rise in on scroll.** Content is visible at load.
- Durations: 120ms for hover, 240ms for UI and 600–900ms for exhibits. Easing `cubic-bezier(.2,.7,.2,1)`.
- `prefers-reduced-motion: reduce` turns every exhibit into its static state (described per exhibit), disables the header hide/show and smooth scroll, and stops all loops.
- No looping animation runs while off-screen. Use IntersectionObserver to pause.

### Buttons and links

- Primary button: `--signal` background, `--signal-ink` text, 14px radius, 48px tall, 20px inline padding, Archivo 650, 16px. Hover darkens the background by 8% and adds an underline-offset text decoration. No icon, **no arrow**.
- Secondary button: transparent, 1.5px `--ink` border, same size. Hover fills with `--ink` and flips the text to `--bg`.
- Text links: `--ink`, 1px underline at 0.18em offset, thickening to 2px on hover. External links get a small "↗" glyph, and that is the **only** place an arrow glyph appears.
- Focus: 3px `--signal` outline at 3px offset on every interactive element. Never remove it.
- Touch targets are at least 44×44px.

### Icons

One set only: **Lucide**, stroke 1.5. Icons appear only in UI controls (search, menu, close, theme, copy, external link, chevron in FAQ). No decorative icons in content, no icon-title-text triplets, no sparkles.

---

## Part E. Banned patterns (anti-"vibe-coded" list)

Before every commit, run `scripts/slop-lint.sh`. It must exit 0. Also check by eye that none of these appear:

| Banned | Do this instead |
|---|---|
| Arrows on buttons ("Get started →") | Plain verb labels: "Become a pilot partner" |
| Little dots between words ("Fast · Safe · Smart") | Write a sentence |
| Eyebrow labels above every heading | Headings that state the point; no eyebrows |
| Pills or badges above the headline | Nothing above the h1 except the header |
| Cream or beige backgrounds | `--bg` or `--paper` only |
| One italic or coloured word in a headline | Headlines are one weight, one colour |
| Sparkle or "AI" icons | None |
| Everything in a card | Grid and rules; cards only for team, evidence, FAQ |
| Three icon cards in a row | A real comparison or a sentence |
| Numbered sections ("01 / 02 / 03") | Headings only |
| Pulsing green "live" dots | Never. `--go` appears only in the simulator |
| Blurry glows or blobs behind the hero | The hero is a photograph |
| Instrument Serif, or more than two font families | Archivo + JetBrains Mono |
| Coloured left borders on cards or quotes | Hairline rules |
| Sections fading in on scroll | Content visible at load |
| Dithering | Halftone only in the one place specified |
| Made-up stats | `facts.json` only |
| Two-word sentences for drama ("Built different.") | Full sentences |
| The words "quiet", "real", "seamless", "unlock", "empower", "revolutionary", "cutting-edge", "game-changer", "next-gen", "supercharge", "elevate", "leverage", "journey" (as a metaphor) | Specific nouns and numbers |
| "Get started for free", "Unlock your potential" | Not applicable to this site |
| 3D blob illustrations, laptop or phone mock-ups in the hero | Photograph of the drone |
| A drop shadow on every card | No shadows (except the partner form) |
| Glassmorphism on everything | Glass only on the command palette and floating contact sheet |
| Spinners | Skeleton text, blur-up images, or exhibit poster frames |
| Icons from mixed sets | Lucide only |
| Centred everything | Left-aligned grid |
| Grey text on grey | See colour rules |
| Emoji in UI or copy | None |
| Stock photography | `assets/` only |
| Gradient text | None |
| Rounded-everything (24px+ radii) | 14px buttons, 10px cards, 0 on bands |
| Fake browser chrome or terminal windows | None |
| Logo walls or "Trusted by" strips | Only with proof (see Truth rules) |
| Countdown timers, "limited spots" | None |

---

## Part F. Style exhibits: where each visual technique goes

Each technique appears **once**, in the place listed, and nowhere else. This is what makes the site feel designed rather than generated: every effect has a job.

| Technique | Where | Job it does |
|---|---|---|
| Liquid glass | Hero lens over the drone photo; header background after scroll | Lets the visitor inspect the hardware |
| Kinetic type | Hero h1 | Turns the promise into motion once |
| Split-flap display | Proof bar under the hero | Makes verified numbers feel like a departures board |
| Isometric | "How a mission runs" system diagram | Shows the scout, operator, delivery drone and drop zone in one space |
| Wireframe 3D | Delivery-drone exhibit on `/technology` and the home "Hardware" section | Lets visitors rotate the drone and see its parts |
| Blueprint | Hardware band with the hand-drawn wiring diagram | Shows the engineering in its own medium |
| Neon glow | ABORT state of the mission simulator only | Makes refusal the loudest thing on the page, because refusal is the safety feature |
| Particles | Drop-accuracy instrument | Shows measured drop error as scatter you can feel |
| Halftone | Build-history photos | Archival look for the 2024 workbench |
| Comic book | Failure log (3 panels) | Honest failures told with energy |
| Retro VHS | Test-flight tape archive (rendered only when videos exist) | Raw footage framed as raw footage |
| Holographic | CREST Gold Award card | Makes the one verified award feel like a physical certificate |
| Bauhaus | Roadmap | Four stages as primary shapes and blocks |
| Gradient mesh | "Become a pilot partner" band background | The one warm moment on the page |
| Neo-brutalism | Partner enquiry form | Says "this is a working form" with thick borders and hard shadows |
| Glassmorphism | Command-palette search overlay and floating contact sheet | UI layer floating above content |
| Liquid morph | Theme toggle icon (sun ↔ moon path morph) | Micro-delight in a control |
| ASCII art | Footer drone and 404 page | Engineer humour |
| Art deco | `/press-kit` page header frame | Formal "official materials" feel |
| Pixel art | Favicon (32×32 pixel drone) | Recognisable at 16px |
| Clay 3D, dithering | **Not used** | Clay renders read as AI output; dithering is on the banned list |

### Exhibit specifications

**Liquid glass hero lens.** The hero is a full-bleed photograph (`assets/photos/drone-built.jpg`, focal point at the Pixhawk, `object-position: 58% 45%`). A 220px circular lens (160px on touch) follows the pointer on desktop. Inside the lens, the photo is magnified 1.6× with barrel distortion, a 1px specular rim, and 1.5px chromatic separation at the edge. Build it as a WebGL2 fragment shader on a canvas layered over the `<img>`, with the image as a texture. Uniforms: `uMouse`, `uRadius`, `uZoom=1.6`, `uDistort=0.35`. On touch devices the lens sits still over the flight controller and can be dragged. Static state (reduced motion, no WebGL or print): no lens, the photo alone. The `<img>` stays in the DOM for the LCP and for screen readers.
Alt text: "The SkyRelief delivery drone: an F450 quadcopter with red and white arms, a GPS mast, a Pixhawk flight controller and a 3DR telemetry radio."
The header becomes liquid glass after 80px of scroll: `backdrop-filter: blur(14px) saturate(1.4)`, a 1px top highlight `rgba(255,255,255,.08)`, and a background of `color-mix(in oklab, var(--bg) 72%, transparent)`. Fallback without backdrop-filter support: a solid `--bg`.

**Kinetic h1.** Text: "We check the ground before we drop the aid." On load, each word rises 12px and resolves its variable weight from 300 to 800 over 700ms, staggered 60ms. It runs once and is never repeated. On desktop, letters within 120px of the pointer shift `wdth` from 118 to 125. Static state: the final text.

**Split-flap proof bar.** One row of five cells on desktop, a 2×3 grid on mobile (fifth cell full width). Each cell has a split-flap readout (JetBrains Mono 600, `clamp(28px, 4vw, 48px)`) and a plain label underneath (Archivo 15px, `--ink-2`). Characters flip through A–Z and 0–9 to their final value over 900ms with 40ms per character, the first time the bar is 50% in view. Never repeat. Use CSS 3D `rotateX` on top and bottom halves. Each cell links to its proof on `/evidence`.

| Readout | Label | Links to |
|---|---|---|
| `CREST GOLD` | CREST Gold Award, project GO-0000013393 | `/evidence#crest-email` |
| `STAGE 2` | Conrad Challenge 2026-27: advanced to the Innovation Stage | `/evidence#conrad-email` |
| `231 H` | Hours of logged build and test work, Aug 2024 to Aug 2025 | `/evidence#build-log` |
| `19/20` | Test deliveries landed in the target zone | `/evidence#flight-videos` |
| `0.6 M` | Drop error at a 1 m release height | `/evidence#drop-error` |

Static state: final values shown. Screen readers get each cell as plain text ("CREST Gold Award, project GO-0000013393"), with the flap characters `aria-hidden`.

**Isometric system diagram.** A hand-built SVG at a 30° isometric projection on a single ground tile, about 1100×560. It shows: the scout drone (small ducted quad) at the upper left with a dashed FPV beam to the ground station; the ground station (a laptop on a folding table plus an operator figure with a transmitter) at the centre front; the delivery drone above the drop zone at the right; and the drop zone (a circle marked on uneven ground with a small figure **outside** the circle). Flat fills in `--bg-2` and `--line` with `--signal` only on the delivery path. Five labels sit on leader lines in Archivo 15px, set in HTML over the SVG so they stay crisp and translatable. Below it, five steps run as a horizontal list (a vertical list on mobile). The steps are headings, **not numbered badges**:
- **Scout.** A pilot flies the small scout drone over the area and streams live video and LiDAR distance to the ground station.
- **Assess.** The operator checks the drop zone for three things: how flat it is, what the surface is, and how close the nearest obstacle is.
- **Approve or abort.** The operator gives a go or calls the mission off. Nothing flies without that decision.
- **Deliver.** The delivery drone flies to the approved point on GPS, using its LiDAR to keep clear of obstacles.
- **Release.** Over the zone, a servo slides the latch rod back and the package drops.
Hovering or focusing a step highlights its part of the diagram (opacity 1 against 0.35 for the rest).

**Wireframe 3D drone.** Built with three.js `LineSegments` from `EdgesGeometry` of simple primitives: a centre plate, 4 arms, 4 motor cylinders, 4 two-blade props, GPS mast and puck, a flight-controller box, and the payload latch box underneath. Lines are `--ink` at 0.85 opacity, with `--signal` for the latch. Drag to orbit (damped). It idles at a slow rotation of 6°/s only while in view and not hovered. Clicking a part shows its HTML label (the hardware list from `facts.json`) in a side panel. The canvas lazy-loads when within 600px of the viewport. Until then, and as the static state, show `assets/photos/drone-top.jpg` with the same labels as a list. No spinner: the poster image is the loading state.
Under the canvas, at 13px: "Simplified model for orientation. Proportions are approximate."

**Blueprint band (Hardware).** Background `--blueprint` with a 24px grid of `rgba(255,255,255,.07)` lines and a heavier 120px grid. Left (columns 1–6): the wiring diagram `assets/evidence/circuit.jpg`, rendered as white lines on blueprint with `filter: invert(1) hue-rotate(180deg)` and `mix-blend-mode: screen`, inside a frame with corner tick marks. It has 8 numbered hotspots (focusable buttons). Each opens a callout naming the part and its job: power distribution board, ESCs and motors, Pixhawk 2.4.8, 3DR telemetry, NEO-M8N GPS, UBEC to FPV camera, safety switch, buzzer. Right (columns 8–12): two spec lists, "Delivery drone" and "Scout drone", in JetBrains Mono 15px from `facts.json → hardware`. Caption: "Wiring diagram drawn by hand by Abhinav Patro, 2025." All text on the blueprint is `#FFFFFF` or `rgba(255,255,255,.78)` and passes AA. The light theme keeps this band blueprint blue.

**Mission simulator (with the neon abort).** Heading: "The next generation refuses to drop on old information." Left: controls. Right: a large status readout.
Controls (all real `<input>` elements, 44px targets):
- Operator approval: toggle, valid or expired.
- Age of the scene-check frame: slider 0–1000 ms, step 10, default 120.
- Person inside the drop circle: toggle.
- Ground speed: slider 0–2.0 m/s, step 0.1, default 0.2.
- Height above ground: slider 1–15 m, step 1, default 5.
Rule: release only if approval is valid, frame age ≤ 250, no person in the circle, speed ≤ 0.5 and height is between 3 and 8 m.
Readout: GO state shows "RELEASE PERMITTED" in `--go`, JetBrains Mono 600, 40px, with no glow. NO-GO state shows "ABORT: PAYLOAD HELD" in `--abort` with a neon effect (`text-shadow: 0 0 6px var(--abort), 0 0 18px var(--abort), 0 0 42px color-mix(in oklab, var(--abort) 60%, transparent)`), a one-time 2-frame flicker on entering the state, and a list of every failing condition in plain words, for example "Frame is 640 ms old (limit 250 ms)". The readout uses `aria-live="polite"`.
Under it, at 13px: "Illustration of the planned interlock logic. Design stage; not flight data."

**Drop-accuracy instrument (particles).** Heading: "Release low, land close." Left: a canvas showing a side view (release height) and a top view (landing scatter around a target with 1 m rings). Control: a slider snapping to the 8 measured heights only (1, 3, 5, 7, 9, 11, 13, 15 m). Each change releases 40 particle "packages" that fall with slight drift and land with a Rayleigh-distributed radius whose mean equals the measured error, so σ = error ÷ 1.2533. A mono readout shows "Release height 5 m, mean drop error 1.9 m". Right: a small line chart of all 8 points, with the current one highlighted. Static state: the top-view scatter for 5 m and the chart.
Under it, at 13px: "Mean errors are measured. Individual landing points are simulated from those means."

**Halftone build history.** The timeline of build phases from `data/build-log.csv`, grouped into 7 phases (copy below). It pairs with two photos, `build-bed.jpg` and `team-build.jpg`, rendered as halftone (a canvas dot screen, 6px cells, `--ink` dots on `--bg`). Hover or focus reveals the original photo through a 140px circle on desktop. On touch, a "Show photo" button toggles it. Static state: the halftone image, with the original available via the button.

**Failure log (comic).** Heading: "What broke, and what we changed." A 3-panel strip on desktop, stacked on mobile. Each panel has thick 3px ink borders, a slight 1° rotation (0° in reduced motion), a caption box in the top-left, and Archivo 800 sound-word lettering ("CRACK", "BZZT", "THUD") at most once per panel. Panels come from dated log entries:
- **2025-04-01 to 2025-04-03, "Fixing glitches".** Caption TODO from the founders: what went wrong and what fixed it.
- **2025-06-26, "Repairs to damaged parts due to test flight crashes".** Caption TODO: what crashed, why, and what changed.
- **The 1 failed delivery out of 20.** Caption TODO: what happened.
Until the founders fill in the captions, the panels show the date and log title only, with the caption box reading "Write-up coming". **Do not invent causes.** Illustrations are simple ink line drawings of the drone (reuse the wireframe silhouette) and are not cartoon characters.

**VHS tape archive.** Render this only when `src/data/videos.json` has entries; otherwise omit the section and its nav link. Each tape is a card with a CRT frame, scanlines (2px `repeating-linear-gradient`), a timestamp overlay in VT323-style mono (use JetBrains Mono, not a third font), the label "FLIGHT 07 / 2025-03-24", and a light tracking-wobble filter on hover only. It plays a YouTube embed (`youtube-nocookie.com`) in the modal.

**Holographic CREST card.** A 5:7 card with the CREST Gold mark recreated as text (no copied logo), "CREST Gold Award", "Awarded to Aarav Jalan and Abhinav Patro", "Project GO-0000013393", and the assessor quote. The foil is a `conic-gradient` of `#FF5B1F, #FFD166, #6EE7F9, #A78BFA, #FF5B1F` at 0.22 opacity with `mix-blend-mode: color-dodge`, moving with pointer position. The card tilts up to 8° (`perspective: 900px`) with a specular highlight that follows the pointer. On mobile, use device orientation only if permission already exists; never prompt. Otherwise use a slow 12s sheen loop that pauses off-screen. Static state: a flat card with a fixed foil angle. Next to it sits the Conrad card: plain, no foil, a 1px border, same size. "View email" links to the evidence item.

**Bauhaus roadmap.** Four blocks on a strong grid, each with one primary shape (circle, square, triangle, half-circle) in `--signal`, `--ink` or `--blueprint`, and a heading plus a sentence:
- **Built and flown (2024-25).** Two drones, 20 test deliveries, drop-error data, CREST Gold.
- **Build the safety layer (TODO: target date).** Frame-fresh interlock and single-use release, bench-tested first.
- **Try to break it (TODO: target date).** Fault-injection tests: stale video, people entering the zone, lost links, double release commands.
- **Supervised field pilots (TODO: target date).** With partner agencies, under DGCA rules, with an adult certified remote pilot.
Mark the first block "Done" in plain text. The others say "Planned".

**Gradient-mesh partner band.** The background is 4 large radial gradients (`--signal` at 35%, `#FFB38A` at 25%, `--bg-2`, `#3A1D12`) drifting very slowly (60s), clipped to the band. Text sits on a solid `--bg` panel at columns 1–7 to keep contrast at AA. Static state: a still mesh.

**Neo-brutalist partner form.** 3px `--ink` borders, a hard `6px 6px 0 var(--ink)` shadow, no radius, Archivo 650 labels above fields, and 16px inputs with 52px height. Focus fills the field background with `color-mix(in oklab, var(--signal) 14%, var(--bg))`. The submit button is a `--signal` block with the same hard shadow. Pressing it shifts the button 3px and shrinks the shadow to 3px.

**Glass command palette and floating contact sheet.** `backdrop-filter: blur(18px) saturate(1.5)`, background `color-mix(in oklab, var(--bg) 70%, transparent)`, a 1px `rgba(255,255,255,.12)` border, 12px radius. Fallback without support: a solid `--bg-2`.

**ASCII drone.** About 18 lines of ASCII art of an X-frame quad seen from above, in JetBrains Mono 12px, `--ink-2`, `aria-hidden="true"`, centred in the footer above the legal line. The 404 page uses the same drone tilted, with the text "This page lost GPS lock. Our drones have a buzzer for that; this page doesn't." and links to Home and Evidence.

**Art-deco press-kit header.** Thin double rules in `--ink`, stepped corner ornaments drawn in SVG, the title set in Archivo `wdth 125 wght 700` uppercase with +0.04em tracking. This is the **only** tracked uppercase on the site.

**Pixel favicon.** A 32×32 pixel-art top-down X-quad in `--signal` on transparent, plus an SVG favicon version and a 180×180 apple-touch icon.

---

## Part G. Pages and copy

Use this copy verbatim unless a fact in `facts.json` changes. Keep British English spelling (colour, organisation).

### Global header (all pages)
Left: wordmark "SkyRelief Sentinel" (Archivo `wdth 112 wght 800`, 20px). Right on desktop: Mission, Hardware, Results, Team, Evidence, then a search button with the hint "Search ⌘K" (Ctrl K on Windows), the theme toggle, and the primary button "Become a pilot partner". On mobile: wordmark, search icon and menu button.

### Home `/`

**Hero** (full-bleed photo, h1 bottom-left over a bottom-weighted solid scrim of `--bg` at 70%; no blur, no glow):
- h1: "We check the ground before we drop the aid."
- Lead (max 52ch): "SkyRelief Sentinel is a two-drone system built by students in Ahmedabad. A scout drone streams the drop zone to an operator, the operator approves the drop, and a delivery drone flies the supplies in."
- Buttons: "Become a pilot partner" (primary, goes to `/partners#form`) and "See the evidence" (secondary, goes to `/evidence`).

**Proof bar:** the split-flap exhibit.

**Problem** (`id="problem"`), h2: "When the road is gone, help waits on the other side."
Body: "Floods and landslides in India regularly cut off villages from the roads that supplies arrive on. Helicopters are scarce and expensive, and sending responders across unstable ground puts more people at risk. Small drones can carry light, urgent supplies over the gap. The hard part is the drop zone: a patch that looked safe an hour ago may now be flooded, sloping or crowded."
TODO slot: one statistic with a linked primary source (NDMA, IMD or a named news report) may be added here by the founders. If none is supplied, ship without it.

**How a mission runs** (`id="mission"`): the isometric diagram and five steps.

**The safety layer we are building next:** the mission simulator. Intro paragraph: "Our prototype relies on the operator's judgement at the moment of release. The next generation adds two safety designs. A frame-fresh interlock will only power the release when the operator's approval is still valid and the camera frame is a fraction of a second old. A single-use release will hold energy for exactly one drop, so a software fault can't cause a second one." Then a "Design stage" label in plain text.

**Hardware** (`id="hardware"`): the blueprint band, followed by the wireframe drone with the scout photo (`scout.jpg`) and the latch photos (`cad.jpg`, `servo.jpg`) in a 3-image row with captions:
- CAD: "Latch support modelled in CAD, March 2025."
- Servo: "Built latch: an MG90S servo slides a rod back to release the package."
- Scout: "The scout drone: a ducted carbon-fibre quad, flown manually for reconnaissance."

**Results** (`id="results"`), h2: "What the tests showed."
Body: "We flew 20 delivery test flights. In 19 of them, the payload released and landed in the target zone. We also measured how far packages land from the target at different release heights. The lower the release, the closer the landing." Then the drop-accuracy instrument. Then a short limits list, h3 "What it can't do yet", from `facts.json → limits`. Then: "We are re-measuring thrust and endurance on a thrust stand before publishing those figures."

**Failure log:** the comic exhibit.

**Build history** (`id="history"`), h2: "Thirteen months, 63 work sessions, 231 hours." Use the halftone photos and these phases:
- **Aug to Sep 2024.** Read published work on delivery drones, modelled both drones in CAD, sourced and bench-tested parts.
- **Oct to Dec 2024.** Assembled the delivery drone, tested motors, worked through flight-software problems and loaded firmware.
- **Feb 2025.** Final calibration and first test flight.
- **Mar 2025.** Designed, built and tested the drop mechanism; 10 test flights.
- **Apr to Jun 2025.** Fixed glitches, built and calibrated the scout drone, flew advanced manoeuvres, repaired crash damage.
- **Jul 2025.** Fitted FPV cameras to both drones, integrated LiDAR, set up autonomous flight and terrain mapping.
- **Aug 2025.** Flew integrated two-drone tests, collected data and wrote the report.
Link: "Download the full session log (CSV)".

**Honours** (`id="honours"`), h2: "Recognised so far." Show the holographic CREST card and the plain Conrad card. Under the cards: "Both confirmations are in the evidence locker."

**Team** (`id="team"`), h2: "The people building it."
- Group 1, "Founders": Aarav Jalan and Abhinav Patro. Bio for both: "Designed, built and flew the original two-drone prototype together, logging 231 hours between August 2024 and August 2025. Awarded the CREST Gold Award for the project." Abhinav's card adds: "Drew the delivery drone's wiring diagram by hand." Photo: TODO. Until confirmed, use `team-build.jpg` as a shared founders image spanning both cards, with no individual photos.
- Group 2, "Founding members": Arjun Bhandari, Amanat Parekh and Veer Patel, with their photos from `assets/team/`, schools from `facts.json`, the proposed SkyRelief role (TODO: confirm) and one line on ReWorth: "Also co-founded ReWorth, a temple flower-waste recycling venture in Ahmedabad", linked to its site.
- Coach: Kavita Jalan, "Team coach", no photo, text-only card.
- Team cards: 10px radius, 1px `--line` border, no shadow. Photos 4:5, `object-fit: cover`, faces at the upper third. Hover shows the photo in full colour; by default it's at 0.9 saturation. No social icons.

**Validation** (`id="validation"`): data-driven from `src/data/validation.json`. Empty state copy: h2 "Looking for pilot partners and reviewers." Body: "We haven't signed any pilot agreements yet. If you work in disaster response, humanitarian logistics or drone research and would review our design or host a supervised trial, we would like to hear from you." Button: "Become a pilot partner". When entries exist, each card shows name, title, organisation, a quote of at most 30 words and "Read the letter (PDF)", grouped as Agencies, NGOs, Researchers and Companies.

**Partner band:** gradient mesh, h2 "Help us test this where it matters." Body: "We're looking for disaster-response agencies, NGOs, hospitals and researchers to review the design and host supervised trials." Buttons: "Become a pilot partner" and "Download the support-letter template".

**FAQ** (`id="faq"`): `<details>`/`<summary>` items with a Lucide chevron that rotates 180° on open (240ms). One open at a time on mobile only. Items:
- **Is this a product I can buy?** No. It is a student-built prototype. We are looking for partners to help us test it safely before anything else.
- **Who flies the drones?** In testing, the scout drone is flown manually and the delivery drone flies itself on a planned route. Under India's Drone Rules, flights outside approved research premises need a pilot with a DGCA Remote Pilot Certificate, so an adult certified pilot will be in command for any field trial.
- **What can it carry?** Light packages such as first-aid kits or medicines. We're re-measuring the exact payload limit on a thrust stand.
- **What happens if the drop zone isn't safe?** The operator aborts the mission. The next-generation interlock will also refuse to release on its own if its checks fail.
- **Is it safe to drop things from a drone?** Only over a cleared zone with no people in it. All our tests used dummy payloads on empty ground.
- **How can my organisation help?** Review our design, write a letter of support if you think it's worth testing, or host a supervised trial. The form on the partners page takes two minutes.
- **Are you a company?** Skylab Dynamics is a student team entered in the Conrad Challenge 2026-27. It isn't a registered company yet.

**Footer:** ASCII drone; columns: Project (Mission, Hardware, Results, History), Evidence (Evidence locker, Press kit, Privacy), Contact (team email with a copy button, Instagram TODO). Bottom line: "© 2026 Skylab Dynamics. Built by students in Ahmedabad. Last updated {build date, e.g. 12 December 2026}."

### `/evidence`
h1 "Evidence locker." Lead: "Every number on this site links here. If you can't find the proof for a claim, tell us and we'll remove the claim." Then a filterable, searchable table from `evidence.json` with columns Type, Title, Date and View/Download. Filter chips are toggle buttons (not pills above a headline) for each type. Each row has an `id` anchor matching its `id`. Images open in a modal lightbox with alt text as the caption; CSVs open in a modal table preview with Copy and Download. TODO rows show "Coming soon" and are excluded from search. Footer note: "Facts last checked {facts.last_verified}."

### `/technology`
The full wireframe exhibit, the blueprint band, the hardware lists and the two next-generation designs (each with a "Design stage" label and a simple SVG block diagram), plus a link to download the 5-page Concept and Prototyping Guide PDF from `docs/`.

### `/partners`
h1 "Partner with us on a supervised trial." Sections:
- **What a pilot involves:** a 1–2 day supervised trial on a cleared site, run under DGCA rules with an adult certified pilot, dummy payloads first, and a shared report afterwards.
- **What we need from you:** a site, a point of contact, and honest feedback.
- **What you get:** a written test report, flight data, and early access to the system.
- **Letter of support:** Download the template (generate `public/press-kit/support-letter-template.docx` from `docs/support-letter-template.md`) with a "Copy template text" button.
- **Form:** see Part H.

### `/press-kit`
Art-deco header. Downloadable items: the one-page brief (`docs/SkyRelief Sentinel Innovation Brief (verified).pdf`), logo SVG and PNG, the team photo set, the hardware photo set, and a 50-word and 150-word description, each with a Copy button.
- 50 words: "SkyRelief Sentinel is a two-drone disaster-relief delivery system built by Skylab Dynamics, a student team in Ahmedabad, India. A scout drone streams the drop zone to an operator, who approves the drop before a delivery drone flies supplies in. The project earned a CREST Gold Award."
- 150 words: write from `facts.json` only, covering what it is, how it works, the test results (19 of 20, drop error), the honours, the team and the call for pilot partners.

### `/privacy`
Plain text covering: no tracking cookies; Plausible counts visits without cookies or personal data; form messages go to the team inbox via Formspree and are used only to reply; UTM parameters are stored only in the session to see which link brought you; theme and cookie-note choices live in your browser's localStorage; contact address for deletion requests.

### `/404`
ASCII drone exhibit, as specified.

---

## Part H. Partner enquiry form

**Fields** (label above field, help text below in `--ink-2`, error text below in `--abort` with a Lucide alert icon):

| Field | Type | Rules |
|---|---|---|
| Your name | text, `autocomplete="name"` | Required. Trim. 2–80 characters after trim. Any Unicode, including emoji and Arabic. Whitespace-only fails with "Please enter your name." |
| Organisation | text, `autocomplete="organization"` | Required. 2–120 characters after trim. |
| Your role | text, `autocomplete="organization-title"` | Optional. Up to 80 characters. |
| Email | email, `autocomplete="email"`, `inputmode="email"` | Required. Trim. Must match a sensible email pattern and be at most 254 characters. Errors: blank gives "Please enter your email so we can reply"; invalid gives "That email doesn't look complete. Check for a missing @ or domain." Apple "Hide My Email" relay addresses are valid. |
| I'm interested in | select | Required. Options: Hosting a supervised trial, Writing a letter of support, Reviewing the design, Media enquiry, Something else. |
| Organisation type | select | Optional. Options: Disaster-response agency, NGO, Hospital, University or research lab, Company, Media, Other. |
| Message | textarea, 6 rows, auto-grow to 14 | Required. 20–2,000 characters after trim. Live counter "312 / 2,000" via `aria-describedby`; turns `--abort` past the limit. Pasting 5,000 words is allowed into the box but blocks submit with "Please shorten your message to 2,000 characters (it's 31,402 now)." Never silently truncate. |
| Consent | checkbox | Required: "Skylab Dynamics can reply to me by email about this enquiry." |
| Website | text, hidden honeypot | Must stay empty. If filled, show success and don't send. |
| utm_* and landing page | hidden | Filled from sessionStorage (Part I). |

**Behaviour.**
- Validate each field on blur, and the whole form on submit. On a failed submit, show an error summary box at the top ("There are 2 problems with your enquiry") listing anchor links to each field, and move focus to it. Fields with errors get `aria-invalid="true"`.
- Submit opens a **confirmation modal**: "Send this enquiry to Skylab Dynamics?" with a summary of name, organisation, interest and the first 140 characters of the message, plus the buttons "Send enquiry" and "Edit". The modal traps focus, closes on Esc and returns focus to the submit button.
- On confirm, disable the submit button, change its label to "Sending…" with an animated ellipsis (not a spinner), and send one request with an idempotency key (UUID). Repeated taps do nothing.
- Timeout after 15s, which shows the error state.
- **Success state:** the form is replaced by a panel with h2 "Thanks, {first name}. Your enquiry is with us." and the text "We reply within 3 working days from {team email}. Check your spam folder if you don't see it." Buttons: "Send another enquiry" and "Back to the evidence". Move focus to the h2. Clear the draft.
- **Error state:** the form stays filled, and a banner above the button reads "Your enquiry didn't send. Your answers are still here. Check your connection and try again, or email us at {team email}." It has a "Try again" button and a Copy-email button.
- **Offline:** if `navigator.onLine` is false at submit, or an `offline` event fires mid-request, show "You're offline. We'll keep your answers here until you're back." Do not lose input.
- **Drafts:** save to sessionStorage on every input (debounced 300ms) and restore on load, including after the back button or a refresh. Show "Draft restored" with a "Clear" link.
- If the environment variable is missing, the form renders disabled with "Our enquiry inbox isn't connected yet. Email us at {team email}."

---

## Part I. Feature specifications

| Feature | Specification and acceptance criteria |
|---|---|
| Dark mode toggle | A button in the header with a liquid-morph sun/moon icon, `aria-pressed`, label "Switch to light theme" or "Switch to dark theme". Stores the choice in localStorage key `sr-theme`, inside try/catch. An inline head script sets `data-theme` before first paint, so there is no flash. Respects `prefers-color-scheme` until the user chooses. |
| Cookie note | We set no tracking cookies, so this is a small non-blocking note at bottom-left on first visit: "We don't use tracking cookies. We count visits anonymously." with buttons "OK" and "Privacy" (a link). Stored in `sr-cookie-note=dismissed`. Never covers the floating contact button or the form submit; on mobile it sits above both, full width, 16px from the edges. Not shown when JS is off. |
| Full site search | Pagefind, opened by the header button, ⌘K/Ctrl K, or "/" when focus isn't in an input. Uses the glass command-palette overlay with an input at the top, results below (page title plus excerpt with the match highlighted), ↑/↓ to move, Enter to open, Esc to close. Shows recent searches (sessionStorage), a "No results for 'x'. Try 'latch', 'CREST' or 'drop error'." state, and loads its index lazily on first open. Indexes all pages, evidence titles and FAQ answers. |
| Scroll-to-top | Appears after 2 viewport heights of scroll, bottom-right, stacked 12px above the floating contact button. 44px square, Lucide arrow-up icon, label "Back to top". Smooth scroll unless reduced motion. Focus moves to the skip-link target after scrolling. |
| Mobile menu | Below 960px. A full-height sheet from the right with the nav links in Archivo 28px, then the primary button, then search and the theme toggle. Focus trap, Esc closes, body scroll lock, `aria-expanded` on the button, and it closes on link click and on resize above 960px. |
| Loading | No spinners anywhere. Hero uses a blur-up LQIP to a sharp image in 400ms. 3D and canvas exhibits show their static poster until ready. Search shows 3 skeleton rows during the index fetch. The form shows "Sending…". |
| Hover states | Every link, button, card, tab, chip, hotspot and FAQ summary has distinct hover, focus-visible and active states. Cards change border colour to `--ink` with no lift and no shadow. Hover states are disabled under `(hover: none)`. |
| Scroll progress bar | 2px `--signal` bar fixed to the bottom edge of the sticky header, showing page scroll %, `aria-hidden`. Hidden on pages shorter than 2 viewports. |
| Copy buttons | Used for the team email, press-kit descriptions, the support-letter template and evidence CSV previews. Uses `navigator.clipboard.writeText` from the click handler, with a fallback that selects the text and shows "Press Ctrl C to copy". Shows "Copied" for 2s via `aria-live="polite"`. |
| Print stylesheet | `print.css`: hides the header, footer nav, floating buttons, cookie note and canvases. Shows the exhibits' static images. Black on white, Archivo 11pt, URLs printed after external links, page break before each h2, no backgrounds. Evidence table prints in full. |
| Sticky header | 72px tall, shrinking to 60px after 80px of scroll and becoming liquid glass. Hides on scroll down after 400px and shows on scroll up. Always visible while the mobile menu or search is open, or when focus is inside it. No hide/show under reduced motion. `scroll-padding-top: 80px`. |
| Skip link | The first focusable element: "Skip to main content", visible on focus at top-left, jumping to `<main id="main" tabindex="-1">`. |
| Password visibility toggle | **Not built in v1. The site has no accounts.** If a partner login is ever added, use a button inside the field with `aria-pressed`, labelled "Show password" or "Hide password", that keeps the cursor position. |
| UTM tracking | On first landing per session, read `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content` and `ref`, plus `document.referrer` and the landing path. Store first-touch values in sessionStorage `sr-utm`. Never rewrite the visible URL. Strip query strings from the canonical tag. Send them as hidden form fields and as Plausible custom props. |
| Form success and error states | See Part H. |
| Confirmation modals | Form send (Part H) and "Clear draft". Native `<dialog>` with `showModal()`, a 40% `--bg` backdrop, focus trap, Esc to close, and focus returned to the trigger. |
| Last updated dates | Footer shows the build date, formatted with `Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Asia/Kolkata' })`, so changing the visitor's time zone doesn't change it. `/evidence` shows `facts.last_verified`. |
| Expandable FAQ | `<details>`, as in Part G. Works without JS. `#faq-<slug>` deep links open the right item. |
| Floating contact button | Bottom-right, 56px circle in `--signal` with a Lucide mail icon and the label "Contact the team" (visually hidden text plus a tooltip on hover). Opens the glass contact sheet: the email with a Copy button, a "Become a pilot partner" link and "Usual reply time: 3 working days". Hidden on `/partners` while the form is in view, and when the mobile menu is open. Sits clear of the iOS home indicator using `env(safe-area-inset-bottom)`. |

---

## Part J. Accessibility, international users and performance

- Meets WCAG 2.2 AA. Every image has the alt text from `evidence.json`; decorative SVG gets `aria-hidden`. Exhibits are operable with the keyboard. Canvases have a text equivalent next to them.
- Heading order is strict (one h1 per page), and landmarks are `header`, `nav`, `main` and `footer`.
- Text resizes to 200% browser zoom and to iOS Dynamic Type at its largest setting without overlap or horizontal scroll. Use `rem` for type and avoid fixed heights on text containers.
- RTL: test with `<html dir="rtl">` and in Chrome-translated Arabic. Layout mirrors correctly because of logical properties; numbers and mono readouts stay LTR (`unicode-bidi: isolate`).
- `lang="en-GB"` on the root.
- Budgets on a throttled "Slow 4G" Moto G Power profile: LCP ≤ 2.5s, CLS ≤ 0.05, INP ≤ 200ms, home-page JS ≤ 120 KB gzipped before three.js loads, total home weight ≤ 1.6 MB at first view. Lighthouse ≥ 95 on Performance, Accessibility, Best Practices and SEO, on mobile.
- On very slow data (`navigator.connection.saveData` or `effectiveType` of 2g/3g), skip the WebGL lens and the 3D, and show their posters.
- With JS off, all content and links remain readable. Only exhibits, search and the form degrade; the form then shows the email address.

---

## Part K. Torture tests (run all before calling it done)

Record each result as pass or fail in `QA.md` with the device, browser and a screenshot.

| Test | Expected result |
|---|---|
| Tap "Send enquiry" twice quickly | Exactly one request; the button is disabled after the first tap |
| Leave email blank and submit | Inline error plus error summary; focus moves to the summary |
| Name is a single space | "Please enter your name." |
| Emoji in name ("Aarav 🚁") | Accepted, and shown correctly in the success message |
| Paste a 5,000-word message | Counter shows the overflow; submit is blocked with an exact count; nothing is truncated |
| Airplane mode mid-submit | Offline or error state; all answers kept |
| Press back during the confirmation modal | Modal closes, form still filled, no navigation |
| Leave the page mid-form and come back | Draft restored with the "Draft restored" note |
| Rotate phone on every page | No overflow, the 3D canvas resizes, the menu stays usable |
| Text size at maximum (iOS) and 200% zoom | No overlap, no horizontal scroll, buttons still tappable |
| Switch to dark mode, light mode and system | All three read well, including the blueprint band and both award cards |
| Galaxy Z Fold cover screen (≈ 344px wide) and 320px wide | One column, split-flap cells wrap, no clipped text |
| Unfolded foldable (≈ 884px) and iPad split view | Layout uses the tablet breakpoint cleanly |
| Deny every permission | Nothing on the site asks for permissions; the CREST card uses its sheen fallback |
| Apple "Hide My Email" address in the form | Accepted |
| Change the device time zone | Footer date doesn't change |
| Browser translated to Arabic or `dir="rtl"` | Layout mirrors, numbers stay readable, nothing overlaps |
| Slow 3G throttle | LCP image arrives first, no spinners, posters shown for heavy exhibits |
| Open on two devices | No shared state is expected; each works independently |
| Reduced motion on | No movement anywhere except instant state changes |
| Keyboard only, from the skip link to the footer | Every control reachable, visible focus, no traps except open modals |
| VoiceOver (iOS) and NVDA (Windows) | Proof bar, simulator status and form errors are announced correctly |
| JS disabled | All copy readable, FAQ works, form shows the email fallback |
| Print the home page and `/evidence` | Clean black-on-white output with URLs |
| `?utm_source=whatsapp&utm_campaign=ndma` landing | Values appear in the form submission; canonical URL is clean |
| Search for "latch", "CREST", "drop error" and "xyz" | Correct results, and a helpful empty state for "xyz" |
| Delete localStorage mid-session | Site still works; theme falls back to system |
| Quit halfway through onboarding, Sign in with Apple, account deletion, checkout back button | **Not applicable: the site has no accounts, onboarding or checkout.** Note it as N/A in `QA.md` |

---

## Part L. SEO and sharing

- `<title>` per page, for example "SkyRelief Sentinel: two-drone disaster-relief delivery" or "Evidence locker | SkyRelief Sentinel". Meta descriptions under 155 characters, written from facts only.
- Open Graph image 1200×630 per page: the hero photo cropped, the wordmark, and one line ("Built and tested by students in Ahmedabad"). No unverified numbers.
- JSON-LD: `Organization` (name Skylab Dynamics, `sameAs` for Instagram if supplied), plus `Person` entries for the founders without email or birth date. Do not add `award` entries other than the CREST Gold Award and the Conrad stage.
- `robots.txt`, `sitemap.xml` and a clean canonical with no query strings.

---

## Part M. Placeholders

Every TODO in `facts.json`, `evidence.json` and this prompt must be:
- In dev: shown as a dashed `--signal` box saying "TODO: {what is needed}".
- In production builds: the containing element is omitted entirely, unless this prompt gives a specific fallback. The build prints a list of every omitted TODO to the console so the team knows what to supply.

Items the team still has to supply: the team email, domain, Instagram URL, founder portraits (confirm which file in `assets/team/unconfirmed/` is which person) and Abhinav's school, the CREST award date, the IRIS outcome, the 20 test-flight videos, failure-log captions, roadmap dates, confirmed SkyRelief roles for the founding members, the definition and size of the "target zone".

---

## Part N. Order of work and definition of done

1. Scaffold Astro, tokens, base styles, layout, header, footer, skip link and theme script. Commit.
2. Build every section's static content and copy with **no exhibits**. Check the site reads completely with JS off. Commit.
3. Add the features in Part I. Commit.
4. Add the exhibits in Part F one at a time, each with its static state first. Commit after each.
5. Build the form (Part H) and test every state.
6. Add search, SEO and print.
7. Run `scripts/slop-lint.sh`, Lighthouse and the Part K torture tests, and write `QA.md`.
8. Produce a `CHANGES.md` that lists any place you deviated from this prompt and why. Deviations need a reason grounded in a bug, browser limit or accessibility problem, not taste.

**Done means:** slop-lint passes, Lighthouse ≥ 95 on all four categories on mobile, every Part K row is pass or N/A, every number on the site traces to `facts.json`, and no item from `excluded_until_proven` appears anywhere in the built `dist/` folder (the lint checks this).
