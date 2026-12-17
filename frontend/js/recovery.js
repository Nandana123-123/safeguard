(function () {
  const params = new URLSearchParams(window.location.search);
  const msg = document.getElementById("message");

  function show(text, type) {
    msg.textContent = text;
    msg.className = "alert show alert-" + (type || "error");
  }
  function loading(btn, on, label) {
    btn.disabled = on;
    btn.innerHTML = on ? '<span class="spinner"></span>Please wait...' : label;
  }
  function startTimer(link, timer, seconds) {
    let left = seconds;
    link.style.pointerEvents = "none";
    link.style.opacity = ".5";
    timer.textContent = "(wait " + left + "s)";
    const t = setInterval(() => {
      left--;
      if (left <= 0) {
        clearInterval(t);
        link.style.pointerEvents = "";
        link.style.opacity = "";
        timer.textContent = "";
      } else {
        timer.textContent = "(wait " + left + "s)";
      }
    }, 1000);
  }

  const TYPOS = {
    "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gamil.com": "gmail.com", "gnail.com": "gmail.com",
    "gmail.co": "gmail.com", "gmail.con": "gmail.com", "gmail.cm": "gmail.com", "gmail.om": "gmail.com",
    "yahooo.com": "yahoo.com", "yaho.com": "yahoo.com", "yahoo.con": "yahoo.com",
    "hotnail.com": "hotmail.com", "hotmial.com": "hotmail.com", "hotmail.con": "hotmail.com",
    "outlok.com": "outlook.com", "outloook.com": "outlook.com", "outlook.con": "outlook.com"
  };
  function emailProblem(email) {
    const ok = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(email) && !email.includes("..");
    if (!ok) return "Please enter a valid email address, like name@gmail.com.";
    const parts = email.split("@");
    const fix = TYPOS[parts[1].toLowerCase()];
    return fix ? "Did you mean " + parts[0] + "@" + fix + "? Please check your email address." : "";
  }

  // ================= VERIFY EMAIL PAGE =================
  const verifyForm = document.getElementById("verifyForm");
  if (verifyForm) {
    const email = (params.get("email") || "").trim().toLowerCase();
    if (!email) { window.location.href = "parent-register.html"; return; }

    document.getElementById("sentTo").textContent =
      "We sent a 6-digit code to " + email + ". It works for 10 minutes. Please check your spam folder too.";
    const btn = document.getElementById("submitBtn");
    const resend = document.getElementById("resend");
    const timer = document.getElementById("timer");
    startTimer(resend, timer, 60);

    verifyForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const code = document.getElementById("code").value.trim();
      if (!/^\d{6}$/.test(code)) return show("Please type the 6 numbers from your email.");
      loading(btn, true);
      try {
        const res = await api("/api/auth/parent/verify-email", "POST", { email, code });
        Auth.save(res.data.access_token, res.data.user);
        show("Email verified! Taking you to your dashboard...", "success");
        setTimeout(() => (window.location.href = "parent-dashboard.html"), 900);
      } catch (err) {
        show(err.message);
        loading(btn, false, "Verify and continue");
      }
    });

    resend.addEventListener("click", async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/auth/parent/resend-code", "POST", { email });
        show(res.message, "info");
        startTimer(resend, timer, 60);
      } catch (err) { show(err.message); }
    });
  }

  // ================= FORGOT PASSWORD PAGE =================
  const emailForm = document.getElementById("emailForm");
  if (emailForm) {
    const resetForm = document.getElementById("resetForm");
    const emailInput = document.getElementById("email");
    const sendBtn = document.getElementById("sendBtn");
    const resetBtn = document.getElementById("resetBtn");
    const resend = document.getElementById("resend");
    const timer = document.getElementById("timer");
    emailInput.value = params.get("email") || "";
    let currentEmail = "";

    async function sendCode() {
      return api("/api/auth/parent/forgot-password", "POST", { email: currentEmail });
    }

    emailForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = emailInput.value.trim().toLowerCase();
      const problem = emailProblem(email);
      if (problem) return show(problem);
      currentEmail = email;
      loading(sendBtn, true);
      try {
        const res = await sendCode();
        emailForm.style.display = "none";
        resetForm.style.display = "block";
        document.getElementById("subText").textContent = "Enter the code we sent to " + email + " and choose a new password.";
        show(res.message + " Please check your spam folder too.", "info");
        startTimer(resend, timer, 60);
      } catch (err) {
        show(err.message);
        loading(sendBtn, false, "Send code");
      }
    });

    resend.addEventListener("click", async (e) => {
      e.preventDefault();
      try {
        const res = await sendCode();
        show(res.message, "info");
        startTimer(resend, timer, 60);
      } catch (err) { show(err.message); }
    });

    resetForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const code = document.getElementById("code").value.trim();
      const pw = document.getElementById("newPassword").value;
      const pw2 = document.getElementById("confirmPassword").value;

      if (!/^\d{6}$/.test(code)) return show("Please type the 6 numbers from your email.");
      if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw))
        return show("Password must be at least 8 characters and include letters and numbers.");
      if (pw !== pw2) return show("The two passwords do not match.");

      loading(resetBtn, true);
      try {
        const res = await api("/api/auth/parent/reset-password", "POST", {
          email: currentEmail, code, new_password: pw, confirm_password: pw2
        });
        show(res.message, "success");
        setTimeout(() => (window.location.href = "parent-login.html"), 1800);
      } catch (err) {
        show(err.message);
        loading(resetBtn, false, "Change password");
      }
    });
  }
})();