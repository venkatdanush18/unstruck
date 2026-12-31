// The Secret riff login: make a riff, play it to come in, or use an email code. Also the account page behind the player's name.
import { showColor } from "../colors.js";
import { video } from "../dom.js";
import { cameraProblem, closeCamera, openCamera } from "../devices.js";
import { readPreference } from "../preferences.js";
import { state } from "../state.js";
import { loadHandTracker } from "../tracking.js";
import { account, changeRiff, cleanPlayer, createProfile, enter, forget, isMine, logOut, removeAccount, sync, useAccount } from "./account.js";
import { riffLength, riffTries } from "./riff-code.js";
import { recordingLimit, sendCode, serviceReady, sessionUser, useCode } from "./service.js";

const find = (selector) => document.querySelector(selector);
const [screen, title, sub, slotBox, pegBox, left, right, handButton] = ["#riff-screen", "#riff-title", "#riff-sub", "#riff-slots", "#riff-pegs", "#riff-left", "#riff-right", "#riff-hand"].map(find);
const [form, heading, text, nameRow, mailRow, codeRow, problem, mainButton, others] = ["#riff-form", "#riff-heading", "#riff-text", "#riff-name-row", "#riff-mail-row", "#riff-code-row", "#riff-problem", "#riff-main", "#riff-others"].map(find);
const [nameInput, mailInput, codeInput] = [nameRow, mailRow, codeRow].map((row) => row.querySelector("input"));
const button = find("#account-button");
const slots = [...slotBox.children];
const pegs = Array.from({ length: 6 }, (_, i) => {
  const peg = Object.assign(document.createElement("button"), { type: "button", textContent: i + 1 });
  peg.setAttribute("aria-label", `String ${i + 1}`);
  // A pointer is handled by the whole picture. This is for the keyboard.
  peg.addEventListener("click", (event) => { if (event.detail === 0) pluck(i); });
  pegBox.append(peg);
  return peg;
});

let view = null;
let scene = "";
// Every change of scene raises this, so that whatever an older scene was waiting for does nothing.
let turn = 0;
let [notes, first, chosen, tries, busy] = [[], null, null, riffTries, false];
let [mail, pendingName, user] = ["", "", null];
let finish = () => {};
const isOpen = () => !screen.hidden;
const playing = () => ["make", "again", "login"].includes(scene);

function say(words, more = "") { title.textContent = words; sub.textContent = more; }
function empty() {
  notes = [];
  slotBox.classList.remove("is-wrong");
  slots.forEach((slot) => { slot.classList.remove("is-on"); slot.textContent = ""; });
}

// ---- playing the strings
function show(next) {
  scene = next;
  turn += 1;
  busy = false;
  screen.dataset.scene = playing() ? "riff" : "card";
  view?.scene(!playing());
  if (!playing()) { rest(); return; }
  empty();
  handButton.hidden = false;
  if (next === "make") {
    first = null;
    say(account.open ? "Make a new secret riff" : "Make your secret riff", "Pluck any four notes. Only you will know them.");
    left.textContent = account.open ? "Keep my old riff" : account.profile ? "I have a riff" : "I have an account";
    left.hidden = !account.profile && !serviceReady;
    right.hidden = true;
  }
  if (next === "again") { say("Play it once more", "The same four notes, so they stay in your fingers."); right.textContent = "Start over"; right.hidden = false; }
  if (next === "login") {
    tries = riffTries;
    say("Play your secret riff", `Welcome back, ${account.profile.name}. Pluck your four notes to come in.`);
    left.textContent = serviceReady ? "Use email instead" : "Forgot my riff";
    left.hidden = false;
    right.textContent = "New here? Make a riff";
    right.hidden = false;
  }
}

async function pluck(i, at = null) {
  if (!playing() || busy || notes.length >= riffLength) return;
  const mine = turn;
  const slot = notes.length;
  notes.push(i);
  const [x, y] = await view.pluck(i, at);
  if (mine !== turn) return;
  // The note flies up into its place.
  const box = screen.getBoundingClientRect();
  const goal = slots[slot].getBoundingClientRect();
  const [toX, toY] = [goal.left - box.left + goal.width / 2, goal.top - box.top + goal.height / 2];
  const bead = Object.assign(document.createElement("i"), { className: "riff-bead" });
  screen.append(bead);
  bead.animate([{ transform: `translate(${x}px,${y}px) scale(.4)` }, { transform: `translate(${(x + toX) / 2 + (x - toX) * 0.25}px,${(y + toY) / 2}px) scale(1.2)`, offset: 0.5 }, { transform: `translate(${toX}px,${toY}px) scale(.7)` }], { duration: 300, easing: "ease-in-out" }).finished.finally(() => bead.remove());
  await view.wait(280);
  if (mine !== turn) return;
  slots[slot].classList.add("is-on");
  // The numbers are shown only while a riff is made. Later somebody could be looking.
  if (scene === "make") slots[slot].textContent = i + 1;
  if (slot === riffLength - 1) check();
}

