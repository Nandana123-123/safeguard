const messageBox = document.getElementById("message");
const submitBtn = document.getElementById("submitBtn");

function showMessage(text, type = "error") {
  messageBox.textContent = text;
  messageBox.className = "alert show alert-" + type;
}

function setLoading(isLoading, label) {
  submitBtn.disabled = isLoading;
  submitBtn.innerHTML = isLoading ? '<span class="spinner"></span>Please wait...' : label;
}

// ---------- Email check (format + common typos) ----------
const EMAIL_TYPOS = {
  "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gamil.com": "gmail.com", "gnail.com": "gmail.com",
  "gmail.co": "gmail.com", "gmail.con": "gmail.com", "gmail.cm": "gmail.com", "gmail.om": "gmail.com",
  "yahooo.com": "yahoo.com", "yaho.com": "yahoo.com", "yahoo.con": "yahoo.com",
  "hotnail.com": "hotmail.com", "hotmial.com": "hotmail.com", "hotmail.con": "hotmail.com",
  "outlok.com": "outlook.com", "outloook.com": "outlook.com", "outlook.con": "outlook.com"
};
function emailProblem(email) {
  const ok = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(email) && !email.includes("..");
  if (!ok) return "Please enter a valid email address, like name@gmail.com.";
  const [name, domain] = email.split("@");
  const fix = EMAIL_TYPOS[domain.toLowerCase()];
  if (fix) return "Did you mean " + name + "@" + fix + "? Please check your email address.";
  return "";
}

// ---------- REGISTER ----------
const registerForm = document.getElementById("registerForm");
if (registerForm) {
  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fullName = document.getElementById("fullName").value.trim();
    const email = document.getElementById("email").value.trim();
    const mobile = document.getElementById("mobile").value.trim();
    const password = document.getElementById("password").value;
    const confirmPassword = document.getElementById("confirmPassword").value;
    const consent = document.getElementById("consent").checked;

    if (fullName.length < 2) return showMessage("Please enter your full name.");
    const emailError = emailProblem(email);
    if (emailError) return showMessage(emailError);
    if (!/^(\+91)?[6-9]\d{9}$/.test(mobile.replace(/\s/g, ""))) return showMessage("Please enter a valid 10-digit Indian mobile number.");
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))
      return showMessage("Password must be at least 8 characters and include letters and numbers.");
    if (password !== confirmPassword) return showMessage("The two passwords do not match.");
    if (!consent) return showMessage("Please tick the consent box to continue.");

    setLoading(true);
    try {
      await api("/api/auth/parent/register", "POST", {
        full_name: fullName,
        email,
        mobile: mobile.replace(/\s/g, ""),
        password,
        confirm_password: confirmPassword,
        consent
      });
      showMessage("We sent a 6-digit code to your email. Taking you to the next step...", "success");
      setTimeout(() => (window.location.href = "verify-email.html?email=" + encodeURIComponent(email)), 1000);
    } catch (err) {
      showMessage(err.message);
      setLoading(false, "Create Account");
    }
  });
}

// ---------- LOGIN ----------
const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    const emailError = emailProblem(email);
    if (emailError) return showMessage(emailError);
    if (!password) return showMessage("Please enter your password.");

    setLoading(true);
    try {
      const res = await api("/api/auth/parent/login", "POST", { email, password });
      Auth.save(res.data.access_token, res.data.user);
      window.location.href = "parent-dashboard.html";
    } catch (err) {
      showMessage(err.message);
      setLoading(false, "Log In");
      // Account exists but the email was never verified: go to the code page
      if (err.status === 403 && /verify your email/i.test(err.message)) {
        setTimeout(() => (window.location.href = "verify-email.html?email=" + encodeURIComponent(email)), 1500);
      }
    }
  });

  document.getElementById("forgotLink").addEventListener("click", (e) => {
    e.preventDefault();
    const email = document.getElementById("email").value.trim();
    window.location.href = "forgot-password.html" + (email ? "?email=" + encodeURIComponent(email) : "");
  });
}