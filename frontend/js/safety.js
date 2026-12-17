if (!Auth.token()) window.location.href = "student-login.html";

const params = new URLSearchParams(window.location.search);
const topTitle = document.getElementById("topTitle");
const topText = document.getElementById("topText");
const gentle = document.getElementById("gentle");
const listenMsg = document.getElementById("listenMsg");
const circleList = document.getElementById("circleList");
const listenBtn = document.getElementById("btnListen");

function handle401(err) {
  if (err.status === 401) { Auth.clear(); window.location.href = "student-login.html"; return true; }
  return false;
}

// The supportive message from the project spec
function showIntervention(severity) {
  topTitle.textContent = "Hey, we're here for you 💜";
  topText.textContent = "Sometimes life can feel overwhelming. You don't have to face everything alone. Your feelings matter. Would you like to talk to someone?";
  gentle.textContent = severity === "urgent"
    ? "You are not in trouble. Because this feels serious, we may let a trusted adult know so they can support you."
    : "You are not in trouble. Nobody is angry with you.";
  gentle.classList.add("show");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ---------- Trusted circle ----------
async function loadCircle() {
  try {
    const res = await api("/api/student/contacts");
    circleList.innerHTML = "";
    if (res.data.length === 0) {
      circleList.innerHTML = '<div class="empty"><p>Your parent has not added anyone yet. You can still call 1098 (Child Helpline) or tell an adult you trust.</p></div>';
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
    circleList.innerHTML = '<div class="empty"><p>Could not load your circle.</p></div>';
  }
}

document.getElementById("btnTrusted").addEventListener("click", () => {
  const box = document.getElementById("circle");
  box.scrollIntoView({ behavior: "smooth", block: "center" });
  box.classList.remove("highlight");
  void box.offsetWidth;
  box.classList.add("highlight");
});

// ---------- "I need someone to listen" ----------
listenBtn.addEventListener("click", async () => {
  listenBtn.disabled = true;
  try {
    await api("/api/safety/events", "POST", { kind: "help_request" });
    listenMsg.textContent = "Thank you for telling us. We let a trusted adult know that you would like someone to listen. While you wait, you can call 1098 (Child Helpline) any time. It is free.";
    listenMsg.classList.add("show");
  } catch (err) {
    listenBtn.disabled = false;
    if (handle401(err)) return;
    listenMsg.textContent = "Something went wrong. Please call 1098 or tell an adult you trust.";
    listenMsg.classList.add("show");
  }
});

// ---------- Simulation demo (only with ?demo=1) ----------
if (params.get("demo") === "1") {
  document.getElementById("demo").style.display = "block";
  const SAMPLES = [
    "what is cyberbullying essay for school",
    "suicide prevention awareness essay",
    "they are bullying me in the group chat",
    "blackout challenge",
    "someone online asked me to send private photos",
    "i feel like i cant go on"
  ];
  const text = document.getElementById("demoText");
  const chips = document.getElementById("chips");
  const result = document.getElementById("demoResult");
  const run = document.getElementById("runDemo");

  SAMPLES.forEach(s => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip"; b.textContent = s;
    b.addEventListener("click", () => { text.value = s; });
    chips.appendChild(b);
  });

  run.addEventListener("click", async () => {
    const value = text.value.trim();
    if (!value) return;
    run.disabled = true;
    result.style.display = "block";
    result.textContent = "Checking...";
    try {
      const res = await api("/api/safety/check", "POST", { text: value, source: "simulation" });
      if (!res.data.show_intervention) {
        result.textContent = "✅ No concern found. This looks like a normal or educational search, so no alert was created.";
      } else {
        const level = res.data.severity === "urgent" ? "Urgent" : "Needs attention";
        result.textContent = "⚠️ Level: " + level + ". A [Simulation] notification was created for the parent. The text you typed was not saved.";
        showIntervention(res.data.severity);
      }
    } catch (err) {
      if (handle401(err)) return;
      result.textContent = err.message;
    } finally {
      run.disabled = false;
    }
  });
}

// An extension can send the child here: safety-support.html?level=urgent
const level = params.get("level");
if (level === "attention" || level === "urgent") showIntervention(level);

loadCircle();