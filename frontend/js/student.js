const sMsg = document.getElementById("message");
function showMsg(text, type = "error") {
  sMsg.textContent = text;
  sMsg.className = "alert show alert-" + type;
}
function toast(text) {
  const t = document.getElementById("toast");
  t.textContent = text;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 3200);
}

// ================= LOGIN PAGE =================
const studentForm = document.getElementById("studentForm");
if (studentForm) {
  let setup = false;
  const btn = document.getElementById("submitBtn");
  const idInput = document.getElementById("safetyId");
  const toggle = document.getElementById("toggleSetup");

  idInput.addEventListener("input", () => { idInput.value = idInput.value.toUpperCase(); });

  function updateMode() {
    document.getElementById("confirmGroup").style.display = setup ? "block" : "none";
    document.getElementById("formTitle").textContent = setup ? "Create Your PIN" : "Student Login";
    document.getElementById("formSub").textContent = setup
      ? "Choose 6 numbers you will remember. Keep them private."
      : "Enter the Safety ID your parent gave you and your PIN.";
    document.getElementById("pinLabel").textContent = setup ? "Choose a PIN" : "Your PIN";
    btn.textContent = setup ? "Create PIN" : "Log In";
    toggle.textContent = setup ? "Already have a PIN? Log in" : "First time here? Create your PIN";
    sMsg.className = "alert";
  }
  toggle.addEventListener("click", (e) => { e.preventDefault(); setup = !setup; updateMode(); });

  studentForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const safety_id = idInput.value.trim().toUpperCase();
    const pin = document.getElementById("pin").value;
    const confirm_pin = document.getElementById("confirmPin").value;

    if (!/^SG-[A-Z0-9]{6}$/.test(safety_id)) return showMsg("Please enter your Safety ID, like SG-K7M2QX.");
    if (!/^\d{6}$/.test(pin)) return showMsg("Your PIN must be exactly 6 numbers.");
    if (setup && pin !== confirm_pin) return showMsg("The two PINs do not match.");

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>Please wait...';
    try {
      const res = setup
        ? await api("/api/auth/student/activate", "POST", { safety_id, pin, confirm_pin })
        : await api("/api/auth/student/login", "POST", { safety_id, pin });
      Auth.save(res.data.access_token, res.data.user);
      window.location.href = "student-dashboard.html";
    } catch (err) {
      showMsg(err.message);
      btn.disabled = false;
      btn.textContent = setup ? "Create PIN" : "Log In";
    }
  });
}

// ================= DASHBOARD PAGE =================
const grid = document.getElementById("featureGrid");
if (grid) {
  if (!Auth.token()) window.location.href = "student-login.html";

  const thoughts = [
    "You are braver than you think and stronger than you feel.",
    "It is okay to have a hard day. Tomorrow is a new start.",
    "You matter, exactly as you are.",
    "Asking for help is a sign of strength.",
    "Small steps still move you forward.",
    "Someone out there is glad that you exist."
  ];

  const features = [
    { emoji: "🏠", name: "My Safety Space", desc: "Your calm corner", href: "safety-support.html" },
    { emoji: "💬", name: "Talk to Someone", desc: "We are here to listen", href: "safety-support.html" },
    { emoji: "🌈", name: "How Am I Feeling Today?", desc: "Check in with yourself", href: "mood-tracker.html" },
    { emoji: "✨", name: "Positive Thoughts", desc: "A kind message for you",
      action: () => toast(thoughts[Math.floor(Math.random() * thoughts.length)]) },
    { emoji: "🚨", name: "Emergency Help", desc: "Get help right now", href: "emergency-help.html", urgent: true },
    { emoji: "🤝", name: "My Trusted Circle", desc: "People who care", href: "safety-support.html#circle" },
    { emoji: "📚", name: "Digital Safety Guide", desc: "Stay safe online", href: "digital-safety-guide.html" },
        { emoji: "🔐", name: "Face Lock", desc: "Log in faster and safer", href: "face-lock.html" },
    { emoji: "📝", name: "Report Something", desc: "Tell us what is wrong",
      action: async () => {
        if (!confirm("Do you want us to let a trusted adult know that something is wrong?")) return;
        try {
          await api("/api/safety/events", "POST", { kind: "report" });
          toast("Thank you for telling us. A trusted adult will be told.");
        } catch (err) { toast(err.message); }
      } }
  ];

  features.forEach(f => {
    const el = document.createElement(f.href ? "a" : "button");
    el.className = "feature" + (f.urgent ? " urgent" : "");
    if (f.href) el.href = f.href;
    const emoji = document.createElement("span"); emoji.className = "emoji"; emoji.textContent = f.emoji;
    const name = document.createElement("span"); name.className = "name"; name.textContent = f.name;
    const desc = document.createElement("span"); desc.className = "desc"; desc.textContent = f.desc;
    el.append(emoji, name, desc);
    if (f.action) el.addEventListener("click", f.action);
    grid.appendChild(el);
  });

  (async () => {
    try {
      const res = await api("/api/student/me");
      document.getElementById("studentName").textContent = "Welcome, " + res.data.full_name + "!";
    } catch (err) {
      if (err.status === 401) { Auth.clear(); window.location.href = "student-login.html"; }
    }
  })();

  document.getElementById("logoutBtn").addEventListener("click", () => {
    Auth.clear();
    window.location.href = "student-login.html";
  });
}