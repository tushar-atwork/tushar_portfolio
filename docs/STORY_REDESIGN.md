# A Day in the Life of Tushar: redesign plan

Status: **for design review. No code has been changed.** Dated 2026-12-12.

## 0. Read this first

### What the reference does (observed on the live site, desktop, headless Edge)
- A logo preloader with a percentage, then a full-screen scene.
- Very little UI: logo top left, one link top right, a chapter counter on the right edge, a cursor ring.
- One hero object per chapter, a short interaction prompt ("TAP"), and camera flights between chapters.
- A long scroll: about 33 screen heights.
- It has no character. The capture stopped partway (the browser tab crashed), so later chapters were not seen.

We borrow: full-bleed scene, minimal UI, chapter counter, one clear subject per chapter.
We do not copy: the blocking preloader (you asked for nothing unskippable) or the 33-screen length.

### Where the brief and the project differ

| Brief says | Project has | Plan |
|---|---|---|
| Keep Drei, Motion, Zustand | Drei and Motion are not installed. Zustand is in `node_modules` but not in `package.json` | Do not add any of them. `GLTFLoader` and `AnimationMixer` ship with Three.js; UI motion is CSS |
| Show Next.js, MySQL, PHP | Not among the 17 published skills | The scene shows whatever is published. Add them in admin only if you use them |
| Professional project work and collaboration | One experience entry (Web Developer Intern, IMTS Institute, Jul 2026 to present), no highlights | Show that entry only. No project is presented as employer work |
| A personal lunch moment | No personal content in the CMS | One editable caption with a neutral default |
| All text editable | No fields for story titles, captions or the closing line | Add one optional `story` field to Settings (section 9) |

Content above was read from the local development database. Production content was not checked.

### Before Phase 1
1. **Commit the current working tree.** It has uncommitted changes (including removal of the old `/universe` route).
2. **Confirm the exposed Atlas password was rotated.** `PROJECT_STATUS.md` records it as pushed to a public repository.
3. **Install Blender.** It was not found in `Program Files` or on `PATH`.

---

## 1. Visual storyboard

One place: a small apartment seen as a cutaway (no roof, no front wall). The day is a loop that ends in the bed where it began.

```
   TOP VIEW (metres)                                   z = -4
   +-------------------+-------------+--------------------+
   |  BED        window|  BATHROOM   |  KITCHEN           |
   |  [==]        |||  |  sink+mirror|  coffee   [table]  |
   |  nightstand       |             |                    |
   +---------   -------+----   ------+-----------   ------+
   |                                                      |
   |   whiteboard          DESK [_laptop_] lamp   shelf   |
   |                         chair            (projects)  |
   +------------------------------------------------------+
   x = -6                     x = 0                  x = +6   z = +2
```

The clock is the navigation: each chapter is a time of day.

| # | Time | Frame | Character | Light | Content on screen |
|---|---|---|---|---|---|
| 1 | 06:30 | Bedroom, blinds closed, phone glowing | Asleep, stops alarm, sits up, opens curtains | Blue, then warm sunrise floods in | Name, headline, identity, avatar, resume |
| 2 | 07:15 | Mirror, then coffee counter | Brushes teeth, pours coffee | Clean morning white | About (bio, including education) |
| 3 | 09:00 | Desk, three-quarter view | Sits, opens laptop, types | Bright daylight | Skills by category |
| 4 | 11:00 | Desk and whiteboard | Sketches, talks on a call | Neutral noon | Experience |
| 5 | 13:30 | Table by the window | Eats, leans back, looks outside | Warm, soft | One personal line |
| 6 | 15:00 | Desk, holograms above the laptop | Manipulates a node graph | Late afternoon, cool screen glow | "Learning and experiments": AI projects and AI skills |
| 7 | 19:00 | Desk, shelf wall behind becomes a gallery | Browses, points, types | Orange sunset to dusk, lamp on | Projects, GitHub, LinkedIn |
| 8 | 23:00 | Desk, then bed | Closes laptop, lamp off, sleeps | Moonlight | Contact links, form, closing line |

