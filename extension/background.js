// SAFEGUARD background worker.
// When the page script finds a concern it (1) tells the linked parent, using only
// a category and a level, and (2) opens SAFEGUARD so the child can check in.

const COOLDOWN_MS = 10 * 60 * 1000; // at most one check-in per level every 10 minutes
const NOTIF_ICON = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAoCAYAAACM/rhtAAAHdklEQVR42rWZX6xUVxXGf2vvfc78ufeOQKCmaLRFUwItbVOCVmuixMTGYlr7cCGmUZoaNfGhykOrbwR9kdpWk5qorWgvRRou2toKEaxp8EGqpRWFUAoUsCmI1gtyL8zMnTln7+XDmTPcucz9C+7kZM7smez9nW+tb6211xFao39Q7fbV4u9bP1QpzZ+zNk2S1aTpzaivoCBkV34PIHrlc0bsiBV3wNlosNY8P/DEhvkj/f1qt28XT75nDu6BR6t3q3OPGLGL8SkhbYDqpYW7Ab3COSOCtQWscYTgj0iaPvz9DT0vDg6qXb1avOTg1j5y4ZtRsfyD4BN8o+4RxKgYxi0q2mLgKs6pahDQyJWssxFJUlv36Ia+H/YPqhWABx6/uMq48o6kMRIIqoLYq8nS9OfUoyLFQsX4Zu1zG7/bu1P6v3fuPWUX/dXa6HrfrIfZgjOASGsuZJ4xO8DqI1cyPk1OmiS5zZWjaG3kSouS+ogXMTMCJ4AxoAEaTcX77HdnoBAJ1mTfNczkYcUmSc0X48qiRFjrCLJGfaqIyPScOmNLFZIEkkQpRsL173N85KYIZ4V9B5u8fcpzsa7ELgObqxedBgEqoiFVo7LGoWFZSJtiEJnUhJKZME2g1lSchYXzLbfeEHHb0ohF77c5BFZ+NOadM579hxIOvJnwz38FfKLEsRBbkBbrTMSmiPFpE5Rlcv/G8zoZc9aATzMTCnDNHMNNH45YvjRi8QccUdTGRWhtasylOe/h+NspfzuUcOhIwn+GAhqgGAuRg+CnYPP+jedVJgCHwmhDmdMrLLkuYsXSiBs/5CgXpQOUtNgdO1SzayzYRlM5ejxl/4GEI2+lDJ8PFApCzn03otxk4CILq+8qsXxJxLyK6WRKWv5o6DrGgg6t9QqxsGxJxLIlESMXlDfeTNixa5TRUcVKdyuarvRKBqKnKHx6RYF5FUMI2Zy2TGiEaY+xDxJCBrjSJ9y+IqbSK4T0cvO2RdkR5cfcC5kjV+uKtkAbcymXznbkD5dHgTwETSbOSwmcy0Eac7l/zXhodxfoeOCJwhpdHLPbgrMdwTMp7WPJ6CYSIxNkiLHJfcaEtRQcAgz+qMruZ+ukaSv9dWF3suziuipYrozFPLzs3lrn+KGE5utKoSR86vPFzOdMJ4UySXZx3UqhDsqnAJL709gQZAy8sqvB63saRLGw4FrLLXfElx5+LL4x++qMRTIFi3msy4Hm4N7Yl7Dn+TpxQYgKcw7qMqorJQJ6lZzOiDDmY1pQxC8mpqB1xBnuFBgmJL0gRAfPyTPEi0xDlQgPGaCSMIdrfvGZbbfeEHHb0ohF77c5BFZ+NOadM579hxIOvJnwz38FfKLEsRBbkBbrTMSmiPFpE5Rlcv/G8zoZc9aATzMTCnDNHMNNH45YvjRi8QccUdTGRWhtasylOe/h+NspfzuUcOhIwn+GAhqgGAuRg+CnYPP+jedVJgCHwmhDmdMrLLkuYsXSiBs/5CgXpQOUtNgdO1SzayzYRlM5ejxl/4GEI2+lDJ8PFApCzn03otxk4CILq+8qsXxJxLyK6WRKWv5o6DrGgg6t9QqxsGxJxLIlESMXlDfeTNixa5TRUcVKdyuarvRKBqKnKHx6RYF5FUMI2Zy2TGiEaY+xDxJCBrjSJ9y+IqbSK4T0cvO2RdkR5cfcC5kjV+uKtkAbcymXznbkD5dHgTwETSbOSwmcy0Eac7l/zXhodxfoeOCJwhpdHLPbgrMdwTMp7WPJ6CYSIxNkiLHJfcaEtRQcAgz+qMruZ+ukaSv9dWF3suziuipYrozFPLzs3lrn+KGE5utKoSR86vPFzOdMJ4UySXZx3UqhDsqnAJL709gQZAy8sqvB63saRLGw4FrLLXfElx5+LL4x++qMRTIFi3msy4Hm4N7Yl7Dn+TpxQYgKcAAAAASUVORK5CYII=";

