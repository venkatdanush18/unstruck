// How to use Unstruck: one topic at a time, with guide hands that show the move, and a button that takes you there.
import { guidePanel } from "./dom.js";

const strumSteps = (what) => [
  `Hold it like a real one. Your left hand is on the neck, your right hand is over the strings.`,
  `Move your left hand along the neck. The glowing part is the ${what} you will hear, and its name is at the top.`,
  "Pluck with one finger at a time. Your thumb has the lowest string, and the next three fingers have the high ones. A thread of light joins each finger to its string.",
  "Or sweep the whole hand across the strings, from the wrist, to strum. A quicker move sounds louder.",
  "Left-handed? Turn that on under More, Advanced.",
];

// lesson: what the guide hands show. go: where the button leads.
const topics = [
  { id: "start", group: "First steps", title: "Your first song", lesson: ["piano-play", "piano"], steps: [
    "Sit so the camera sees both hands and your shoulders, a big step away. Put a lamp or window in front of you, not behind you.",
    "On the start screen press “Learn a song”, pick an instrument and press “Play your first song”. The first time, Unstruck checks your camera, light and sound, and fits itself to your hands.",
    "Lift your hands. When you see rings on your fingertips, tap one finger down, as if on a table. Every tap plays the next note of the song.",
    "Tap in the rhythm you know, slowly or fast. You cannot play a wrong note.",
    "At the end, “Play again” takes the next small step: the real notes, one by one, then slowly, then at full speed.",
  ], tip: "The computer’s own speakers or headphones with a cable react fastest. Bluetooth headphones play every note late.", go: ["mode-learn", "Play your first song"] },
  { id: "ready", group: "First steps", title: "Camera and hands", lesson: ["complete", "guitar"], steps: [
    "Sit or stand so the camera sees both hands and your shoulders, about an arm’s length and a half away.",
    "Put a lamp or window in front of you, not behind you. Good light is what makes fast hands work.",
    "The first time you play, four checks turn green one after the other: camera, light, sound, and your hands. If one does not, it says what to do.",
    "For your hands, tap each finger three times. That takes 20 seconds, and gentle taps count afterwards.",
    "In a new room or with another camera, do it again: More, Advanced, “Check setup”.",
  ], go: ["learn", "Try the three moves"] },
  { id: "screen", group: "First steps", title: "The playing screen", steps: [
    "While you play you see only the instrument and your hands, and yourself small in the corner. Move the mouse and the buttons come back.",
    "The string, key or drum under each finger lights up before you touch it, and moves when you hit it. If you miss, a small cross shows where you were, and a dotted line where to go.",
    "Without the mouse: hold a finger on the ring at the top right for one second. A menu opens. Hold a finger on a button there to press it.",
    "Want to see yourself big, behind the instrument? Turn on “Big camera picture” under More.",
  ], lesson: ["piano-play", "piano"] },
  { id: "power", group: "First steps", title: "On and off", steps: [
    "The On switch is at the top right while you play. The key O does the same.",
    "Off stops the sound, saves a running recording and turns the camera off. Your camera light goes out.",
    "If you played a while, the crowd claps and confetti flies. You can switch that off under More.",
    "The logo at the top left takes you back to the start screen. The camera is off there too.",
  ], lesson: ["clear", "guitar"] },
  { id: "guitar", group: "Play", title: "Guitar and Metal", lesson: ["guitar-play", "guitar"], steps: strumSteps("chord"), tip: "Easy play is on at first, so every chord fits. Turn it off under Sound to fret single strings.", go: ["guitar", "Learn Guitar"] },
  { id: "bass", group: "Play", title: "Bass", lesson: ["bass-play", "bass"], steps: strumSteps("note"), go: ["bass", "Learn Bass"] },
  { id: "piano", group: "Play", title: "Piano", lesson: ["piano-play", "piano"], steps: [
    "Hold your hands over the keys, with your fingers a little apart.",
    "The key under each finger glows. Move that finger down onto it, then lift it again. That is one note.",
    "Tap quickly for a loud note and gently for a soft one.",
  ], tip: "Lift the finger clearly between two notes. The camera needs to see it go up.", go: ["piano", "Learn Piano"] },
  { id: "drums", group: "Play", title: "Drums", lesson: ["drums-play", "drums"], steps: [
    "Hold both hands above the drums, as if you held sticks.",
    "Tap one finger: the thumb is the kick, then snare, hi-hat, tom and crash. The left ring finger has the floor tom.",
    "Or move the whole hand down onto the drum you aim at, and let it bounce back up.",
    "The space bar plays the kick drum, so a foot pedal can do it too.",
  ], tip: "The name of its drum is above every finger. Under Sound you can turn finger playing off.", go: ["drums", "Learn Drums"] },
  { id: "synth", group: "Play", title: "Synth", lesson: ["synth-play", "synth"], steps: [
    "Bring thumb and finger together on a key and keep them closed. The note sounds as long as you hold.",
    "Slide sideways while you hold to glide to other notes.",
    "Open your fingers to stop.",
  ], go: ["synth", "Learn Synth"] },
  { id: "dholak", group: "Play", title: "Dholak and tabla", lesson: ["dholak-play", "dholak"], steps: [
    "Hold both hands over the drum. The left hand has the deep side, the right hand has the bright side.",
    "Tap with your left index finger: Ge, the deep one. Tap with your right index finger: Na, the bright one.",
    "Both at the same moment is Dha, the most important stroke of all.",
    "The middle fingers play Ke on the left and Te on the right. On the tabla the right middle finger is Tin, and the ring finger is Te.",
  ], tip: "Start with Keherwa under Learn. Its eight quick strokes carry half the songs you know.", go: ["dholak", "Learn Dholak"] },
  { id: "sitar", group: "Play", title: "Sitar", lesson: ["sitar-play", "sitar"], steps: [
    "Your left hand chooses the note along the neck. Your right hand plucks near the round body.",
    "Pluck with the index or middle finger for the tune. The ring finger has the low Sa, the thumb the high one.",
    "Slide the left hand while the note rings, and the note bends with you. Players call it meend.",
    "Every note fits the raga under Sound. Try Bhupali first, it has only five notes.",
  ], tip: "The Tanpura switch under Sound plays the soft drone behind you.", go: ["sitar", "Learn Sitar"] },
  { id: "harmonium", group: "Play", title: "Harmonium", lesson: ["harmonium-play", "harmonium"], steps: [
    "Press a key with a finger and keep it down, or pinch on it. The note sounds as long as you hold.",
    "Lift to stop. Two hands can hold two notes.",
    "The names on the keys are the Indian ones: Sa Re Ga Ma Pa Dha Ni. Sa is home.",
  ], go: ["harmonium", "Learn Harmonium"] },
  { id: "air", group: "Play", title: "Air Strings", lesson: ["create", "guitar"], steps: [
    "Pinch with both hands close together, pull them apart and let go. You have made a string.",
    "Make as many strings as you like, anywhere in the air.",
    "Sweep a hand across a string to play it. Each place along the string is another note.",
  ] },
  { id: "band", group: "Do more", title: "Play with the band", lesson: ["drums-play", "drums"], steps: [
    "On the start screen press “Join the band” and point at a member to see who it is. Click to take that place.",
    "You fly to the stage and the instrument is in front of you. The glowing hands are your own, and the camera shows you small in a corner.",
    "Lift your hands. The band counts to four and starts to play “Lights Up”. It keeps going when you miss a note.",
    "At first, tap any finger when the light lands: you are always in tune. “Real notes” at the bottom lets you play the instrument itself.",
    "Then play where the light lands. As Air Strings you are the soloist: every note of your strings fits the song.",
    "At the end, play it again, slower, or change places.",
  ], go: ["mode-band", "Go to the band"] },
  { id: "learn", group: "Do more", title: "Learn songs", lesson: ["piano-play", "piano"], steps: [
    "On the start screen press “Learn a song”, then choose an instrument and a song.",
    "Play where the light lands. “Just tap” plays the right note for any finger. “Waits for me” stops until you have the right note, so take your time. If you are stuck, it plays the note and says which finger to use.",
    "Press Listen to hear and see the song first. Speed makes it slower.",
    "Then the song runs slowly, and faster when you are ready. It goes on by itself while your hands are in the picture. If it is too fast, it slows down.",
    "At the end you get up to three stars and one tip. Then choose “Play again” or “Next song”, with the mouse or by holding a finger on it.",
  ], go: ["mode-learn", "Open Learn"] },
  { id: "record", group: "Do more", title: "Record yourself", steps: [
    "Press Record and play. The microphone button beside it decides if your voice is recorded too.",
    "Press Done. The recording is saved in Unstruck and starts to loop, so you can play over it.",
    "Press “Add layer” to put more on top, Undo to take the last layer away, and Stop loop to end.",
    "Find everything on the start screen under Recordings. Listen, rename, download or delete it there.",
  ], tip: "Background noise is taken out of your voice. Use headphones, so the microphone does not hear the instruments twice.", lesson: ["complete", "guitar"], go: ["mode-recordings", "Open Recordings"] },
  { id: "share", group: "Do more", title: "Make a short video", steps: [
    "Press the camera button, or V, and play. Press it again to stop. The film is saved under Recordings.",
    "Open Recordings on the start screen and press “Short video”.",
    "Choose Tall for Reels and Shorts, or Wide for YouTube. Unstruck picks the liveliest part, and you can drag to another one.",
    "Change the title if you like and press “Save video”. The file is in your downloads, ready to upload.",
  ], tip: "Unstruck posts nothing by itself. You decide where the video goes.", lesson: ["complete", "guitar"], go: ["mode-recordings", "Open Recordings"] },
  { id: "stage", group: "Do more", title: "Play live", lesson: ["metal-play", "metal"], steps: [
    "Press Stage while you play. “Add” saves the instrument, sound, key, tempo and color as one song of your set list.",
    "A page pedal, or the keys PgUp and PgDn, goes from song to song.",
    "“Open audience screen” makes a clean picture for a projector or OBS, without any buttons.",
    "The camera button in the bar, or the key V, films picture and sound.",
    "Do a sound check before the show. If a sound ever gets stuck, press X.",
  ], go: ["mode-stage", "Open Play"] },
  { id: "account", group: "Do more", title: "Your secret riff", steps: [
    "You can play without logging in. Press “Log in” at the top right when you want your own place.",
    "Pluck any four of the six strings, then the same four again. That is your riff. Click the strings, press 1 to 6, or choose “Use my hand” and pinch in front of the camera.",
    "Next time, play your riff to come in. After three wrong tries you can come in another way.",
    "Click your name for a new riff, to log out, or to be forgotten on a computer that is not yours.",
  ], tip: "The riff is like the PIN of a phone: it opens Unstruck on this computer. Pick notes that nobody would guess.", lesson: ["complete", "guitar"] },
  { id: "help", group: "Do more", title: "If it does not work", steps: [
    "Notes are missed: add light in front of you, move a little closer, and keep both hands inside the picture.",
    "Sound comes late: use a cable or the computer’s speakers instead of Bluetooth, and close other programs.",
    "The picture is not smooth: Unstruck makes it simpler by itself after a moment. Turn on Smooth mode under More to have it from the start, and close other programs.",
    "Taps or pinches are not noticed: press C while you play. In 20 seconds Unstruck learns how each of your fingers moves.",
    "Something is wrong with the camera, the light or the sound: open More, Advanced, “Check setup”. It finds the problem and says what to do.",
    "Wrong camera: choose another one under More, Advanced.",
  ], lesson: ["lock", "guitar"] },
];