async function check() {
  const mine = turn;
  busy = true;
  await view.wait(380);
  if (mine !== turn) return;
  if (scene === "make") { const made = [...notes]; show("again"); first = made; return; }
  const right = scene === "again" ? notes.join() === first.join() : await isMine(notes);
  if (mine !== turn) return;
  if (!right) { wrong(mine); return; }
  view.chord(notes);
  const making = scene === "again";
  say(making ? "That's your riff" : `Hello, ${account.profile.name}`);
  if (making) chosen = [...notes];
  await view.wait(800);
  if (mine !== turn) return;
  if (!making) { enter(); goIn(); return; }
  if (account.open) { await changeRiff(chosen); goIn(); return; }
  if (user) { await finishProfile(user.name || pendingName); return; }
  card("name");
}

async function wrong(mine) {
  const login = scene === "login";
  if (login) tries -= 1;
  slotBox.classList.add("is-wrong");
  slotBox.animate([0, -12, 11, -8, 6, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 430 });
  say(login ? "Not quite" : "Those were different", login ? (tries ? `${tries} ${tries === 1 ? "try" : "tries"} left.` : "Let's try another way.") : "Pick your four notes again.");
  await view.wrong();
  if (mine !== turn) return;
  if (!login) { show("make"); return; }
  if (!tries) { card(serviceReady ? "mail" : "lost"); return; }
  empty();
  busy = false;
  say("Play your secret riff", `${tries} ${tries === 1 ? "try" : "tries"} left.`);
}

async function goIn() {
  const mine = ++turn;
  screen.dataset.scene = "in";
  rest();
  await view.flyIn();
  if (mine === turn) close(true);
}

// ---- cards: name, email, code and the account page
const when = () => ({ saving: "Saving to your account…", saved: "Your stars, set list and chosen recordings are saved in your account.", offline: "Your account can't be reached right now. Everything still works and is saved on this computer.", idle: "" })[account.status];
const cards = {
  name: () => ({
    title: "Your riff is set", main: serviceReady ? "Save and go in" : "Go in", fields: [nameRow, ...(serviceReady ? [mailRow] : [])],
    text: serviceReady ? "Your email is a spare key, for a new computer or a forgotten riff." : "Your riff, stars and recordings are kept on this computer.",
    others: serviceReady ? [["Go on without an email", () => submitName(true)]] : [],
    submit: () => submitName(false),
  }),
  mail: () => ({
    title: account.open ? "Add your email" : "Use your email", text: "We send you a code. No password to remember.", main: "Send me a code", fields: [mailRow],
    others: [["Back", back]],
    submit: async () => { pendingName ||= account.profile?.name ?? ""; await send(); },
  }),
  code: () => ({
    title: "Check your email", text: `We sent a code to ${mail}. It can take a minute.`, main: "Come in", fields: [codeRow],
    others: [["Send it again", async () => { await sendCode(mail, pendingName); note("A new code is on its way."); }], ["Back", () => card(chosen && !account.profile ? "name" : "mail")]],
    submit: async () => {
      const code = codeInput.value.replace(/\D/g, "");
      if (code.length < 6) throw said("The code has at least six numbers.");
      user = await useCode(mail, code);
      if (account.profile) { await useAccount(user); goIn(); } else if (chosen) await finishProfile(user.name || pendingName); else show("make");
    },
  }),
  lost: () => ({
    title: "Forgot your riff?", text: "Your stars and recordings are still on this computer. Make a new riff to go on.", main: "Make a new riff", fields: [],
    others: [["Try again", () => show("login")]], submit: async () => { await forget(); show("make"); },
  }),
  replace: () => ({
    title: "Someone new?", text: `This computer remembers one riff. Yours replaces the one of ${account.profile.name}.${account.profile.userId ? " They can come back with their email." : ""}`, main: "Make my riff", fields: [],
    others: [["Back", () => show("login")]], submit: async () => { await forget(); show("make"); },
  }),
  me: () => ({
    title: account.profile.name, main: "Back to the band", fields: [],
    text: account.online ? `${account.profile.email}. ${when()} ${account.cloud.length} of ${recordingLimit} recordings kept.` : account.profile.userId ? "Your login ran out. Use your email once to connect this computer again. Until then everything is saved here." : serviceReady ? "You play without an online account. Everything is saved on this computer." : "Your riff, stars and recordings are kept on this computer.",
    others: [...(serviceReady && !account.online ? [[account.profile.userId ? "Connect again" : "Add my email", () => card("mail")]] : []), ["New riff", () => show("make")], ["Log out", () => { close(false); logOut(); }], ["Forget me on this computer", () => card("forget")], ...(account.online ? [["Delete my account", () => card("delete")]] : [])],
    submit: () => close(true),
  }),
  forget: () => ({
    title: "Forget you here?", main: "Forget me", fields: [], text: `Use this on a computer that is not yours. Your name and riff are removed.${account.online ? " Your account stays, and your email opens it again." : ""} Stars and recordings on this computer stay.`,
    others: [["Back", () => card("me")]], submit: async () => { await forget(); close(false); },
  }),
  delete: () => ({
    title: "Delete your account?", main: "Delete for good", fields: [], text: "Your email, stars, set list and recordings are removed from the account. This cannot be undone. What is on this computer stays.",
    others: [["Back", () => card("me")]], submit: async () => { await removeAccount(); close(false); },
  }),
};
const said = (message) => Object.assign(new Error(message), { said: true });
const note = (message) => { problem.textContent = message; };
const back = () => { if (account.open) card("me"); else if (account.profile) show("login"); else if (chosen) card("name"); else show("make"); };

