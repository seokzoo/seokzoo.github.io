// 글과 데이터 검사: node --test learn_constitution/data.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseChapter } from "./parse.js";
import { GUIDES } from "./guide-data.js";
import { build } from "./version.mjs";

const text = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8");
const json = (f) => JSON.parse(text(`data/${f}.json`));
const ids = fs.readdirSync(new URL("data/", import.meta.url)).filter((f) => /^\d\d\.txt$/.test(f)).map((f) => f.slice(0, 2)).sort();
const raw = Object.fromEntries(ids.map((i) => [i, text(`data/${i}.txt`)]));
const chapters = Object.fromEntries(ids.map((i) => [i, parseChapter(raw[i])]));
const sections = ids.flatMap((i) => chapters[i].sections);
const secIds = new Set(sections.map((s) => s.id));
const fail = (list) => assert.deepEqual(list, []);

test("41개 단원이 모두 차례에 있고 제목·소개·절이 있음", () => {
  assert.equal(ids.length, 41);
  assert.deepEqual(json("toc").flatMap((p) => p.ch), ids);
  fail(ids.filter((i) => !chapters[i].title || !chapters[i].lead || !chapters[i].sections.length));
});
test("절 id가 겹치지 않고, 절로 가는 연결이 모두 살아 있음", () => {
  assert.equal(secIds.size, sections.length);
  fail(ids.flatMap((i) => [...raw[i].matchAll(/\[\[#([\w-]+)/g)].filter((m) => !secIds.has(m[1])).map((m) => `${i} ${m[1]}`)));
});
test("해석되지 않고 남은 기호가 없음", () => {
  const left = /\*\*|\[\[|\]\]|^(?:&gt;&gt;|!!|@@|::)/m;
  fail(ids.flatMap((i) => chapters[i].sections.flatMap((s) => s.blocks.filter((b) => b.html && left.test(b.html.replace(/<[^>]+>/g, "\n"))).map((b) => `${i} ${s.id} ${b.html.replace(/<[^>]+>/g, "\n").match(left)[0]}`))));
});
test("단원마다 그림이 있고, 그림마다 설명이 있음", () => {
  const used = sections.flatMap((s) => s.blocks.filter((b) => b.k === "guide").map((b) => b.id));
  fail(used.filter((g) => !GUIDES[g]));
  fail(Object.keys(GUIDES).filter((g) => !used.includes(g)));
  fail(ids.filter((i) => !chapters[i].sections.some((s) => s.blocks.some((b) => b.k === "guide"))));
  fail(Object.entries(GUIDES).filter(([, g]) => !g.title || g.steps.length < 2 || g.steps.some((s) => !s.c)).map(([k]) => k));
});
test("판례 상자의 번호·결론·날짜 형식", () => {
  const cases = sections.flatMap((s) => s.blocks.filter((b) => b.k === "case"));
  const ok = /^(위헌|헌법불합치|한정위헌|한정합헌|합헌|기각|각하|인용|파면|해산|위헌확인|대법원)(·(위헌|헌법불합치|한정위헌|한정합헌|합헌|기각|각하|인용))*$/;
  fail(cases.filter((c) => !/^\d{2,4}[가-힣]{1,2}\d+$/.test(c.id) || !ok.test(c.result) || !/^\d{4}\. \d{1,2}\. \d{1,2}\.$/.test(c.date)).map((c) => `${c.id} ${c.result} ${c.date}`));
});
test("조문 인용이 헌법에 있음", () => {
  const C = json("constitution"), all = JSON.stringify(C);
  const refs = sections.flatMap((s) => s.blocks.filter((b) => b.k === "art").map((b) => b.a)).concat(sections.flatMap((s) => s.arts));
  fail(refs.filter((a) => (/^\d+$/.test(a) ? +a < 1 || +a > 130 : !all.includes(a.replace(/\d/, "")))));
});
test("2017~2026 기출 250문항이 모두 절에 연결됨", () => {
  const E = json("exam");
  assert.equal(Object.keys(E).length, 250);
  fail(Object.entries(E).filter(([, [s]]) => !s.length || s.some((x) => !secIds.has(x))).map(([q]) => q));
});
test("sw.js가 지금 파일과 맞음 (아니면 node learn_constitution/version.mjs)", () => assert.equal(text("sw.js"), build()));