function getConfig() {
  return chrome.storage.local.get(["site", "token", "safetyId", "name"]);
}

function checkinUrl(cfg, severity) {
  return cfg.site + "/student-login.html?auto=face&next=check-in&level=" + severity +
    "#sid=" + encodeURIComponent(cfg.safetyId || "");
}

// Returns "ok" or "revoked". Throws if the server cannot be reached.
async function sendEvent(cfg, ev) {
  const res = await fetch(cfg.site + "/api/devices/event", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + cfg.token },
    body: JSON.stringify(ev)
  });
  if (res.status === 401) {
    // The parent disconnected this browser
    await chrome.storage.local.remove(["token", "safetyId", "name", "pending"]);
    return "revoked";
  }
  if (!res.ok) throw new Error("status " + res.status);
  return "ok";
}

async function queueEvent(ev) {
  const { pending = [] } = await chrome.storage.local.get("pending");
  pending.push({ ...ev, t: Date.now() });
  await chrome.storage.local.set({ pending: pending.slice(-10) });
}

// If the server was unreachable, try again every minute so the parent is not missed
async function flushPending() {
  const cfg = await getConfig();
  if (!cfg.token) return;
  const { pending = [] } = await chrome.storage.local.get("pending");
  if (!pending.length) return;
  const keep = [];
  for (const ev of pending) {
    if (Date.now() - ev.t > 24 * 60 * 60 * 1000) continue;
    try {
      const r = await sendEvent(cfg, { category: ev.category, severity: ev.severity, simulation: !!ev.simulation });
      if (r === "revoked") return;
    } catch (e) {
      keep.push(ev);
    }
  }
  await chrome.storage.local.set({ pending: keep });
}

async function handleConcern(msg, isTest) {
  const cfg = await getConfig();
  if (!cfg.token || !cfg.site) return { ok: false, reason: "not_connected" };

  const { last = {} } = await chrome.storage.local.get("last");
  const now = Date.now();
  if (!isTest && now - (last[msg.severity] || 0) < COOLDOWN_MS) return { ok: true, skipped: true };
  last[msg.severity] = now;
  await chrome.storage.local.set({ last });

  const ev = { category: msg.category, severity: msg.severity, simulation: !!isTest };
  try {
    const r = await sendEvent(cfg, ev);
    if (r === "revoked") return { ok: false, reason: "revoked" };
  } catch (e) {
    await queueEvent(ev);
  }

  if (msg.severity === "urgent") {
    // Open SAFEGUARD right away. It will ask for Face Lock.
    await chrome.tabs.create({ url: checkinUrl(cfg, "urgent"), active: true });
  } else {
    // Gentler: a notification the child can choose to open
    chrome.notifications.create("sg-attention-" + now, {
      type: "basic",
      iconUrl: NOTIF_ICON,
      title: "SAFEGUARD is here for you",
      message: "If something is on your mind, tap here to check in. You are not in trouble.",
      priority: 2
    });
  }
  return { ok: true };
}

chrome.notifications.onClicked.addListener(async (id) => {
  if (!id.startsWith("sg-attention-")) return;
  const cfg = await getConfig();
  if (cfg.token) chrome.tabs.create({ url: checkinUrl(cfg, "attention"), active: true });
  chrome.notifications.clear(id);
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !msg) return;
  if (msg.type === "concern") {
    handleConcern(msg, false).then(sendResponse).catch(() => sendResponse({ ok: false }));
    return true;
  }
  if (msg.type === "test") {
    const severity = msg.severity === "attention" ? "attention" : "urgent";
    handleConcern({ category: "emotional", severity }, true).then(sendResponse).catch(() => sendResponse({ ok: false }));
    return true;
  }
});

chrome.alarms.create("flush", { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === "flush") flushPending(); });