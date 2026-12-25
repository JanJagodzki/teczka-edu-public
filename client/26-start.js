function resetLiveInk() {
  clearTimeout(liveTimer);
  liveTimer = 0;
  cancelAnimationFrame(remoteInkFrame);
  remoteInkFrame = 0;
  for (const id of remoteInk.keys()) dropRemoteInk(id);
}
function commitInk(o) {
  const copy = structuredClone(o);
  const forward = { upserts: [copy], remove: [] };
  const back = { upserts: [], remove: [o.id] };
  undoLocal.push({ forward, back });
  if (undoLocal.length > 80) {
    undoLocal.shift();
  }
  redoLocal = [];
  lastView.push(copy);
  sendOps(forward);
}
boot();