Frame composition (desktop): character and set fill the right 60%; text sits in the left 40% directly on the scene with a soft gradient behind it, not in cards.

```
 1  06:30                           3  09:00
 +---------------------------+      +---------------------------+
 | Tushar            06:30 . |      | 09:00                   . |
 | Kumar           ___|||    |      | Developer      [term]   . |
 | Software       /  o \ ||| |      | mode              o   [<>]|
 | Developer     [======]    |      | React  Node      /|\_[=]  |
 | scroll to wake up         |      | ...              / \      |
 +---------------------------+      +---------------------------+

 7  19:00                           8  23:00
 +---------------------------+      +---------------------------+
 | 19:00   [P1] [P2]       . |      | 23:00        (moon)     . |
 | Projects[P3] [P4]       . |      | Say hello      zz         |
 | details     o__           |      | [ contact form ] _o____   |
 | GitHub   __/|__[=]        |      | GitHub LinkedIn [======]  |
 +---------------------------+      +---------------------------+
```

**Type and colour.** Display: Instrument Serif (timestamps and chapter titles). Body and UI: Geist. Code: JetBrains Mono. All self-hosted through `next/font`. The palette follows the clock (dawn blue, morning cream, noon white, dusk amber, night indigo) with one fixed accent. This replaces the current neon theme. No glow effects apart from the laptop and holograms.

---

## 2. Character design and asset requirements

**Look.** Stylised adult male, slightly enlarged head and hands (reads well small and on phones), matte materials, soft shading. Not photoreal.

**Needed from you:** front, side, three-quarter and full-body photos, plus hair style, facial hair, glasses or not, and favourite clothes. Likeness is judged by hair, glasses, skin tone, build and outfit more than by facial geometry.

**Outfits (same head and body):** day (tee or hoodie, jeans, sneakers) and night (tee, shorts, barefoot). The swap happens off-camera during transitions.

**Technical requirements**

| Item | Limit |
|---|---|
| Triangles (visible at once) | 25,000 desktop, 12,000 mobile level of detail |
| Skeleton | one humanoid rig, at most 65 bones, 4 influences per vertex |
| Face | morph targets: blink, eyes closed, smile, mouth open, brows up, yawn |
| Materials | at most 3 draw calls; one 1024px palette texture |
| Format | GLB, plus external WebP texture files |
| File | 900 KB transferred, including clips |

---

## 3. Animation plan

"Library" means a likely match in a CC0 animation library, to be verified in Phase 0. "Custom" must be keyframed.

| Scene | Clips in order | Source | Props animated | Face |
|---|---|---|---|---|
| 1 | sleep loop, alarm off, sit up, stretch, stand, walk, open curtains | custom except walk, stretch | phone screen, duvet, curtains, sun | closed, blink, yawn |
| 2 | walk, brush teeth, pour coffee, sip | custom except walk | toothbrush, kettle, mug, steam | neutral, smile |
| 3 | walk, sit down, open laptop, typing loop | library sit and type; custom laptop | lid, screen text, terminal panes | focused, blink |
| 4 | stand, whiteboard sketch, sit, talk on call | library talk; custom sketch | marker strokes draw in, call window | talk, smile |
| 5 | walk, sit, eat, lean back | custom except walk, sit | food, leaves outside | smile |
| 6 | typing, gesture at hologram | custom | node graph, document chunks flowing to a model | brows up |
| 7 | typing, turn chair, point at shelf | library point; custom turn | project frames light in turn, desk lamp | smile |
| 8 | close laptop, lamp off, walk, lie down, sleep loop | custom except walk, sleep | lid, lamp, duvet | yawn, closed |

About 22 clips. Rules that keep them smooth and reversible:
- Clip weights and times are **calculated from scroll position**, not started by events. The mixer gets `action.time` and `action.weight` directly, so scrolling backwards replays exactly.
- Adjacent clips overlap by 15% of the shorter one, with smooth easing (the crossfade).
- Walk-cycle time follows distance walked, so feet do not slide.
- Idle motions (breathing, blinking, steam, typing) also run on the clock, so a paused visitor still sees life.
- Props are attached to hand bones only during the clip that uses them.

---

## 4. Scroll progress and mapping

