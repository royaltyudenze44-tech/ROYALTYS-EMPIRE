
const authPage = "/auth.html";

function openAuth(mode) {
  window.location.href = `${authPage}?mode=${mode}`;
}

// Homepage authentication buttons
const loginButton = document.getElementById("loginButton");
const joinButton = document.getElementById("joinButton");
const heroJoinButton = document.getElementById("heroJoinButton");
const aboutJoinButton = document.getElementById("aboutJoinButton");

loginButton?.addEventListener("click", () => openAuth("login"));
joinButton?.addEventListener("click", () => openAuth("register"));
heroJoinButton?.addEventListener("click", () => openAuth("register"));
aboutJoinButton?.addEventListener("click", () => openAuth("register"));

console.log("REN EMPIRE homepage connected to authentication.");
