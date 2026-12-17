# ACCORD — a scent instrument (WebXR, Meta Quest 3)

Live: https://nanalon.github.io/webxr-quest3/accord/

## Put it online
1. Open github.com/nanalon/webxr-quest3 → **Add file → Upload files**.
2. Drag the whole `accord` folder in (keep the `assets` folder inside it). Commit.
3. Wait a minute for GitHub Pages, then open the link above on the Quest browser.
4. Press **ENTER VR**. Allow hand tracking (Quest settings → Movement tracking → Hand tracking on). Put the controllers down.

## In VR (hands only)
- **At the chalice** — point with your index finger at a bottle and pinch (thumb + index) to add a drop. Pinch on the MIX disc to go in (or wait: it mixes by itself after one minute).
- **Swim** — backs of the hands facing each other in front of you, push both hands out to the sides. You move where you are looking (up and down included), then glide.
- **Inventory** — turn one palm up and hold it: the seven bottles appear above that hand. Point at one with the other hand and pinch to take it. Pick the same bottle again to put it back. Your hands are invisible while you swim; the hand appears only when it holds a bottle.
- **Drop** — with the bottle in hand, point with the index and pinch: the drop flies where the finger points and the being it reaches answers.

## On a computer
Click a bottle (or 1–7) at the chalice, MIX. Underwater: drag to look, WASD to swim (Shift faster, Q/E down/up), click a scent in the inventory to take the bottle out, click to release a drop, Esc to put it back, G why this world, R return.

Files: `index.html` + the `.js` modules + `assets/` (models made in Blender, stored as glTF JSON). three.js loads from jsdelivr.
