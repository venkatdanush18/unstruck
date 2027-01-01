// Problems the player must know about, shown in the status line with a way to fix them. Nothing fails silently.
import { alertAction, alertBox, alertCopy } from "./dom.js";
import { splitProblem } from "./problems.js";

const active = new Map();

function show() {
  const latest = [...active.values()].pop();
  alertBox.hidden = !latest;
  if (!latest) return;
  // First what is wrong, then what to do about it.
  const [what, fix] = splitProblem(latest.text);
  alertCopy.replaceChildren(Object.assign(document.createElement("strong"), { textContent: what }), ...(fix ? [` ${fix}`] : []));
  alertAction.hidden = !latest.action;
  alertAction.textContent = latest.label || "";
  alertAction.onclick = latest.action || null;
}

export function setAlert(id, text, label, action) {
  if (active.get(id)?.text === text) return;
  active.delete(id);
  active.set(id, { text, label, action });
  show();
}

export function clearAlert(id) { if (active.delete(id)) show(); }
