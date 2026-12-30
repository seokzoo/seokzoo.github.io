// 올리기 전에 실행: node learn_constitution/version.mjs
// 앱이 쓰는 파일 목록과 내용의 지문을 sw.js에 적는다. 지문이 바뀌면 설치된 앱이 새 내용을 받는다.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const at = (f) => new URL(f, import.meta.url);
export function build() {
  const list = (d) => readdirSync(at(d)).filter((f) => !f.startsWith(".")).sort().map((f) => d + f);
  const files = ["index.html", "style.css", "app.js", "parse.js", "guides.js", "guide-data.js", "g1.js", "g2.js", "g3.js", "g4.js", "manifest.json", "icon.svg", ...list("icons/"), ...list("data/")];
  const hash = createHash("sha256");
  for (const f of files) hash.update(f).update(readFileSync(at(f)));
  return readFileSync(at("sw.js"), "utf8")
    .replace(/^const VERSION = .*;$/m, `const VERSION = "${hash.digest("hex").slice(0, 12)}";`)
    .replace(/^const FILES = .*;$/m, `const FILES = ${JSON.stringify(["./", ...files])};`);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(at("sw.js"), build());
  console.log(readFileSync(at("sw.js"), "utf8").match(/VERSION = "(.*)"/)[1]);
}
