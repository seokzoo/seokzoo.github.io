// One-off: creates the push signing key. The private half goes straight into the GitHub secret and is
// never written to disk; the public half goes into push-key.js, which has to be committed.
//   node action/sender/setup.mjs          (needs the gh CLI, signed in)
// --force replaces an existing key, which invalidates every registered device.
import { generateKeyPairSync } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { VAPID_PUBLIC_KEY } from "../push-key.js";

const REPO = "seokzoo/seokzoo.github.io";
if (VAPID_PUBLIC_KEY && !process.argv.includes("--force")) {
  console.error("push-key.js already has a key. Use --force to replace it (devices must register again).");
  process.exit(1);
}
const { d, x, y } = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ format: "jwk" });
const publicKey = Buffer.concat([Buffer.from([4]), Buffer.from(x, "base64url"), Buffer.from(y, "base64url")]).toString("base64url");
execFileSync("gh", ["secret", "set", "ACTION_VAPID_PRIVATE_KEY", "-R", REPO], { input: d, stdio: ["pipe", "inherit", "inherit"] });
const file = new URL("../push-key.js", import.meta.url);
writeFileSync(file, readFileSync(file, "utf8").replace(/VAPID_PUBLIC_KEY = "[^"]*"/, `VAPID_PUBLIC_KEY = "${publicKey}"`));
console.log("Done. Commit and push action/push-key.js, then turn notifications on from the page.");
