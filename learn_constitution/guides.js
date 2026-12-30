// 움직이는 시각 자료. 내용은 guide-data.js에 있고, 여기서는 종류(type)별로 그린다.
// 각 종류는 { el, show(i) }를 돌려준다. show(i)는 i번째 단계의 상태를 그대로 만들므로 앞뒤 어디로든 갈 수 있다.
import { esc } from "./parse.js";

const NS = "http://www.w3.org/2000/svg";
const h = (cls, html = "", tag = "div") => {
  const el = document.createElement(tag);
  el.className = cls;
  el.innerHTML = html;
  return el;
};
const s = (tag, attrs) => {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
};
const mark = (els, i) => els.forEach((el, j) => {
  el.classList.toggle("on", j === i);
  el.classList.toggle("past", j < i);
});

// 절차: 마디를 차례로 지나간다. nodes: [{ t, s, gap }] gap은 다음 마디까지의 기간. 마디가 많으면 vertical
function track(spec) {
  const el = h(`g-track${spec.vertical ? " vertical" : ""}`);
  const nodes = spec.nodes.map((n) => {
    const node = h("node", `<span class="dot"></span><div class="txt"><b>${esc(n.t)}</b>${n.s ? `<span>${esc(n.s)}</span>` : ""}</div>${n.gap ? `<span class="gap">${esc(n.gap)}</span>` : ""}`);
    el.append(node);
    return node;
  });
  return { el, show: (i) => mark(nodes, spec.steps[i].at ?? i) };
}