const list = guidePanel.querySelector(".guide-list");
const page = guidePanel.querySelector(".guide-page");
const canvas = guidePanel.querySelector("canvas");
const [title, steps, tip, goButton] = [".guide-title", ".guide-steps", ".guide-tip", ".guide-go"].map((name) => page.querySelector(name));
let hologram = null;
let loading = null;
let current = topics[0];
let leave = () => {};

const isOpen = () => guidePanel.classList.contains("is-open");

function show(topic) {
  current = topic;
  for (const button of list.querySelectorAll("button")) button.setAttribute("aria-current", String(button.dataset.topic === topic.id));
  title.textContent = topic.title;
  steps.replaceChildren(...topic.steps.map((text, index) => {
    const step = Object.assign(document.createElement("li"), { textContent: text });
    step.style.setProperty("--at", index);
    return step;
  }));
  tip.textContent = topic.tip ?? "";
  tip.hidden = !topic.tip;
  goButton.hidden = !topic.go;
  goButton.textContent = topic.go?.[1] ?? "";
  page.scrollTop = 0;
  hologram?.setLesson(...topic.lesson);
}

function draw(now) {
  if (!isOpen()) return;
  hologram?.render(now);
  requestAnimationFrame(draw);
}

// The pictures need 3D graphics. Without them the words still say everything.
async function animate() {
  loading ??= import("../instrument-renderer.js").then((module) => module.createInstrumentHologram(canvas, { teaching: true }));
  try {
    hologram ??= await loading;
    hologram.setLesson(...current.lesson);
    requestAnimationFrame(draw);
  } catch (error) { console.warn("The guide pictures need WebGL", error); canvas.hidden = true; }
}

// The page about the instrument that is open.
export const guideFor = (mode) => topics.find(({ id }) => id === ({ metal: "guitar", tabla: "dholak", "air-strings": "air" }[mode] ?? mode))?.id ?? "start";

export function openGuide(id) {
  if (isOpen()) return;
  guidePanel.classList.add("is-open");
  guidePanel.setAttribute("aria-hidden", "false");
  show(topics.find((topic) => topic.id === id) ?? current);
  guidePanel.querySelector("#guide-close").focus();
  animate();
}

export function closeGuide() {
  guidePanel.classList.remove("is-open");
  guidePanel.setAttribute("aria-hidden", "true");
}

// go: opens the place a topic is about.
export function connectGuide(go) {
  leave = go;
  let group = "";
  for (const topic of topics) {
    if (topic.group !== group) list.append(Object.assign(document.createElement("h3"), { textContent: group = topic.group }));
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: topic.title });
    button.dataset.topic = topic.id;
    button.addEventListener("click", () => show(topic));
    list.append(button);
  }
  goButton.addEventListener("click", () => { closeGuide(); leave(current.go[0]); });
  show(current);
}