function explain(error) {
  if (error.said) return error.message;
  console.warn("Account", error);
  if (error.offline) return "The account service can't be reached. Check the internet, or go on without it.";
  if (error.status === 429 || /rate_limit/.test(error.code)) return "Too many tries. Wait a minute, then try again.";
  if (/otp_expired|invalid/.test(error.code) && scene === "code") return "That code is wrong or too old. Check it, or send a new one.";
  if (/email_address/.test(error.code)) return "That email can't be used. Try another one.";
  return "That did not work. Try again in a moment.";
}
async function act(action) {
  if (busy) return;
  const mine = turn;
  busy = true;
  note("");
  form.classList.add("is-busy");
  try { await action(); }
  catch (error) { if (mine === turn) note(explain(error)); }
  finally { form.classList.remove("is-busy"); if (mine === turn) busy = false; }
}

let current = null;
function card(name) {
  const fresh = scene !== name;
  current = cards[name]();
  if (fresh) show(name);
  heading.textContent = current.title;
  text.textContent = current.text.trim();
  for (const row of [nameRow, mailRow, codeRow]) row.hidden = !current.fields.includes(row);
  if (fresh) { note(""); codeInput.value = ""; }
  mainButton.textContent = current.main;
  mainButton.classList.toggle("is-danger", name === "delete");
  others.replaceChildren(...current.others.map(([label, action]) => {
    const made = Object.assign(document.createElement("button"), { type: "button", className: "ghost-button", textContent: label });
    made.addEventListener("click", () => act(async () => action()));
    return made;
  }));
  if (fresh) (current.fields[0]?.querySelector("input") ?? mainButton).focus({ preventScroll: true });
}

const readMail = () => {
  mail = mailInput.value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) throw said("That email doesn't look right.");
};
async function send() {
  readMail();
  await sendCode(mail, pendingName);
  card("code");
}
async function submitName(alone) {
  pendingName = cleanPlayer(nameInput.value);
  if (!pendingName) throw said("Tell us what to call you.");
  if (alone || !serviceReady) { await finishProfile(pendingName); return; }
  await send();
}
async function finishProfile(name) {
  await createProfile({ name, notes: chosen, user });
  goIn();
}

// ---- the player's own finger in front of the camera: point at a string, pinch to pluck it
let hand = null;
async function useHand() {
  if (hand) { rest(); handButton.hidden = false; return; }
  const mine = hand = { pinched: false, at: null, x: 0.5, y: 0.5, last: -1 };
  handButton.textContent = "Opening the camera…";
  try {
    await openCamera();
    if (hand !== mine) { closeCamera(); return; }
    handButton.textContent = "Loading hand tracking…";
    await loadHandTracker();
    if (hand !== mine) return;
  } catch (error) {
    console.warn("The riff is played without the camera", error);
    if (hand === mine) rest();
    sub.textContent = error?.name ? cameraProblem(error) : "Hand tracking could not load. Click the strings instead.";
    return;
  }
  handButton.textContent = "Stop the camera";
  sub.textContent = "Point at a string and pinch to pluck it.";
  state.handListener = ({ landmarks }) => {
    const [points] = landmarks ?? [];
    if (!points || hand !== mine || !playing()) return;
    const [thumb, index, wrist, middle] = [points[4], points[8], points[0], points[9]];
    const ratio = Math.hypot(thumb.x - index.x, thumb.y - index.y) / (Math.hypot(wrist.x - middle.x, wrist.y - middle.y) || 1);
    // While the fingers close, the tip moves. The string that was pointed at counts.
    if (ratio > 0.45) { mine.x += (1 - index.x - mine.x) * 0.45; mine.y += (index.y - mine.y) * 0.45; }
    const y = mine.y * screen.clientHeight;
    const at = view.point((mine.x - 0.5) * 1.15 * screen.clientWidth + screen.clientWidth / 2, y);
    aim(at);
    if (!mine.pinched && ratio < 0.26) { mine.pinched = true; if (at !== null) pluck(at, y); }
    else if (mine.pinched && ratio > 0.4) mine.pinched = false;
  };
  const look = (now) => {
    if (hand !== mine) return;
    requestAnimationFrame(look);
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.currentTime !== mine.last && state.landmarker.offer(video, now, false)) mine.last = video.currentTime;
  };
  requestAnimationFrame(look);
}
function rest() {
  if (hand) { hand = null; state.handListener = null; closeCamera(); aim(null); }
  handButton.textContent = "Use my hand";
}
const aim = (at) => pegs.forEach((peg, i) => peg.classList.toggle("is-aimed", i === at));

