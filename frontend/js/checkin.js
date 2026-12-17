if (!Auth.token() || Auth.user().role !== "student") window.location.href = "student-login.html";

const level = new URLSearchParams(window.location.search).get("level") === "urgent" ? "urgent" : "attention";

const MOODS = [
  { key: "happy",    emoji: "😊", label: "Happy",    msg: "That is good to hear. Thank you for checking in." },
  { key: "sad",      emoji: "😢", label: "Sad",      msg: "It is okay to feel sad. Your feelings matter, and this feeling will not last forever." },
  { key: "angry",    emoji: "😠", label: "Angry",    msg: "Feeling angry is normal. Slow breaths can help, and so can talking to someone you trust." },
  { key: "worried",  emoji: "😟", label: "Worried",  msg: "Worries can feel very big. You do not have to carry them alone." },
  { key: "confused", emoji: "😕", label: "Confused", msg: "It is okay not to have all the answers. Talking it through can help." },
  { key: "lonely",   emoji: "🥺", label: "Lonely",   msg: "You are not alone, even when it feels that way. We are glad you are here." },
  { key: "excited",  emoji: "🤩", label: "Excited",  msg: "How exciting! Thank you for checking in." }
];

const gentle = document.getElementById("gentle");
gentle.textContent = level === "urgent"
  ? "You are not in trouble. Because this feels serious, we let a trusted adult know so they can support you."
  : "You are not in trouble. Nobody is angry with you.";
gentle.classList.add("show");

const msg = document.getElementById("message");
const step2 = document.getElementById("step2");
const result = document.getElementById("result");
const helpBox = document.getElementById("helpBox");
const circleList = document.getElementById("circleList");

function showMsg(text) { msg.textContent = text; msg.className = "alert show alert-error"; }
function handle401(err) {
  if (err.status === 401) { Auth.clear(); window.location.href = "student-login.html"; return true; }
  return false;
}
function say(text) { result.textContent = text; result.classList.add("show"); }

// ----- Step 1: how are you feeling? -----
const grid = document.getElementById("moodGrid");
MOODS.forEach(m => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "mood-btn";
  const e = document.createElement("span"); e.className = "emoji"; e.textContent = m.emoji;
  const l = document.createElement("span"); l.className = "label"; l.textContent = m.label;
  b.append(e, l);
  b.addEventListener("click", async () => {
    grid.querySelectorAll(".mood-btn").forEach(x => x.classList.remove("selected"));
    b.classList.add("selected");
    try {
      await api("/api/mood", "POST", { mood: m.key, needs_help: false });
    } catch (err) {
      if (handle401(err)) return;
      return showMsg(err.message);
    }
    // Let the parent know the child has checked in (only if there was a recent alert)
    api("/api/mood/checkin-complete", "POST").catch(() => {});
    document.getElementById("moodReply").textContent = m.msg;
    step2.style.display = "block";
    step2.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  grid.appendChild(b);
});

// For serious cases the helplines are shown straight away
if (level === "urgent") helpBox.classList.add("show");

// ----- Step 2: would you like some help? -----
document.getElementById("listenBtn").addEventListener("click", async () => {
  const btn = document.getElementById("listenBtn");
  btn.disabled = true;
  try {
    await api("/api/safety/events", "POST", { kind: "help_request" });
    say("Thank you for telling us. We let a trusted adult know that you would like someone to listen. While you wait, you can call 1098 (Child Helpline) any time. It is free.");
    helpBox.classList.add("show");
  } catch (err) {
    btn.disabled = false;
    if (handle401(err)) return;
    say("Something went wrong. Please call 1098 or tell an adult you trust.");
    helpBox.classList.add("show");
  }
});

document.getElementById("circleBtn").addEventListener("click", async () => {
  circleList.style.display = "block";
  circleList.innerHTML = '<div class="loading-box"><span class="spinner"></span></div>';
  try {
    const res = await api("/api/student/contacts");
    circleList.innerHTML = "";
    if (res.data.length === 0) {
      say("Your parent has not added anyone yet. You can call 1098, or tell an adult you trust.");
      helpBox.classList.add("show");
      return;
    }
    res.data.forEach(c => {
      const row = document.createElement("div");
      row.className = "circle-row";
      const info = document.createElement("div");
      const name = document.createElement("b"); name.textContent = c.name;
      const rel = document.createElement("small"); rel.textContent = " · " + c.relationship;
      info.append(name, rel);
      const call = document.createElement("a");
      call.className = "btn btn-primary btn-small";
      call.href = "tel:" + c.phone;
      call.textContent = "📞 Call";
      row.append(info, call);
      circleList.appendChild(row);
    });
  } catch (err) {
    if (handle401(err)) return;
    circleList.innerHTML = "";
    say("Could not load your circle. Please call 1098 or tell an adult you trust.");
    helpBox.classList.add("show");
  }
});

document.getElementById("helplineBtn").addEventListener("click", () => {
  helpBox.classList.add("show");
  helpBox.scrollIntoView({ behavior: "smooth", block: "center" });
});

document.getElementById("okBtn").addEventListener("click", () => {
  say("That is okay. We are glad you checked in. Asking for help is brave, and you can come back any time.");
});