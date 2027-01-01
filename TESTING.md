# Checks with a real camera

Automated tests use simulated hands, so these need you. Do the first list once per computer, then the short second list for each other webcam. `D` shows the numbers.

## Mac (Chrome, then Edge)

1. Build the app: `bash desktop-app/build-app.sh`. Open `dist/Unstruck.app`. It opens and asks for the camera.
2. Your earlier setups are still listed under **More → Advanced**. Export them once.
3. First start: press **Play now**. Camera, Light and Sound turn green by themselves or after one answer, and **Fit my hands** can be finished without help. Then cover the camera, turn the lamp off, and open a video call in another app: each time the message names the right problem.
3a. Playing screen: the buttons leave after a moment and come back with the mouse. Hold a finger on the ring at the top right: the menu opens, and a finger held on a button presses it. Play wildly for a minute near that corner: the menu never opens by accident.
3b. Press **The three moves** on the start screen, then `C` to fit your hands. All three steps can be finished without help, and gentle taps with the ring and little finger sound afterwards. Note **Hand to sound** under Stats.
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
10. Fast hands: play quick drum rolls, quick piano notes and quick strums. Compare in good light and in dim light. Most hits sound, and none sounds twice.
10a. Finger playing: hold the hand still and move one finger at a time on Guitar, Bass and Drums. Only that finger's string or drum sounds, its thread of light goes to the right place, and strumming with the whole hand still works.
11. Learn: play one song with **Waits for me** and one **In time**. The light lands where your hand has to be, and "early" and "late" feel fair. After a miss, the dotted line points the right way. At the end, choose **Next song** by holding a finger on it.
12. Record while you play and sing, with a fan or music in the room. Under Recordings the voice is clear, the noise is gone and the instruments are not doubled. Try it with headphones and with speakers. Download it and open the WAV.
13. Press **Off**. The camera light goes out, everything is silent, then the applause comes. **Turn on again** brings the picture back.
14. Stage: open the audience screen on a second display, film a minute, and step through a set list with the pedal.
14b. Daily practice: Learn, **Daily practice**. The ring sits on the finger that is asked for, each tap sounds at once, and a tap with another finger shakes its mark. Put your hands down: the time stands still. At the end the strong and weak fingers match what you felt. Do it again the next day: it says which finger improved.
14a. Short video: play a song, press `V`, play for a minute, press `V` again. Playing feels the same while the camera button is red (Stats: Screen). Then Recordings, **Short video**, **Save video**, once Tall and once Wide. Picture and sound are together, the title is right. Open the file in QuickTime, then upload the tall one to Instagram as a draft.
15. Band: take every place once. The players look like people, their hands touch their instruments, and they move on the beat. The flight is smooth, the band starts when your hands are up, the glowing hands follow yours, and hits stay as fast as in Play. Stats: Screen near 60 FPS.
15a. Dholak and tabla: hold still and tap with one finger, then with both index fingers together (Dha). Each tap sounds once and at once. Then tap with whole hands. Play Keherwa under Learn **In time**.
15b. Sitar: move the left hand along the neck and pluck with the right index finger. Slide the left hand while the note rings: it bends. Switch the **Tanpura** off and on under Sound. Harmonium: a held key sounds until you lift.
    Then choose **Indian band**, take each of the four places once, and go back to **Rock band**. The change takes a moment only the first time, the names lie below the right players, and hands touch the drums, strings and keys when they sound.
16. Secret riff: press **Log in**, make a riff, log out and come back in with it. Try **Use my hand**: the string you point at is the one that sounds. A wrong riff does not open it.
17. Turn Wi-Fi off, quit and start again. It still opens and tracks.

## Windows (Chrome, then Edge)

1. Extract the folder and double-click `Start Unstruck.bat`. If Node.js is missing, it says so and where to get it.
2. Do steps 3 to 15 above.
3. Set display scaling to 125% or 150%. All controls are still visible and readable.

## Each webcam (built-in, then external)

1. Choose it under **More → Advanced → Camera**. The picture changes and hands line up with the hologram.
2. Unplug an external webcam while playing. A message appears, and plugging it back in brings the picture back.
3. Try dim stage light. **Stats** should show the light warning before tracking gets unreliable.

## Before a show

- Plug in a MIDI device while the app is running, and unplug it again. The MIDI button under **More → Advanced** shows both.
- Leave the app running for 30 minutes on the show computer. FPS stays steady.

If something fails, note the computer, browser, webcam and the **Stats** numbers.
