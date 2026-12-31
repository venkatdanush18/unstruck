// Talks to the online account service. Plain web requests, so no library is needed.
// Every request can fail: no internet, or a free project that went to sleep. Then `offline` is true on the error, and the app goes on without it.
import { readPreference, savePreference } from "../preferences.js";
import { service } from "./config.js";

const key = "unstruck-session";
const base = service.url.replace(/\/+$/, "");
export const serviceReady = /^https:\/\/|^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(base) && Boolean(service.key);
export const recordingLimit = 10;
export const largestRecording = 5 * 1024 * 1024;

export class ServiceError extends Error {
  constructor(message, { status = 0, code = "" } = {}) {
    super(message);
    Object.assign(this, { status, code, offline: status === 0 || status >= 500 });
  }
}

function readSession() { try { return JSON.parse(readPreference(key, "null")); } catch { return null; } }
function keepSession(data) {
  const session = { access: data.access_token, refresh: data.refresh_token, until: Date.now() + (Number(data.expires_in) || 3600) * 1000, user: { id: data.user.id, email: data.user.email ?? "", name: data.user.user_metadata?.name ?? "" } };
  savePreference(key, JSON.stringify(session));
  return session;
}
const dropSession = () => savePreference(key, "null");
export const sessionUser = () => (serviceReady ? readSession()?.user ?? null : null);

async function ask(path, { method = "GET", body, token, headers = {}, wait = 12000, as = "json" } = {}) {
  if (!serviceReady) throw new ServiceError("There is no account service");
  let response;
  try {
    response = await fetch(base + path, {
      method, signal: AbortSignal.timeout(wait), cache: "no-store", credentials: "omit",
      headers: { apikey: service.key, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body && !(body instanceof Blob) ? { "Content-Type": "application/json" } : {}), ...headers },
      body: body instanceof Blob || body === undefined ? body : JSON.stringify(body),
    });
    if (response.ok && as === "blob") return await response.blob();
  } catch (error) { throw new ServiceError(error.message); }
  const text = await response.text().catch(() => "");
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* Not every answer is JSON. */ }
  if (!response.ok) throw new ServiceError(data?.msg ?? data?.message ?? data?.error_description ?? `The account service answered ${response.status}`, { status: response.status, code: String(data?.error_code ?? data?.code ?? data?.error ?? "") });
  return data;
}

// A login lasts an hour and is then renewed. Two requests at once must not renew it twice.
let renewing = null;
async function token(force = false) {
  const session = readSession();
  if (!session) throw new ServiceError("Not logged in", { status: 401 });
  if (!force && session.until - Date.now() > 60000) return session.access;
  renewing ??= ask("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: session.refresh } })
    .then(keepSession)
    .catch((error) => { if (!error.offline && error.status !== 429) dropSession(); throw error; })
    .finally(() => { renewing = null; });
  return (await renewing).access;
}
async function askAsMe(path, options) {
  try { return await ask(path, { ...options, token: await token() }); }
  catch (error) {
    if (error.status !== 401 || !readSession()) throw error;
    return ask(path, { ...options, token: await token(true) });
  }
}

export const sendCode = (email, name) => ask("/auth/v1/otp", { method: "POST", body: { email, create_user: true, ...(name ? { data: { name } } : {}) } });
export async function useCode(email, code) { return keepSession(await ask("/auth/v1/verify", { method: "POST", body: { type: "email", email, token: code } })).user; }
export const saveName = (name) => askAsMe("/auth/v1/user", { method: "PUT", body: { data: { name } } });
export async function endSession() {
  try { await ask("/auth/v1/logout?scope=local", { method: "POST", token: await token() }); } catch (error) { console.warn("The login ended only on this computer", error); }
  dropSession();
}

const me = () => readSession().user.id;
export const readSaves = async () => (await askAsMe("/rest/v1/saves?select=stars,songs"))?.[0] ?? null;
export const writeSaves = (stars, songs) => askAsMe("/rest/v1/saves?on_conflict=user_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: { user_id: me(), stars, songs, updated_at: new Date().toISOString() } });

export const readRecordings = () => askAsMe("/rest/v1/recordings?select=id,entry&order=created_at.desc");
const filePath = (id) => `recordings/${me()}/${encodeURIComponent(id)}`;
export async function sendRecording(entry, file) {
  await askAsMe("/rest/v1/recordings?on_conflict=user_id,id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: { user_id: me(), id: entry.id, entry } });
  if (!file) return;
  try { await askAsMe(`/storage/v1/object/${filePath(entry.id)}`, { method: "POST", body: file, headers: { "Content-Type": file.type.split(";")[0] }, wait: 90000 }); }
  catch (error) {
    // Already there from an earlier try.
    if (error.status === 409 || /exists|duplicate/i.test(`${error.code} ${error.message}`)) return;
    await askAsMe(`/rest/v1/recordings?id=eq.${encodeURIComponent(entry.id)}`, { method: "DELETE" }).catch(() => {});
    throw error;
  }
}
export const fetchRecording = (id) => askAsMe(`/storage/v1/object/authenticated/${filePath(id)}`, { as: "blob", wait: 90000 });
export async function dropRecordings(ids) {
  if (!ids.length) return;
  await askAsMe("/storage/v1/object/recordings", { method: "DELETE", body: { prefixes: ids.map((id) => `${me()}/${id}`) } });
  await askAsMe(`/rest/v1/recordings?id=in.(${ids.map(encodeURIComponent).join(",")})`, { method: "DELETE" });
}
export async function deleteAccount() {
  await dropRecordings((await readRecordings()).map(({ id }) => id));
  await askAsMe("/rest/v1/rpc/delete_me", { method: "POST", body: {} });
  dropSession();
}
