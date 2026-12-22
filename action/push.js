// "매매 신호 알림" card: subscribes this device to Web Push and shows the subscription to register.
// The page has no server, so the subscription is copied by hand into a GitHub secret (README).
import { $ } from "./ui.js";
import { VAPID_PUBLIC_KEY } from "./push-key.js";

const LS_KEY = "action.push.endpoint"; // endpoint last copied for registering, to notice when it changes

const keyBytes = (b64url) => Uint8Array.from(atob(b64url.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export async function initPush() {
  const say = (text) => ($("#pushState").textContent = text);
  const isIos = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!VAPID_PUBLIC_KEY) return say("아직 준비 중입니다: 발송 키가 등록되지 않았습니다.");
  if (!("serviceWorker" in navigator) || !("PushManager" in window))
    return say(isIos ? "iPhone·iPad에서는 공유 버튼 → 홈 화면에 추가한 뒤, 그 아이콘으로 열어 알림을 켜세요 (iOS 16.4 이상)." : "이 브라우저는 푸시 알림을 지원하지 않습니다.");

  let reg;
  try {
    await navigator.serviceWorker.register("sw.js");
    reg = await navigator.serviceWorker.ready;
  } catch (e) {
    return say(`알림을 준비하지 못했습니다: ${e.message}`);
  }

  async function show() {
    const sub = await reg.pushManager.getSubscription();
    const known = localStorage.getItem(LS_KEY);
    $("#pushOn").hidden = !!sub;
    $("#pushOff").hidden = $("#pushSub").hidden = !sub;
    if (sub) {
      $("#pushJson").value = JSON.stringify(sub);
      if (!known) say("한 단계 남았습니다: 아래 구독 정보를 복사해 등록하세요.");
      else say(known === sub.endpoint ? "이 기기에서 알림이 켜져 있습니다." : "⚠ 구독 정보가 바뀌었습니다. 아래 내용을 다시 등록해야 알림이 옵니다.");
    } else if (Notification.permission === "denied") say("알림이 차단되어 있습니다. 기기 설정에서 이 앱의 알림을 허용하세요.");
    else say(known ? "⚠ 알림 구독이 끊겼습니다. 다시 켜고 구독 정보를 새로 등록하세요." : "이 기기에서는 알림이 꺼져 있습니다.");
  }

  $("#pushOn").addEventListener("click", async () => {
    try {
      if ((await Notification.requestPermission()) === "granted")
        await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) });
      await show();
    } catch (e) {
      say(`알림을 켜지 못했습니다: ${e.message}`);
    }
  });
  $("#pushOff").addEventListener("click", async () => {
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    localStorage.removeItem(LS_KEY);
    await show();
  });
  $("#pushCopy").addEventListener("click", async () => {
    localStorage.setItem(LS_KEY, JSON.parse($("#pushJson").value).endpoint);
    try {
      await navigator.clipboard.writeText($("#pushJson").value);
      $("#pushCopy").textContent = "복사됨";
    } catch {
      $("#pushJson").select(); // clipboard blocked: leave it selected to copy by hand
    }
  });
  await show();
}
