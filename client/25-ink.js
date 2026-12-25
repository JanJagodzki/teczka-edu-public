class InkPreview {
  constructor(parent, o) {
    this.root = document.createElementNS(svg.namespaceURI, 'g');
    this.root.setAttribute('opacity', o.marker ? '.32' : '1');
    this.root.setAttribute('fill', 'none');
    this.root.setAttribute('stroke', o.color);
    this.root.setAttribute('stroke-width', o.width);
    this.root.setAttribute('stroke-linecap', 'round');
    this.root.setAttribute('stroke-linejoin', 'round');
    parent.append(this.root);
    this.nodes = [];
    this.count = 0;
  }
  paint(points, count = points.length) {
    const start = Math.max(0, Math.floor((this.count - 2) / 128));
    for (let i = start; i * 128 < count - 1; i++) {
      let node = this.nodes[i];
      if (!node) {
        node = document.createElementNS(svg.namespaceURI, 'polyline');
        this.root.append(node);
        this.nodes[i] = node;
      }
      node.setAttribute(
        'points',
        points
          .slice(i * 128, Math.min(count, i * 128 + 129))
          .map((p) => p.x + ',' + p.y)
          .join(' ')
      );
    }
    this.count = count;
  }
  remove() {
    this.root.remove();
  }
}
const liveSvg = document.createElementNS(svg.namespaceURI, 'svg');
const liveViewport = document.createElementNS(svg.namespaceURI, 'g');
liveSvg.setAttribute('aria-hidden', 'true');
liveSvg.style.cssText =
  'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;contain:strict;transform:translateZ(0)';
liveSvg.append(liveViewport);
svg.after(liveSvg);
liveViewport.append(draftEl);
const liveViewportBase = renderViewport;
renderViewport = function () {
  liveViewportBase();
  liveViewport.setAttribute('transform', viewport.getAttribute('transform'));
};
const remoteInk = new Map();
const remoteInkLayer = document.createElementNS(svg.namespaceURI, 'g');
remoteInkLayer.style.pointerEvents = 'none';
liveViewport.insertBefore(remoteInkLayer, draftEl);
let remoteInkFrame = 0;
let liveTimer = 0;
let liveBusy = false;
let liveAt = 0;
function streamInk(g) {
  if (
    liveTimer ||
    liveBusy ||
    !g ||
    g !== gesture ||
    !roomEvents ||
    roomEvents.readyState !== 1
  ) {
    return;
  }
  liveTimer = setTimeout(
    async () => {
      liveTimer = 0;
      if (g !== gesture || !currentBoard) {
        return;
      }
      if ((g.liveCount || 0) >= g.obj.points.length) {
        return;
      }
      const offset = Math.max(0, (g.liveCount || 0) - 1);
      const points = g.obj.points.slice(offset, offset + 256);
      if (!points.length) {
        return;
      }
      const boardId = currentBoard;
      liveBusy = true;
      liveAt = performance.now();
      try {
        await api('/boards/' + boardId + '/ink', {
          client: clientId,
          id: g.obj.id,
          color: g.obj.color,
          width: g.obj.width,
          marker: g.obj.marker,
          offset,
          points,
        });
        g.liveCount = offset + points.length;
      } catch {
        g.liveCount = 0;
      } finally {
        liveBusy = false;
        if (g === gesture && (g.liveCount || 0) < g.obj.points.length) {
          streamInk(g);
        }
      }
    },
    Math.max(0, 20 - (performance.now() - liveAt))
  );
}
function dropRemoteInk(id) {
  const v = remoteInk.get(id);
  if (v) {
    v.preview.remove();
    remoteInk.delete(id);
  }
}
function receiveInk(v) {
  if (shapeNodes.has(v.id)) {
    return;
  }
  let r = remoteInk.get(v.id);
  if (r && v.offset === 0) {
    dropRemoteInk(v.id);
    r = null;
  }
  if (!r) {
    if (v.offset !== 0) {
      return;
    }
    r = { client: v.client, points: [], shown: 0, preview: new InkPreview(remoteInkLayer, v) };
    remoteInk.set(v.id, r);
  }
  if (v.offset > r.points.length) {
    return;
  }
  r.points.length = v.offset;
  r.points.push(...v.points);
  r.from = Math.min(r.shown, r.points.length);
  r.at = performance.now();
  r.seen = r.at;
  if (!remoteInkFrame) {
    remoteInkFrame = requestAnimationFrame(paintRemoteInk);
  }
}
function paintRemoteInk(now) {
  remoteInkFrame = 0;
  let moving = false;
  for (const [id, r] of remoteInk) {
    if (now - r.seen > 5000) {
      dropRemoteInk(id);
      continue;
    }
    const f = Math.min(1, (now - r.at) / 16);
    r.shown = Math.min(
      r.points.length,
      Math.max(2, Math.ceil(r.from + (r.points.length - r.from) * f))
    );
    r.preview.paint(r.points, r.shown);
    if (f < 1) {
      moving = true;
    }
  }
  if (moving) {
    remoteInkFrame = requestAnimationFrame(paintRemoteInk);
  }
}
setInterval(() => {
  for (const [id, r] of remoteInk)
    if (performance.now() - r.seen > 5000) {
      dropRemoteInk(id);
    }
}, 2000);
