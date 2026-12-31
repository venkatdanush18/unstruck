// Where recordings live: the browser's database on this computer. Only recordings that the player saves to an account are uploaded.
// The list and the files are kept apart, so that opening the list never loads the sound and video.
let opening = null;

function database() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("unstruck-recordings", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("list", { keyPath: "id" });
      request.result.createObjectStore("files");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opening = null; reject(request.error); };
  });
  return opening;
}

async function run(mode, action) {
  const work = (await database()).transaction(["list", "files"], mode);
  return new Promise((resolve, reject) => {
    const request = action(work.objectStore("list"), work.objectStore("files"));
    // Saved means the whole change is on disk, not only asked for.
    work.oncomplete = () => resolve(request?.result);
    work.onerror = work.onabort = () => reject(work.error ?? new Error("The recording could not be stored"));
  });
}

let asked = false;
export async function saveRecording(entry, file) {
  // Asks the browser not to clear this storage when the disk gets full.
  if (!asked) { asked = true; navigator.storage?.persist?.().catch(() => {}); }
  await run("readwrite", (list, files) => { list.put(entry); if (file) files.put(file, entry.id); });
}
export const listRecordings = async () => (await run("readonly", (list) => list.getAll())).sort((a, b) => b.at - a.at);
export const recordingFile = (id) => run("readonly", (_, files) => files.get(id));
export const removeRecording = (id) => run("readwrite", (list, files) => { list.delete(id); files.delete(id); });
