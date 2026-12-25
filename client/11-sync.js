const oldOpen = openBoard;
const oldEnd = endBoard;
const oldViewport = renderViewport;
endBoard = function () {
  oldEnd();
  resetLiveInk();
  roomEvents?.close();
  roomEvents = null;
  roomReady = false;
  remotePointers.clear();
  $('#remoteCursors').replaceChildren();
  $('#guestNotice').hidden = true;
};
openBoard = async function (id) {
  try {
    if (outgoing.length) {
      await flushOps();
      if (outgoing.length) {
        throw Error('Najpierw przywróć połączenie, aby nie stracić zmian.');
      }
    }
    const v = await api('/boards/' + id);
    state.boards[id] = v.board;
    oldOpen(id);
    lastView = structuredClone(v.board.elements);
    undoLocal = [];
    redoLocal = [];
    accountUI();
    connectRoom(id);
  } catch (e) {
    notify(e.message);
  }
};
function connectRoom(id) {
  roomEvents?.close();
  roomLastSeen = Date.now();
  roomReady = false;
  roomEvents = new EventSource('/api/boards/' + id + '/events?client=' + clientId);
  const source = roomEvents;
  for (const name of ['board', 'ops', 'ink', 'cursor', 'ping'])
    source.addEventListener(name, () => {
      if (source === roomEvents) {
        roomLastSeen = Date.now();
      }
    });
  roomEvents.addEventListener('board', (e) => {
    if (currentBoard !== id) {
      return;
    }
    const b = JSON.parse(e.data);
    roomReady = false;
    finishStroke();
    let elements = b.elements;
    for (const entry of outgoing)
      if (entry.id === id) {
        elements = mergePoints(elements, entry.ops);
      }
    getBoard(id).elements = elements;
    lastView = structuredClone(elements);
    renderShapes();
    for (const o of elements) dropRemoteInk(o.id);
    roomReady = true;
    flushOps();
  });
  roomEvents.addEventListener('ink', (e) => {
    if (currentBoard === id) {
      receiveInk(JSON.parse(e.data));
    }
  });
  roomEvents.addEventListener('ops', (e) => {
    if (currentBoard !== id) {
      return;
    }
    const ops = JSON.parse(e.data);
    applyOps(ops);
    lastView = mergePoints(lastView, ops);
    renderShapes();
    for (const o of ops.upserts) dropRemoteInk(o.id);
    for (const key of ops.remove) dropRemoteInk(key);
  });
  roomEvents.addEventListener('cursor', (e) => {
    const v = JSON.parse(e.data);
    const previous = remotePointers.get(v.client);
    if (v.seq !== undefined && previous?.seq !== undefined && v.seq <= previous.seq) {
      return;
    }
    remotePointers.set(v.client, { ...v, seen: Date.now() });
    paintCursors();
  });
  roomEvents.addEventListener('expired', () => {
    outgoing = [];
    endBoard();
    currentBoard = null;
    showHome();
    notify('Tablica tymczasowa wygasła po 24 godzinach.');
  });
  roomEvents.addEventListener('leave', (e) => {
    const client = JSON.parse(e.data).client;
    remotePointers.delete(client);
    for (const [key, r] of remoteInk)
      if (r.client === client) {
        dropRemoteInk(key);
      }
    paintCursors();
  });
  roomEvents.onerror = () => {
    roomReady = false;
    statusText('Łączenie…');
  };
  roomEvents.onopen = () => {
    roomLastSeen = Date.now();
    statusText('Synchronizacja…');
  };
}
function difference(before, after) {
  const a = new Map(before.map((o) => [o.id, o]));
  const b = new Map(after.map((o) => [o.id, o]));
  return {
    upserts: after.filter((o) => JSON.stringify(o) !== JSON.stringify(a.get(o.id))),
    remove: before.filter((o) => !b.has(o.id)).map((o) => o.id),
  };
}
function mergePoints(elements, ops) {
  const map = new Map(elements.map((o) => [o.id, o]));
  for (const id of ops.remove) map.delete(id);
  for (const o of ops.upserts) map.set(o.id, o);
  return [...map.values()];
}
function applyOps(ops) {
  if (currentBoard) {
    getBoard(currentBoard).elements = mergePoints(getBoard(currentBoard).elements, ops);
  }
}
function flushOps() {
  if (sending) {
    return currentFlush;
  }
  if (roomEvents && !roomReady) {
    retryOps();
    return Promise.resolve();
  }
  clearTimeout(opsRetry);
  sending = true;
  currentFlush = (async () => {
    try {
      while (outgoing.length && (!roomEvents || roomReady)) {
        const next = outgoing[0];
        await api('/boards/' + next.id + '/ops', { ...next.ops, client: clientId });
        outgoing.shift();
      }
      accountUI();
    } catch (e) {
      statusText('Nie zapisano · offline');
      notify(e.message);
    } finally {
      sending = false;
      retryOps();
    }
  })();
  return currentFlush;
}
function sendOps(ops) {
  outgoing.push({ id: currentBoard, ops: structuredClone(ops) });
  statusText('Zapisywanie…');
  flushOps();
}
pushHistory = function () {
  if (getBoard(currentBoard)?.readOnly) {
    return;
  }
  const now = getBoard(currentBoard).elements;
  const forward = difference(lastView, now);
  if (!forward.upserts.length && !forward.remove.length) {
    return;
  }
  undoLocal.push({ forward, back: difference(now, lastView) });
  if (undoLocal.length > 80) {
    undoLocal.shift();
  }
  redoLocal = [];
  lastView = structuredClone(now);
  sendOps(forward);
};
undo = function () {
  if (getBoard(currentBoard)?.readOnly) {
    return;
  }
  finishStroke();
  const entry = undoLocal.pop();
  if (!entry) {
    return;
  }
  applyOps(entry.back);
  lastView = structuredClone(getBoard(currentBoard).elements);
  redoLocal.push(entry);
  renderShapes();
  sendOps(entry.back);
};
redo = function () {
  if (getBoard(currentBoard)?.readOnly) {
    return;
  }
  const entry = redoLocal.pop();
  if (!entry) {
    return;
  }
  applyOps(entry.forward);
  lastView = structuredClone(getBoard(currentBoard).elements);
  undoLocal.push(entry);
  renderShapes();
  sendOps(entry.forward);
};
createBoard = function () {
  if (!account) {
    return enterGuest();
  }
  if (!account.subscription?.active && state.folders.some((f) => f.boards.length > 0)) {
    notify('Masz już darmową tablicę. Kolejne dodasz w planie miesięcznym.');
    return plan();
  }
  askName('Nowa tablica', 'Zapisz lekcję na swoim koncie.', 'Nowa tablica', async (name) => {
    try {
      await api('/workspace', { folders: state.folders });
      const v = await api('/boards', { name, folderId: currentFolder });
      state.boards[v.board.id] = v.board;
      (folder(currentFolder) || state.folders[0]).boards.push(v.board.id);
      await openBoard(v.board.id);
    } catch (e) {
      notify(e.message);
    }
  });
};
