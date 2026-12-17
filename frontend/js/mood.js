if (!Auth.token()) window.location.href = "student-login.html";

const MOODS = [
  { key: "happy",    emoji: "😊", label: "Happy",    msg: "That is wonderful! Hold on to this good feeling." },
  { key: "sad",      emoji: "😢", label: "Sad",      msg: "It is okay to feel sad. Your feelings matter, and this feeling will not last forever." },
  { key: "angry",    emoji: "😠", label: "Angry",    msg: "Feeling angry is normal. Try a few slow breaths. Talking to someone you trust can help." },
  { key: "worried",  emoji: "😟", label: "Worried",  msg: "Worries can feel very big. You do not have to carry them alone. Try telling someone you trust." },
  { key: "confused", emoji: "😕", label: "Confused", msg: "It is okay not to have all the answers. Asking questions is a smart way to understand." },
  { key: "lonely",   emoji: "🥺", label: "Lonely",   msg: "You are not alone, even when it feels that way. Reaching out to someone can help. We are glad you are here." },
  { key: "excited",  emoji: "🤩", label: "Excited",  msg: "How exciting! Enjoy it, and share it with someone you care about." }
];
const HEAVY = ["sad", "worried", "lonely", "angry"];

const grid = document.getElementById("moodGrid");
const note = document.getElementById("note");
const msg = document.getElementById("message");
const saveBtn = document.getElementById("saveBtn");
const kindBox = document.getElementById("kindBox");
const helpBox = document.getElementById("helpBox");
let selected = null;

function showMsg(text) { msg.textContent = text; msg.className = "alert show alert-error"; }

// Build the mood buttons
MOODS.forEach(m => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "mood-btn";
  const e = document.createElement("span"); e.className = "emoji"; e.textContent = m.emoji;
  const l = document.createElement("span"); l.className = "label"; l.textContent = m.label;
  b.append(e, l);
  b.addEventListener("click", () => {
    selected = m.key;
    grid.querySelectorAll(".mood-btn").forEach(x => x.classList.remove("selected"));
    b.classList.add("selected");
    msg.className = "alert";
  });
  grid.appendChild(b);
});

note.addEventListener("input", () => {
  document.getElementById("count").textContent = note.value.length;
});

// ---------- Save ----------
saveBtn.addEventListener("click", async () => {
  if (!selected) return showMsg("Please pick how you are feeling first.");
  const needs_help = document.getElementById("needsHelp").checked;

  saveBtn.disabled = true;
  saveBtn.innerHTML = '<span class="spinner"></span>Saving...';
  try {
    await api("/api/mood", "POST", { mood: selected, note: note.value, needs_help });
    const m = MOODS.find(x => x.key === selected);

    kindBox.textContent = m.msg;
    kindBox.classList.add("show");
    helpBox.classList.toggle("show", needs_help);

    if (!needs_help && HEAVY.includes(selected)) {
      kindBox.textContent += " If it feels too heavy, you can tick \"I need help right now\" and save again.";
    }

    note.value = "";
    document.getElementById("count").textContent = "0";
    document.getElementById("needsHelp").checked = false;
    msg.className = "alert";
    loadHistory();
  } catch (err) {
    if (err.status === 401) { Auth.clear(); window.location.href = "student-login.html"; return; }
    showMsg(err.message);
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = "Save my feeling";
  }
});

// ---------- History ----------
async function loadHistory() {
  const box = document.getElementById("history");
  try {
    const res = await api("/api/mood/history");
    box.innerHTML = "";
    if (res.data.length === 0) {
      box.innerHTML = '<div class="empty"><p>Nothing here yet. Your saved feelings will show up here.</p></div>';
      return;
    }
    res.data.forEach(r => {
      const m = MOODS.find(x => x.key === r.mood) || { emoji: "🙂", label: r.mood };
      const row = document.createElement("div");
      row.className = "history-item";
      const e = document.createElement("span"); e.className = "emoji"; e.textContent = m.emoji;
      const body = document.createElement("div");
      const title = document.createElement("b"); title.textContent = m.label;
      const when = document.createElement("div"); when.className = "when";
      when.textContent = new Date(r.created_at).toLocaleString();
      body.append(title, when);
      if (r.note) {
        const n = document.createElement("div"); n.className = "note"; n.textContent = r.note;
        body.appendChild(n);
      }
      row.append(e, body);
      box.appendChild(row);
    });
  } catch (err) {
    if (err.status === 401) { Auth.clear(); window.location.href = "student-login.html"; return; }
    box.innerHTML = '<div class="empty"><p>Could not load your history.</p></div>';
  }
}
loadHistory();