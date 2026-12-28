# Checks with a real camera

Automated tests use simulated hands, so these need you. Do the first list once per computer, then the short second list for each other webcam. `D` shows the numbers.

## Mac (Chrome, then Edge)

1. Build the app: `bash desktop-app/build-app.sh`. Open `dist/Unstruck.app`. It opens and asks for the camera.
2. Your earlier setups are still listed under **More → Advanced**. Export them once.
3. Press **Learn the three moves** on the start screen, then `C` to calibrate. All three steps can be finished without help.
4. Play each instrument for a minute with keys `1` to `6`:
   - Guitar, Metal, Bass: the neck follows your left hand, the lit label is the chord or note you hear, and one sweep gives one strum.
   - Piano: one finger gives one note. Drums: the drum under your hand lights its name, and sounds once per strike.
   - Synth: the note holds while you pinch, glides when you slide, and stops when you let go or drop your hand.
   - Rest your hands in view for ten seconds: nothing sounds. Try every sound under **Sound**, and **Easy play** off.
5. Play for two minutes with your hands moving a lot. The instrument never changes by itself.
6. Show poses, clap and raise both palms: nothing happens. Turn on **More → Advanced → Extra hand gestures**, hold `Shift` and show two fingers: Synth opens. Turn it off again.
7. Cross your hands and bring them back. Left and right do not stay swapped. Then sit so your shoulders are out of the picture and move both hands close together: they keep their sides.
8. Play fast on the drums: hologram music symbols rise from each hit, big for hard hits and small for soft ones, and never get in the way of playing. Then, with the metronome on, record two bars and loop them for a minute. The loop stays with the click.
9. Strike a drum and listen for the delay. In **Stats**, look for Screen near 60 FPS and Tracking near 30 FPS. "Runs in" should say it has its own thread.
10. Turn Wi-Fi off, quit and start again. It still opens and tracks.

## Windows (Chrome, then Edge)

1. Extract the folder and double-click `Start Unstruck.bat`. If Node.js is missing, it says so and where to get it.
2. Do steps 3 to 10 above.
3. Set display scaling to 125% or 150%. All controls are still visible and readable, in light and in dark.

## Each webcam (built-in, then external)

1. Choose it under **More → Advanced → Camera**. The picture changes and hands line up with the hologram.
2. Unplug an external webcam while playing. A message appears, and plugging it back in brings the picture back.
3. Try dim stage light. **Stats** should show the light warning before tracking gets unreliable.

## Before a show

- Plug in a MIDI device while the app is running, and unplug it again. The MIDI button under **More → Advanced** shows both.
- Leave the app running for 30 minutes on the show computer. FPS stays steady.

If something fails, note the computer, browser, webcam and the **Stats** numbers.