Each chapter is a real HTML `<section>` in normal page flow. The canvas is fixed behind them.

```
local  = clamp((viewportAnchor - section.top) / section.height, 0, 1)
story  = sectionIndex + local          // 0 .. 8
p      = story / 8                     // normalised 0 .. 1
state  = sample(story)                 // pure function: character, camera, light, props
```

Measuring per section keeps the animation in step when CMS text makes a section taller.

| Chapter | Anchor | p range | Height | Inside the chapter (local) |
|---|---|---|---|---|
| Wake up | `#top` | 0.000 to 0.125 | 150svh | 0-.3 sleep and alarm, .3-.6 sit and stand, .6-1 curtains |
| Ready | `#about` | 0.125 to 0.250 | 130svh | 0-.2 walk, .2-.6 brush, .6-1 coffee |
| Code | `#skills` | 0.250 to 0.375 | 150svh | 0-.25 walk and sit, .25-.4 open lid, .4-1 type |
| Work | `#experience` | 0.375 to 0.500 | 130svh | 0-.5 whiteboard, .5-1 call |
| Break | `#break` | 0.500 to 0.625 | 90svh | 0-.3 walk, .3-1 eat and rest |
| AI | `#ai-lab` | 0.625 to 0.750 | 150svh | 0-.2 sit, .2-.9 graph builds, .9-1 fade out |
| Build | `#work` | 0.750 to 0.875 | 180svh | one project frame per equal slice of .2-.85, then links |
| Night | `#contact` | 0.875 to 1.000 | 140svh | 0-.3 lid and lamp, .3-.6 to bed, .6-1 sleep; form stays usable |

About 11 screens in total.

- The rendered value chases the scroll value with damping, so fast scrolling looks continuous.
- **Shortcuts:** a right-edge rail of times (06:30 to 23:00), keyboard accessible, with chapter names. Jumping more than one chapter fades through, instead of replaying everything between.
- Existing anchors stay, so chat "show this section" links and shared URLs keep working.
- No scroll hijacking: native scrolling, no snapping.

---

## 5. Camera plan

One perspective camera. Positions and targets are joined by a Catmull-Rom curve, eased inside each transition and held still while text is being read.

| Chapter | Position (x, y, z) | Looks at | FOV | Move into the next chapter |
|---|---|---|---|---|
| 1 | -5.6, 2.6, 1.0 | bed | 32 | Push toward the window, then pan right through the doorway |
| 2 | -1.4, 1.8, 0.6 | mirror, then counter | 35 | Dolly right, then drop back to the desk |
| 3 | 2.0, 1.7, 1.8 | laptop and face | 34 | Short arc left to the whiteboard |
| 4 | -2.6, 1.8, 2.4 | whiteboard, then desk | 36 | Rise and cross to the table |
| 5 | 3.2, 2.0, -0.6 | table by window | 38 | Return behind the chair |
| 6 | 0.4, 2.1, 1.9 | hologram over laptop | 42 | Pull back to reveal the shelf wall |
| 7 | -0.2, 1.9, 3.8 | shelf wall | 40 | Lower, follow the character to bed |
| 8 | -5.2, 3.2, 1.6 | bed | 30 | Slow pull up and fade to night |

Values are starting points to tune in the greybox phase. Pointer parallax is limited to 0.1 m and off on touch.

**Day to night**, interpolated by the same scroll value:

| Time | Sky | Sun colour, intensity | Lamps |
|---|---|---|---|
| 06:30 | deep blue to peach | #ffb27a, 0.4 to 1.6 | off |
| 09:00 | pale blue | #fff1d6, 2.2 | off |
| 13:30 | clear blue | #ffffff, 2.4 | off |
| 19:00 | amber to violet | #ff7a3d, 1.0 | desk lamp on |
| 23:00 | indigo | moon #8aa4ff, 0.35 | off after chapter 8 starts |

---

## 6. 3D asset plan

**Character route (your decision)**