// 좌석: 전체 가운데 몇 석이 필요한지 색으로 채운다. groups를 주면 묶음마다 다른 색
function seatPositions(total) {
  if (total <= 30) {
    const rows = total <= 11 ? 1 : 2, out = [];
    for (let r = 0, left = total; r < rows; r++) {
      const n = Math.ceil(left / (rows - r));
      for (let i = 0; i < n; i++) out.push([160 + (i - (n - 1) / 2) * Math.min(30, 300 / n), 40 + r * 32, 11]);
      left -= n;
    }
    return { pos: out, box: `0 0 320 ${rows === 1 ? 80 : 112}` };
  }
  const rows = 9, r0 = 62, gap = 11.5, radii = Array.from({ length: rows }, (_, i) => r0 + i * gap);
  const sum = radii.reduce((a, b) => a + b, 0);
  const counts = radii.map((r) => Math.floor((total * r) / sum));
  for (let left = total - counts.reduce((a, b) => a + b, 0), i = rows - 1; left > 0; left--, i = (i + rows - 1) % rows) counts[i]++;
  const out = [];
  radii.forEach((r, k) => {
    for (let i = 0; i < counts[k]; i++) {
      const a = Math.PI * (1 - i / (counts[k] - 1));
      out.push([170 + r * Math.cos(a), 172 - r * Math.sin(a), 4, a]);
    }
  });
  out.sort((p, q) => q[3] - p[3] || p[0] - q[0]); // 왼쪽 부채꼴부터 채운다
  return { pos: out, box: "0 0 340 180" };
}
function seats(spec) {
  const el = h("g-seats");
  const { pos, box } = seatPositions(spec.total);
  const svg = s("svg", { viewBox: box, "aria-hidden": "true" });
  const dots = pos.map(([x, y, r]) => {
    const c = s("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r });
    svg.append(c);
    return c;
  });
  const num = h("num"), legend = h("legend");
  el.append(svg, num, legend);
  return {
    el,
    show(i) {
      const st = spec.steps[i];
      const groups = st.groups ?? [{ n: st.n, tone: st.tone ?? "blue", t: st.label }];
      let k = 0;
      dots.forEach((d) => d.setAttribute("class", ""));
      groups.forEach((g) => {
        for (let j = 0; j < g.n && k < dots.length; j++, k++) {
          dots[k].setAttribute("class", `f ${g.tone}`);
          dots[k].style.transitionDelay = `${Math.min(j * (spec.total > 30 ? 2 : 70), 600)}ms`;
        }
      });
      const n = groups.reduce((a, g) => a + g.n, 0);
      num.innerHTML = `<b>${st.big ?? `${n}${spec.unit ?? "명"}`}</b><span>${esc(st.label ?? "")}</span>`;
      legend.innerHTML = st.groups ? groups.map((g) => `<span class="${g.tone}">${esc(g.t)} ${g.n}</span>`).join("") : "";
    },
  };
}

// 관문: 사례 하나가 심사 단계를 차례로 통과하거나 걸린다. gates: [{ t, s }], steps: [{ at, r: "pass" | "fail" }]
function gates(spec) {
  const el = h("g-gates", spec.subject ? `<p class="subject">${esc(spec.subject)}</p>` : "");
  const list = spec.gates.map((g) => {
    const node = h("gate", `<span class="sign" aria-hidden="true"></span><div><b>${esc(g.t)}</b>${g.s ? `<span>${esc(g.s)}</span>` : ""}</div>`);
    el.append(node);
    return node;
  });
  const end = h("verdict");
  el.append(end);
  return {
    el,
    show(i) {
      mark(list, spec.steps[i].at ?? i);
      list.forEach((n) => n.classList.remove("pass", "fail"));
      for (let j = 0; j <= i; j++) {
        const st = spec.steps[j], at = st.at ?? j;
        if (st.r && list[at]) list[at].classList.add(st.r);
      }
      const v = spec.steps[i].v;
      end.textContent = v ?? "";
      end.className = `verdict${v ? " show" : ""} ${spec.steps[i].tone ?? ""}`;
    },
  };
}

// 흐름: 기관들 사이를 오가는 순서. actors: [이름], steps: [{ from, to, t }]
function flow(spec) {
  const n = spec.actors.length;
  const el = h("g-flow");
  el.style.setProperty("--n", n);
  const heads = spec.actors.map((a) => {
    const node = h("actor", esc(a));
    el.append(node);
    return node;
  });
  const rows = spec.steps.map((st) => {
    const lo = Math.min(st.from, st.to), hi = Math.max(st.from, st.to);
    const self = st.from === st.to;
    const node = h(`msg${self ? " self" : st.to < st.from ? " left" : ""}`, `<span class="label">${esc(st.t)}</span>${self ? "" : '<span class="arrow" aria-hidden="true"></span>'}`);
    node.style.setProperty("--a", lo);
    node.style.setProperty("--w", hi - lo + 1);
    el.append(node);
    return node;
  });
  return {
    el,
    show(i) {
      mark(rows, i);
      const { from, to } = spec.steps[i];
      heads.forEach((a, j) => a.classList.toggle("on", j === from || j === to));
    },
  };
}

// 비교: 줄을 하나씩 밝힌다. cols: ["", 왼쪽, 오른쪽], rows: [[기준, 왼쪽, 오른쪽]]
function compare(spec) {
  const el = h("g-compare");
  el.style.setProperty("--n", spec.cols.length - 1);
  el.append(h("line head", spec.cols.map((c) => `<span>${esc(c)}</span>`).join("")));
  const rows = spec.rows.map((r) => {
    const node = h("line", r.map((c, i) => `<span${i ? "" : ' class="key"'}>${esc(c)}</span>`).join(""));
    el.append(node);
    return node;
  });
  return { el, show: (i) => mark(rows, spec.steps[i].at ?? i) };
}

// 층위: 위에서 아래로 넓어진다. levels: [{ t, s }]
function stack(spec) {
  const el = h("g-stack");
  const n = spec.levels.length;
  const rows = spec.levels.map((l, i) => {
    const node = h("level", `<b>${esc(l.t)}</b>${l.s ? `<span>${esc(l.s)}</span>` : ""}`);
    node.style.setProperty("--w", `${spec.flat ? 100 : 52 + (48 * i) / Math.max(1, n - 1)}%`);
    el.append(node);
    return node;
  });
  return { el, show: (i) => mark(rows, spec.steps[i].at ?? i) };
}

// 막대: 값의 크기를 비교한다. bars: [{ t, v, l }], steps: [{ at: [번호] }]
function bars(spec) {
  const max = Math.max(...spec.bars.map((b) => b.v));
  const el = h("g-bars");
  const rows = spec.bars.map((b) => {
    const node = h("bar", `<span class="name">${esc(b.t)}</span><span class="rail"><i style="--v:${(b.v / max) * 100}%"></i></span><span class="val">${esc(b.l ?? `${b.v}${spec.unit ?? ""}`)}</span>`);
    el.append(node);
    return node;
  });
  return {
    el,
    show(i) {
      const seen = new Set(spec.steps.slice(0, i + 1).flatMap((st) => st.at));
      rows.forEach((r, j) => {
        r.classList.toggle("on", spec.steps[i].at.includes(j));
        r.classList.toggle("past", seen.has(j) && !spec.steps[i].at.includes(j));
      });
    },
  };
}

// 저울: 두 이익의 무게를 견준다. steps: [{ l, r, tilt }] tilt는 왼쪽이 무거우면 음수
function scale(spec) {
  const el = h("g-scale", `<div class="beam"><div class="pan l"><b>${esc(spec.left)}</b><span></span></div><div class="pan r"><b>${esc(spec.right)}</b><span></span></div></div><div class="post"></div>`);
  const [l, r] = el.querySelectorAll(".pan span");
  return {
    el,
    show(i) {
      const st = spec.steps[i];
      el.style.setProperty("--tilt", `${(st.tilt ?? 0) * 7}deg`);
      l.textContent = st.l ?? "";
      r.textContent = st.r ?? "";
      el.classList.toggle("heavy-l", (st.tilt ?? 0) < 0);
      el.classList.toggle("heavy-r", (st.tilt ?? 0) > 0);
    },
  };
}

export const TYPES = { track, seats, gates, flow, compare, stack, bars, scale };

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const readTime = (text) => Math.max(2600, 900 + text.length * 85); // 설명을 읽을 시간

export function mountGuide(id, spec) {
  const fig = h("guide", "", "figure");
  fig.dataset.guide = id;
  fig.tabIndex = -1;
  const view = TYPES[spec.type](spec);
  const bar = h("g-bar", `<button type="button" class="play" aria-label="재생"></button><button type="button" class="prev" aria-label="이전 단계">←</button><button type="button" class="next" aria-label="다음 단계">→</button><div class="segs">${spec.steps.map((_, i) => `<button type="button" aria-label="${i + 1}단계로"><i></i></button>`).join("")}</div>`);
  const cap = h("g-cap", "", "p");
  cap.setAttribute("aria-live", "polite");
  fig.append(h("g-title", esc(spec.title), "figcaption"), h("g-stage"), cap, bar);
  fig.querySelector(".g-stage").append(view.el);

  const last = spec.steps.length - 1;
  const segs = [...bar.querySelectorAll(".segs button")];
  const play = bar.querySelector(".play");
  let at = 0, timer = 0, playing = false, touched = false;

  const draw = () => {
    view.show(at);
    cap.textContent = spec.steps[at].c;
    segs.forEach((b, i) => {
      b.classList.toggle("done", i < at);
      b.classList.toggle("now", i === at);
      b.style.setProperty("--d", `${readTime(spec.steps[at].c)}ms`);
    });
    fig.classList.toggle("playing", playing);
    play.setAttribute("aria-label", playing ? "멈춤" : at === last ? "처음부터 재생" : "재생");
    bar.querySelector(".prev").disabled = at === 0;
    bar.querySelector(".next").disabled = at === last;
  };
  const schedule = () => {
    clearTimeout(timer);
    if (!playing) return;
    if (at === last) {
      playing = false;
      return draw();
    }
    timer = setTimeout(() => {
      at++;
      draw();
      schedule();
    }, readTime(spec.steps[at].c));
  };
  const api = {
    el: fig,
    go(i) {
      touched = true;
      playing = false;
      clearTimeout(timer);
      at = Math.max(0, Math.min(last, i));
      draw();
    },
    step: (d) => api.go(at + d),
    toggle() {
      touched = true;
      if (!playing && at === last) at = 0;
      playing = !playing;
      draw();
      schedule();
    },
    pause() {
      if (!playing) return;
      playing = false;
      clearTimeout(timer);
      draw();
    },
    // 화면에 들어오면 한 번만 저절로 재생한다. 사용자가 만졌으면 건드리지 않는다.
    enter() {
      if (touched || playing || still()) return;
      touched = true;
      playing = true;
      draw();
      schedule();
    },
  };
  play.onclick = api.toggle;
  bar.querySelector(".prev").onclick = () => api.step(-1);
  bar.querySelector(".next").onclick = () => api.step(1);
  segs.forEach((b, i) => (b.onclick = () => api.go(i)));
  draw();
  return api;
}