// ---- opening and closing
async function open(start) {
  if (isOpen() || state.stageStarting) return false;
  const answer = new Promise((done) => { finish = done; });
  [notes, first, chosen, user, mail, pendingName] = [[], null, null, null, "", ""];
  screen.hidden = false;
  document.body.classList.add("is-riff");
  find("#launch-screen").inert = true;
  showColor("rose");
  try {
    if (!view) {
      const { createRiffView } = await import("./riff-view.js");
      view = createRiffView({ canvas: find("#riff-canvas"), host: screen, pegs, under: slotBox });
      window.addEventListener("resize", () => { if (isOpen()) view.resize(); });
    }
    view.open();
  } catch (error) {
    console.warn("The riff picture needs WebGL", error);
    close(false);
    return false;
  }
  if (cards[start]) card(start); else show(start);
  view.hear();
  if (!cards[start]) screen.focus({ preventScroll: true });
  return answer;
}
function close(entered) {
  if (!isOpen()) return;
  turn += 1;
  scene = "";
  rest();
  view?.close();
  screen.hidden = true;
  nameInput.value = mailInput.value = codeInput.value = "";
  document.body.classList.remove("is-riff");
  find("#launch-screen").inert = false;
  showColor(readPreference("unstruck-hologram-color", "ice"));
  button.focus({ preventScroll: true });
  finish(entered);
}

// Asks for a login only where one is needed. Resolves with whether an online account is there now.
export async function needAccount() {
  if (account.online) return true;
  await open(account.open ? "mail" : account.profile ? "login" : "make");
  // Came in by riff, but this computer has no online account yet.
  if (account.open && !account.online && serviceReady) await open("mail");
  return account.online;
}
export { serviceReady };

function drawButton() {
  button.querySelector("i").hidden = !account.open;
  button.querySelector("i").textContent = account.open ? [...account.profile.name][0].toUpperCase() : "";
  button.querySelector("span").textContent = account.open ? account.profile.name : "Log in";
  if (isOpen() && scene === "me") card("me");
}

export function connectLogin() {
  button.addEventListener("click", () => open(account.open ? "me" : account.profile ? "login" : "make"));
  find("#riff-close").addEventListener("click", () => close(false));
  left.addEventListener("click", () => {
    if (scene === "login") card(serviceReady ? "mail" : "lost");
    else if (account.open) card("me");
    else if (account.profile) show("login");
    else card("mail");
  });
  right.addEventListener("click", () => { if (scene === "login") card("replace"); else show("make"); });
  handButton.addEventListener("click", useHand);
  form.addEventListener("submit", (event) => { event.preventDefault(); act(async () => current.submit()); });
  const place = (event) => { const box = screen.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };
  const free = (event) => !event.target.closest("button, form") || event.target.closest("#riff-pegs");
  screen.addEventListener("pointermove", (event) => { if (playing() && !busy && !hand) view?.point(...place(event), Boolean(free(event))); });
  screen.addEventListener("pointerdown", (event) => {
    if (!playing() || busy || !view || !free(event)) return;
    const [x, y] = place(event);
    const at = view.point(x, y);
    if (at !== null) pluck(at, y);
  });
  // The app's own shortcuts rest while this is open.
  window.addEventListener("keydown", (event) => {
    if (!isOpen()) return;
    event.stopImmediatePropagation();
    if (event.key === "Escape") { close(false); return; }
    if (/^[1-6]$/.test(event.key) && playing() && !event.repeat && !event.metaKey && !event.ctrlKey) pluck(Number(event.key) - 1);
  }, true);
  document.addEventListener("account-changed", drawButton);
  drawButton();
  if (sessionUser() && account.open) sync();
}
