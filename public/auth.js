
const loginTab = document.getElementById("loginTab");
const registerTab = document.getElementById("registerTab");

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");

const authMessage = document.getElementById("authMessage");

// Safe storage helpers
function savePreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    console.warn("Could not save preference.");
  }
}

function getPreference(key) {
  try {
    return localStorage.getItem(key) || "";
  } catch (error) {
    return "";
  }
}

// Display messages
function showMessage(message, type = "error") {
  authMessage.textContent = message;
  authMessage.className = `auth-message show ${type}`;
}

// Clear messages
function clearMessage() {
  authMessage.textContent = "";
  authMessage.className = "auth-message";
}

// Remember phone numbers separately
const loginPhoneInput = loginForm.querySelector('[name="phone"]');
const registerPhoneInput = registerForm.querySelector('[name="phone"]');

loginPhoneInput.value = getPreference("royalty_login_phone");
registerPhoneInput.value = getPreference("royalty_register_phone");

loginPhoneInput.addEventListener("input", () => {
  savePreference("royalty_login_phone", loginPhoneInput.value);
});

registerPhoneInput.addEventListener("input", () => {
  savePreference("royalty_register_phone", registerPhoneInput.value);
});

// Switch between Login and Register
function switchTab(tab) {
  const isLogin = tab === "login";

  loginTab.classList.toggle("active", isLogin);
  registerTab.classList.toggle("active", !isLogin);

  loginForm.classList.toggle("active", isLogin);
  registerForm.classList.toggle("active", !isLogin);

  savePreference("royalty_auth_tab", tab);

  clearMessage();
}

loginTab.addEventListener("click", () => switchTab("login"));
registerTab.addEventListener("click", () => switchTab("register"));

// Restore the previously selected tab
const requestedMode = new URLSearchParams(window.location.search).get("mode");
const savedTab = getPreference("royalty_auth_tab");

const initialTab =
  requestedMode === "register" || requestedMode === "login"
    ? requestedMode
    : savedTab === "register"
      ? "register"
      : "login";

switchTab(initialTab);

// Disable a form while submitting
function setFormLoading(form, loading) {
  const submitButton = form.querySelector('button[type="submit"]');

  if (submitButton) {
    submitButton.disabled = loading;
    submitButton.textContent = loading
      ? "PLEASE WAIT..."
      : submitButton.dataset.originalText || "SUBMIT";
  }
}

// Save original button labels
document.querySelectorAll('button[type="submit"]').forEach(button => {
  button.dataset.originalText = button.textContent.trim();
});

// LOGIN
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage();

  const phone = loginPhoneInput.value.trim();
  const password = loginForm.querySelector('[name="password"]').value;

  if (!phone || !password) {
    showMessage("Please enter your phone number and password.");
    return;
  }

  setFormLoading(loginForm, true);

  try {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      credentials: "same-origin",
      body: JSON.stringify({ phone, password })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      showMessage(data.message || "Login failed. Check your details and try again.");
      return;
    }

    showMessage("Login successful. Welcome to Royalty's Empire!", "success");

    window.location.href = "/dashboard.html";

  } catch (error) {
    console.error("Login error:", error);
    showMessage("Unable to connect to the server. Please try again.");
  } finally {
    setFormLoading(loginForm, false);
  }
});

// REGISTRATION
registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage();

  const phone = registerPhoneInput.value.trim();
  const password = registerForm.querySelector('[name="password"]').value;
  const confirmPassword = registerForm.querySelector('[name="confirmPassword"]').value;
  const nickname = registerForm.querySelector('[name="nickname"]').value.trim();

  if (!phone || !password || !confirmPassword || !nickname) {
    showMessage("Please complete all required fields.");
    return;
  }

  if (password.length < 8) {
    showMessage("Your password must contain at least 8 characters.");
    return;
  }

  if (password.length > 72) {
    showMessage("Your password must not exceed 72 characters.");
    return;
  }

  if (password !== confirmPassword) {
    showMessage("Your passwords do not match.");
    return;
  }

  if (nickname.length < 2 || nickname.length > 24) {
    showMessage("Your nickname must be between 2 and 24 characters.");
    return;
  }

  const registrationData = {
    phone,
    password,
    confirmPassword,
    nickname
  };

  setFormLoading(registerForm, true);

  try {
    const response = await fetch("/api/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      credentials: "same-origin",
      body: JSON.stringify(registrationData)
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      showMessage(data.message || "Registration failed. Please try again.");
      return;
    }

    showMessage("Your account has been created!", "success");

    window.location.href = "/dashboard.html";

  } catch (error) {
    console.error("Registration error:", error);
    showMessage("Unable to connect to the server. Please try again.");
  } finally {
    setFormLoading(registerForm, false);
  }
});

console.log("Royalty's Empire authentication system loaded.");

