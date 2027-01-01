# Unstruck design system

`theme.js` holds the hologram colors. `styles.css` repeats them as variables, and `tests/theme.test.mjs` fails if they differ. `looks.css` holds light and dark.

## Color

| Name | Value | Use |
| --- | --- | --- |
| Blue | `#1E6BFF` | Hologram bodies |
| Glow | `#5CB8FF` | Lit edges, halos |
| White | `#F5FAFF` | The parts you touch, main text, focus outline |
| Background | `#05080F` | Everything behind |
| Record | `#FF4D5E` | Recording only |
| Warning | `#FFB547` | Problems and low FPS only |
| Ready | green | The ticks of the first-start check only |

## Holograms: 60% blue, 40% white

The player chooses the hologram color. Every choice (`src/colors.js`) is a body, a glow and a near-white, and takes the places of the blue, glow and white below. The 60/40 rule is measured with the original blue. Buttons, panels and text never take the color; falling light in Learn and confetti do.

The holograms are drawn as projected light, not as solid objects. Each model is one glass surface and one set of lines, drawn in four passes: lines hidden inside, a depth pass, the front glass, and the front edges. Edges facing away burn brightest, thin scan lines and a slow band of light run through the body, and a bloom pass lets bright edges glow into the air. When an instrument opens, its parts fly together. Turning rings, dust and fret markers sit around it.

Bodies are blue. The parts you touch (strings, frets, keys, drum heads, fingers) are white, so the color also shows where to play. The code is in `src/hologram/`: `kit.js` joins parts, `models.js` holds the instruments, `hand.js` the guide hands, `light.js` the shaders, `stagecraft.js` the surroundings.

`npm run measure` draws each instrument and four guide-hand poses alone on black. It counts the lit pixels (brightest channel at least 40 of 255), sorts each into blue or white, and fails outside 60/40 by more than 5 points. It counts pixels as seen on black. Over a camera picture the background shows through the glass, so the mix on screen varies. To rebalance a model, change its weight in `whiteShare` in `theme.js` and measure again.

The guide hands are one joined hand mesh (WebXR generic hand, MIT) bent by its finger joints, with contour lines, visible bones and a ring at the wrist.

## Dark Mode Only

Unstruck uses monochrome dark glass over a black-and-white camera feed so the 60/40 blue-and-white holograms remain the focal point. Red means recording and amber means a problem. There is no light-mode toggle.

Controls are clear glass: they blur what is behind them and have a bright edge. Only small pieces do this, because blurring live video costs frames. In Smooth mode the glass turns solid. Smooth mode (`src/smooth.js`, decided in `src/pace.js`) goes up one of three steps when more than about one picture in eight is late, or hand tracking takes over 45 ms.

Type is Mona Sans (variable, SIL OFL 1.1), which ships with the app. Large names use its wide, heavy cut; small text is regular width.

## Motion

- While an instrument is open, movement is short (about 0.15 to 0.2 seconds) and only confirms an action. The start screen may be livelier: names open letter by letter, the chosen button slides, panels spring open (`motion.css`, `src/motion.js`). With "reduce motion" on, all of that stays still and there is no flight.
- When a note sounds, a music symbol rises from that spot: a hologram like the instruments, with the same light and the same 60/40 colors (`src/hologram/notes.js`). It drifts, sways and turns in the air, and fades in 1.7 to 2.6 seconds. Loud notes send up big, bright symbols and soft notes small ones. A held synth note sends up one every half second. At most 12 are on screen at once; a new note replaces the oldest. With "reduce motion" on they fade in place.

## Size

`1rem` is 10 px at 1280x720 and grows with the window to 30 px at 4K, so the layout keeps its proportions.

## The band

Two bands share the stage and only one is there at a time. `indian-gear.js` builds the instruments and the platform of the Indian band and `indian-players.js` moves its hands; both are loaded when that band is first chosen. Its people have half as many faces in total as the rock band, and its cloth and carpet use the cheapest material.

`src/band/`: `members.js` says who is there, `song.js` is the song as data, `figure.js` loads the people and bends their joints, `gear.js` builds the real instruments, `playing.js` and `player.js` decide how hands move, `stage.js` holds floor, lamps and crowd, `lens.js` is the film camera, `scene.js` puts it together and `band.js` connects it to the page. The stage is rose, violet and blue light on near-black purple. People and instruments have natural colors under stage light. Each member still has one hologram color, and the player gets that color while in that place. The stage behind the player is dimmed and drawn at most 30 times a second, 12 on a slow computer, so hands and instrument stay fast.

## Secret riff

`src/account/`: `login.js` is the flow, `riff-view.js` the picture, `account.js` decides what is saved where, `service.js` talks to the online service and `config.js` switches it on. The picture has the concert stage colors: strings from rose over violet to blue on black. The riff numbers show only while a riff is made. Everything is saved on the computer first, and the account gets a copy, so a service that is asleep never gets in the way.

## Layout

While somebody plays, the screen holds the instrument, the hands drawn as light and a small camera picture, nothing else (`src/clean-screen.js`). The buttons come back with the mouse. By hand, a ring in the corner opens a menu, and a fingertip held on a button for a second presses it (`src/hold.js`, `src/hand-press.js`). Playing stops while the menu is open, so choosing never makes a sound.

The first start (`src/setup.js`) is one list of four checks beside the whole camera picture. Problems (`src/problems.js`) always have two parts: what is wrong, and what to do.

With **Big camera picture** on, it is one window with the camera picture and one bar of glass over its lower edge. The note, a hint or a problem sits in a small pill at the top. Sound, Stage and More float over the right side of the picture, so the picture never changes size while playing. Lessons and calibration open beside the picture. The picture is never cropped, and instruments stay above the bar. While an instrument is open the picture is dimmed so the hologram stands out.

## Name and logo

Unstruck means sound made without touching anything. The logo is a U built from seven glass bars that also read as sound bars, with a solid one in the middle. `favicon.svg` and the mark in `index.html` are flat versions for small sizes, and `desktop-app/Unstruck.icns` is the Mac icon with the rendered glass.

The app was called Resonance until December 2026. Stored settings still use keys that begin with `resonance-`, so saved setups and calibration carry over. The `RESONANCE_BROWSER` setting and the launcher's `X-Resonance` header also keep their old names.