| Route | Quality | Cost and risk |
|---|---|---|
| **A. Recommended:** CC0 base mesh and rig, restyled to your likeness in Blender, CC0 animation library, custom clips for the rest | Good, stylised | Free. Custom clips are the weak point |
| B. Commission a 3D artist and animator | Best | Money and waiting. Same technical limits apply |
| C. AI image-to-3D from your photo | Unpredictable | Paid credits, your photo goes to an outside service, rigging and topology usually need repair |

**Honest limit:** I can build and script assets in Blender, but hand-quality character acting (brushing teeth, getting out of bed) is the hardest part of this brief. Scripted keyframes can look mechanical. Phase 2 is a quality gate: if route A is not good enough, switch to B for the character and clips only.

**Licences**
- [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html): listed as CC0.
- Quaternius base characters: licence **not yet confirmed**; check before use.
- Mixamo: usable inside a project, but avoid committing raw files to a public repository. Not used in route A.
- Ready Player Me: [shut down](https://techcrunch.com/2025/12/19/netflix-acquires-gaming-avatar-maker-ready-player-me/), not an option.
- Every asset is recorded in `public/story/CREDITS.md` with source and licence.

**Environment.** CC0 furniture kits (Kenney, Quaternius) restyled to one palette, plus custom hero props: bed and duvet, curtains, mirror, laptop, lamp, whiteboard, project frames. Ambient occlusion is baked into vertex colours.

**Optimisation and a CSP constraint.** Use `gltf-transform` at authoring time (not a runtime dependency): deduplicate, simplify, quantise. The current Content Security Policy affects the format:
- Draco, Meshopt and KTX2 decoders use WebAssembly, which the policy blocks. Use quantisation instead.
- Textures embedded in a GLB load through `blob:` requests, which `connect-src` blocks. Ship textures as separate same-origin files.

This way the security headers stay unchanged. Verify with a production build in Phase 2.

---

## 7. Mobile and fallback design

| Mode | When | What the visitor gets |
|---|---|---|
| Full | desktop with WebGL2 | everything above |
| Lite | phones, or low-memory devices | same story and character; lower detail, no shadow map, pixel ratio capped at 1.25, portrait camera framing |
| Still | reduced motion, data saver, no WebGL, lost context, or 3D switched off | one rendered illustration per chapter above the same text; no camera or character motion |

- **Lite layout (from 360px):** scene in the top 55% of the screen, text scrolls below it; bottom time rail with 44px targets.
- **Still mode is the base page.** It is server-rendered; 3D replaces the illustrations only after it has loaded. The first illustration doubles as the loading poster, so there is no loading screen.
- Reduced motion and data saver keep the existing "ask first" behaviour, with a button to turn 3D on. The existing on/off toggle stays.
- **Screen readers:** the canvas is `aria-hidden`; headings, sections and the rail carry the story. Times are read with chapter names. Project details are ordinary HTML links, never text that exists only inside the canvas.
- **Keyboard:** skip link, "Skip to content" and "Skip to contact" from the first screen.

---

## 8. Performance budget

| Measure | Budget | Today (from `PROJECT_STATUS.md`) |
|---|---|---|
| Page JS, gzip | 150 KB | 141.5 KB: only about 8 KB spare |
| Lazy 3D JS, gzip | 260 KB | 238.2 KB; particle, tunnel and bloom code is removed |
| Assets for chapters 1-2 | 1.5 MB (Lite 900 KB) | none |
| All assets | 3.5 MB (Lite 2 MB) | none |
| Draw calls | 90 (Lite 50) | |
| Triangles | 150k (Lite 70k) | |
| Texture memory | 64 MB (Lite 32 MB) | |
| Shadows | one 1024px map, character only; soft blob elsewhere | |
| Frame rate | 60 desktop, 30 or better on a mid-range phone | not measured on real devices |
| LCP / CLS | under 2.5 s / under 0.05 | |

Loading order: HTML and poster, then (when idle) 3D code, character and bedroom, then other rooms one chapter ahead. Rendering stops when the tab is hidden. No post-processing.

---

## 9. Component and folder architecture

```
src/lib/story/              pure TypeScript, no Three.js, unit-tested
  chapters.ts               ids, times, anchors, heights
  timeline.ts               sample(story) -> character, camera, light, prop state
  progress.ts               section rectangles -> story value
  tracks/*.ts               keyframe data per chapter

src/app/(site)/_components/story/   server-rendered sections
  chapter.tsx  wake.tsx  ready.tsx  code.tsx  work.tsx
  break.tsx  ai.tsx  build.tsx  night.tsx  time-rail.tsx

src/components/effects/story-loader.tsx   device check, lazy import, on/off

src/components/scene/       the only place Three.js is allowed (existing lint rule)
  StoryCanvas.tsx           single canvas
  Character.tsx             loads GLB, owns the mixer
  CameraRig.tsx  Lighting.tsx
  rooms/{Bedroom,Bathroom,Kitchen,Office}.tsx
  props/*.tsx
  assets.ts                 manifest, preload, dispose

public/story/{models,textures,stills}/   versioned file names, long cache
assets-src/                 .blend sources and export script (not served)
```

- State: a small external store holds the story value, read inside `useFrame` without React re-renders.
- **CMS:** add optional `settings.story`: site title, per-chapter title and caption, closing line. It is added to the public shape with safe defaults, edited in the existing Settings page, and validated like other fields. No new collection, route or public accessor.
- **Unchanged:** auth, sessions, CSRF and Origin checks, rate limits, published-only data layer, chatbot, contact confirmation flow, Cloudinary, sitemap and metadata. `/projects` and `/ai-lab` pages stay 2D and are restyled to match.
- **Removed:** `ParticleField`, `Tunnel`, `Core`, `Bloom`, marquee, skill orbit, card tilt.
- Confidentiality: no employer logos, screens, code or internal names anywhere in the scenes. Code on screens is invented filler or from your public repositories. Starter projects stay drafts.

---

## 10. Implementation phases

Each phase ends with a local review. Nothing is deployed.

| Phase | Work | Done when |
|---|---|---|
| 0. Decisions | Section 0 items, photos, character route, licence check | You sign off this document |
| 1. Greybox story | HTML chapters with real CMS content, `story` field, timeline, camera and light with box shapes, time rail | Scrolling both ways feels right; all content readable with 3D off |
| 2. Character gate | Character plus bedroom, chapters 1 and 3 fully animated; CSP check on a production build | **You approve likeness and motion**; frame rate checked on your phone |
| 3. World | Remaining rooms and props, day to night | Within draw call and asset budgets |
| 4. Performance animation | Remaining clips, face, holograms, project gallery | All eight chapters play forwards and backwards |
| 5. Mobile and access | Lite and Still modes, stills, keyboard, screen reader, reduced motion | Works at 360px and with WebGL disabled |
| 6. Hardening | Remove old effects, update unit and Playwright tests, bundle and leakage checks | `npm run verify` and `npm run e2e` pass |

## Decisions needed

1. Character route: A, B or C.
2. Accept not adding Drei, Motion and Zustand.
3. Accept the one optional `story` field in Settings.
4. Your personal lunch line, and whether to add Next.js, MySQL or PHP as skills.

## Phase 1 as built (greybox, awaiting review)

This section overrides the plan above where they differ.

**Decisions taken:** free base model customised in Blender (later phase); no Drei, Motion or Zustand; optional `Settings.story` added; neutral lunch scene; only CMS skills shown.

**Added:** an 18:00 Placement preparation chapter (interview preparation, coding practice, reviewing GitHub and LinkedIn, improving the portfolio). Selected Work moved to 20:00 and shows published project records as accessible tabs on a laptop.

**Differences from the plan**

- The character is a box-built placeholder. Movements are pose blends.
- The existing neon palette and fonts are unchanged.
- Camera moves are eased straight lines, not Catmull-Rom curves.
- On phones the 3D scene takes 40% of the screen height, not 55%.
- The Experience chapter shows a desk and whiteboard. The call scene was dropped so it implies no responsibility that the CMS does not state.
- The 2D fallback is text only. Per-chapter illustrations remain in Phase 5.
- The old effect modules are unused and still in the tree until Phase 6.

**Not verified:** frame rate on a real GPU or phone (tests use software WebGL), a manual screen reader pass, the admin Story form in a browser.
