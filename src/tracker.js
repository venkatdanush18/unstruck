// One way to track, two places to run it: a worker, or the page itself where a worker does not work.
// Both report through the same handlers: hands(result, at, milliseconds), body(landmarks, at), failed(error), bodyFailed(error).

async function startWorker(handlers) {
  const worker = new Worker(new URL("./tracker-worker.js", import.meta.url));
  let busy = false;
  let stopped = false;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The tracking worker did not start")), 45000);
    const settle = (action) => (value) => { clearTimeout(timer); action(value); };
    worker.onerror = settle((event) => reject(new Error(event.message || "The tracking worker stopped")));
    worker.onmessage = ({ data }) => { if (data.ready) settle(resolve)(); else if (data.failed) settle(reject)(new Error(data.failed)); };
  }).catch((error) => {
    worker.terminate();
    throw error;
  });
  worker.onmessage = ({ data }) => {
    if (data.idle) busy = false;
    else if (data.hands) handlers.hands(data.hands, data.at, data.took);
    else if ("body" in data) handlers.body(data.body, data.at);
    else if (data.bodyFailed) handlers.bodyFailed(new Error(data.bodyFailed));
    else if (data.error) handlers.failed(new Error(data.error));
  };
  worker.onerror = (event) => {
    stopped = true;
    handlers.failed(new Error(event.message || "The tracking worker stopped"));
  };
  return {
    inWorker: true,
    // Takes the newest picture, or none while the last one is still being worked on: old pictures would only add delay.
    offer(video, at, body) {
      if (busy || stopped) return false;
      busy = true;
      createImageBitmap(video).then((image) => worker.postMessage({ image, at, body }, [image]), (error) => {
        busy = false;
        handlers.failed(error);
      });
      return true;
    },
  };
}

async function startHere(handlers) {
  const { loadModels } = await import("./tracker-models.js");
  const models = await loadModels();
  return {
    inWorker: false,
    offer(video, at, body) {
      const startedAt = performance.now();
      if (body && models.body) {
        try { handlers.body(models.body.detectForVideo(video, at).landmarks?.[0] ?? null, at); }
        catch (error) {
          models.body = null;
          handlers.bodyFailed(error);
        }
      }
      try { handlers.hands(models.hands.detectForVideo(video, at), at, performance.now() - startedAt); }
      catch (error) { handlers.failed(error); }
      return true;
    },
  };
}

export async function startTracker(handlers) {
  try { return await startWorker(handlers); }
  catch (error) {
    console.warn("Tracking runs on the page because a worker could not", error);
    return startHere(handlers);
  }
}
