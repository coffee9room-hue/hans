// ─────────────────────────────────────────────────────────────
// 사이버 아레나 · nav.js — 1m 격자 A* 길찾기 + 공용 flow field
// ─────────────────────────────────────────────────────────────
import { CFG } from './data.js';

const N = 200;
const HALF = 100;

export function buildNav(world) {
  const blocked = new Uint8Array(N * N);
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const x = ix - HALF + 0.5, z = iz - HALF + 0.5;
      blocked[iz * N + ix] = world.circleBlocked(x, z, 0.75) ? 1 : 0;
    }
  }

  const gScore = new Float32Array(N * N);
  const fScore = new Float32Array(N * N);
  const cameFrom = new Int32Array(N * N);
  const stamp = new Int32Array(N * N);
  const closed = new Int32Array(N * N);
  let curStamp = 0;
  // binary heap
  const heapIdx = new Int32Array(N * N + 8);
  const heapF = new Float32Array(N * N + 8);
  let heapSize = 0;
  function heapPush(idx, f) {
    let i = heapSize++;
    heapIdx[i] = idx; heapF[i] = f;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= heapF[i]) break;
      const ti = heapIdx[p], tf = heapF[p];
      heapIdx[p] = heapIdx[i]; heapF[p] = heapF[i]; heapIdx[i] = ti; heapF[i] = tf;
      i = p;
    }
  }
  function heapPop() {
    const top = heapIdx[0];
    heapSize--;
    if (heapSize > 0) {
      heapIdx[0] = heapIdx[heapSize]; heapF[0] = heapF[heapSize];
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1; let m = i;
        if (l < heapSize && heapF[l] < heapF[m]) m = l;
        if (r < heapSize && heapF[r] < heapF[m]) m = r;
        if (m === i) break;
        const ti = heapIdx[m], tf = heapF[m];
        heapIdx[m] = heapIdx[i]; heapF[m] = heapF[i]; heapIdx[i] = ti; heapF[i] = tf;
        i = m;
      }
    }
    return top;
  }

  function cellOf(x, z) {
    const ix = Math.max(0, Math.min(N - 1, Math.floor(x + HALF)));
    const iz = Math.max(0, Math.min(N - 1, Math.floor(z + HALF)));
    return iz * N + ix;
  }
  function cellCenter(idx) {
    const ix = idx % N, iz = (idx / N) | 0;
    return { x: ix - HALF + 0.5, z: iz - HALF + 0.5 };
  }
  function nearestFreeCell(x, z) {
    let idx = cellOf(x, z);
    if (!blocked[idx]) return idx;
    const ix0 = idx % N, iz0 = (idx / N) | 0;
    for (let r = 1; r <= 14; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const ix = ix0 + dx, iz = iz0 + dz;
          if (ix < 0 || iz < 0 || ix >= N || iz >= N) continue;
          const j = iz * N + ix;
          if (!blocked[j]) return j;
        }
      }
    }
    return idx;
  }

  const DIRS = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142],
  ];

  // A*: 반환 [{x,z}, ...] (도착점 포함, 시작점 제외)
  function findPath(sx, sz, tx, tz) {
    const s = nearestFreeCell(sx, sz);
    const t = nearestFreeCell(tx, tz);
    if (s === t) return [{ x: tx, z: tz }];
    curStamp++;
    heapSize = 0;
    const tix = t % N, tiz = (t / N) | 0;
    const hx = (i) => { const ix = i % N, iz = (i / N) | 0; const dx = Math.abs(ix - tix), dz = Math.abs(iz - tiz); return (dx + dz) + (1.4142 - 2) * Math.min(dx, dz); };
    gScore[s] = 0; fScore[s] = hx(s); cameFrom[s] = -1; stamp[s] = curStamp;
    heapPush(s, fScore[s]);
    let expanded = 0; let found = false;
    while (heapSize > 0 && expanded < 6000) {
      const cur = heapPop();
      if (closed[cur] === curStamp) continue;
      closed[cur] = curStamp;
      if (cur === t) { found = true; break; }
      expanded++;
      const cix = cur % N, ciz = (cur / N) | 0;
      for (let d = 0; d < 8; d++) {
        const dx = DIRS[d][0], dz = DIRS[d][1], cost = DIRS[d][2];
        const nix = cix + dx, niz = ciz + dz;
        if (nix < 0 || niz < 0 || nix >= N || niz >= N) continue;
        const ni = niz * N + nix;
        if (blocked[ni]) continue;
        if (dx !== 0 && dz !== 0) {
          if (blocked[ciz * N + nix] || blocked[niz * N + cix]) continue;
        }
        if (closed[ni] === curStamp) continue;
        const ng = gScore[cur] + cost;
        if (stamp[ni] !== curStamp || ng < gScore[ni]) {
          stamp[ni] = curStamp; gScore[ni] = ng; cameFrom[ni] = cur;
          const f = ng + hx(ni);
          fScore[ni] = f;
          heapPush(ni, f);
        }
      }
    }
    if (!found) return null;
    const rev = [];
    let c = t; let guard = 0;
    while (c !== -1 && guard++ < 2000) { rev.push(cellCenter(c)); c = cameFrom[c]; }
    rev.reverse();
    // 경로 압축(직선 가시성)
    const out = [];
    let anchor = { x: sx, z: sz };
    let i = 1;
    while (i < rev.length) {
      let far = i;
      for (let j = Math.min(rev.length - 1, i + 14); j > i; j--) {
        if (walkableLine(anchor.x, anchor.z, rev[j].x, rev[j].z)) { far = j; break; }
      }
      out.push(rev[far]); anchor = rev[far]; i = far + 1;
    }
    if (out.length === 0) out.push({ x: tx, z: tz });
    return out;
  }

  function walkableLine(x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1;
    const d = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(d / 0.5));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = x1 + dx * t, z = z1 + dz * t;
      if (blocked[cellOf(x, z)]) {
        // 셀 반경 여유 — 실제 반경 0.55로 재확인
        if (world.circleBlocked(x, z, 0.55)) return false;
      }
    }
    return true;
  }

  // ── 공용 flow field (자기장 안쪽 이동) ──
  const flow = new Int32Array(N * N);
  let flowTargetIdx = -1;
  let flowCX = 1e9, flowCZ = 1e9;
  const queue = new Int32Array(N * N);

  function computeFlow(cx, cz) {
    const t = nearestFreeCell(cx, cz);
    flowTargetIdx = t;
    flowCX = cx; flowCZ = cz;
    flow.fill(-1);
    let head = 0, tail = 0;
    queue[tail++] = t; flow[t] = t;
    while (head < tail) {
      const cur = queue[head++];
      const cix = cur % N, ciz = (cur / N) | 0;
      for (let d = 0; d < 4; d++) {
        const nix = cix + (d === 0 ? 1 : d === 1 ? -1 : 0);
        const niz = ciz + (d === 2 ? 1 : d === 3 ? -1 : 0);
        if (nix < 0 || niz < 0 || nix >= N || niz >= N) continue;
        const ni = niz * N + nix;
        if (blocked[ni] || flow[ni] !== -1) continue;
        flow[ni] = cur;
        queue[tail++] = ni;
      }
    }
  }
  function ensureFlow(cx, cz) {
    const moved = Math.hypot(cx - flowCX, cz - flowCZ);
    if (flowTargetIdx < 0 || moved > 1.5) computeFlow(cx, cz);
  }
  // flow 방향(안전지대 쪽 next cell) 반환: {x,z} 단위벡터 또는 null
  function flowDir(x, z) {
    const c = cellOf(x, z);
    let nx = flow[c];
    if (nx === -1 || nx === c) return null;
    // 2칸 앞을 봐서 부드럽게
    let far = nx;
    const f2 = flow[nx];
    if (f2 !== -1 && f2 !== nx) far = f2;
    const a = cellCenter(c), b = cellCenter(far);
    const dx = b.x - a.x, dz = b.z - a.z;
    const d = Math.hypot(dx, dz) || 1;
    return { x: dx / d, z: dz / d };
  }

  // 안전지대 안 랜덤 자유 지점
  function randomFreeNear(cx, cz, rMin, rMax, rng) {
    for (let i = 0; i < 40; i++) {
      const a = rng() * Math.PI * 2;
      const r = rMin + rng() * (rMax - rMin);
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (Math.abs(x) > 95 || Math.abs(z) > 95) continue;
      if (!world.circleBlocked(x, z, 1.0)) return { x, z };
    }
    return { x: cx, z: cz };
  }

  return { N, blocked, cellOf, cellCenter, nearestFreeCell, findPath, walkableLine, computeFlow, ensureFlow, flowDir, randomFreeNear, isBlockedCell: (x, z) => blocked[cellOf(x, z)] === 1 };
}
