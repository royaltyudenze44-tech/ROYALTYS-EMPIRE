import bcrypt from "bcryptjs";

const SESSION_COOKIE = "ren_empire_session";
const SESSION_DURATION = 7 * 24 * 60 * 60;

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers });
}

function normalizePhone(value) {
  return String(value || "").replace(/[\s()-]/g, "");
}

function validPhone(phone) {
  return /^\+?[0-9]{7,15}$/.test(phone);
}

function getCookie(request, name) {
  const cookies = request.headers.get("Cookie") || "";
  const entry = cookies.split(";").map(v => v.trim())
    .find(v => v.startsWith(name + "="));
  return entry ? entry.slice(name.length + 1) : null;
}

async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function createToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes)
    .map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function cookie(token, request, maxAge = SESSION_DURATION) {
  const secure = new URL(request.url).protocol === "https:";
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

function clearCookie(request) {
  return cookie("", request, 0);
}

function publicMember(member) {
  return {
    id: member.id,
    phone: member.phone,
    nickname: member.nickname,
    profile_picture: member.profile_picture || null,
    profile_cover: member.profile_cover || null,
    created_at: member.created_at
  };
}

function checkOrigin(request) {
  const origin = request.headers.get("Origin");
  return !origin || origin === new URL(request.url).origin;
}

async function readJson(request) {
  const length = Number(request.headers.get("Content-Length") || 0);
  if (length > 12000) throw new Error("Request is too large.");

  return await request.json();
}

async function findMember(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;

  const tokenHash = await sha256(token);

  return await env.royaltys_empire_db.prepare(`
    SELECT m.id, m.phone, m.nickname, m.profile_picture,
           m.profile_cover, m.created_at
    FROM sessions s
    JOIN members m ON m.id = s.member_id
    WHERE s.token_hash = ? AND s.expires_at > ?
    LIMIT 1
  `).bind(tokenHash, Math.floor(Date.now() / 1000)).first();
}

async function startSession(memberId, request, env) {
  const token = createToken();
  const tokenHash = await sha256(token);
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_DURATION;

  await env.royaltys_empire_db.prepare(`
    INSERT INTO sessions (token_hash, member_id, expires_at)
    VALUES (?, ?, ?)
  `).bind(tokenHash, memberId, expiresAt).run();

  return cookie(token, request);
}

async function register(request, env) {
  if (!checkOrigin(request)) {
    return json({ success: false, message: "Invalid request origin." }, 403);
  }

  let body;
  try {
    body = await readJson(request);
  } catch {
    return json({ success: false, message: "Invalid registration details." }, 400);
  }

  const phone = normalizePhone(body.phone);
  const password = String(body.password || "");
  const confirmPassword = String(body.confirmPassword || "");
  const nickname = String(body.nickname || "").trim();

  if (!validPhone(phone)) {
    return json({ success: false, message: "Enter a valid phone number." }, 400);
  }

  if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
    return json({ success: false, message: "Your password must contain 8–72 characters." }, 400);
  }

  if (password !== confirmPassword) {
    return json({ success: false, message: "Your passwords do not match." }, 400);
  }

  if (nickname.length < 2 || nickname.length > 24) {
    return json({ success: false, message: "Your nickname must be between 2 and 24 characters." }, 400);
  }

  try {
    const passwordHash = await bcrypt.hash(password, 12);

    const result = await env.royaltys_empire_db.prepare(`
      INSERT INTO members (phone, password_hash, nickname)
      VALUES (?, ?, ?)
    `).bind(phone, passwordHash, nickname).run();

    const memberId = result.meta.last_row_id;
    const sessionCookie = await startSession(memberId, request, env);

    return json({
      success: true,
      message: "Your account has been created."
    }, 201, { "Set-Cookie": sessionCookie });

  } catch (error) {
    if (String(error.message).toLowerCase().includes("unique")) {
      return json({
        success: false,
        message: "An account with that phone number already exists."
      }, 409);
    }

    console.error("Registration error:", error);
    return json({ success: false, message: "Registration could not be completed. Please try again." }, 500);
  }
}

async function login(request, env) {
  if (!checkOrigin(request)) {
    return json({ success: false, message: "Invalid request origin." }, 403);
  }

  let body;
  try {
    body = await readJson(request);
  } catch {
    return json({ success: false, message: "Invalid login details." }, 400);
  }

  const phone = normalizePhone(body.phone);
  const password = String(body.password || "");

  if (!validPhone(phone) || !password || password.length > 72) {
    return json({ success: false, message: "Incorrect phone number or password." }, 401);
  }

  try {
    const member = await env.royaltys_empire_db.prepare(`
      SELECT id, password_hash
      FROM members
      WHERE phone = ?
      LIMIT 1
    `).bind(phone).first();

    if (!member || !(await bcrypt.compare(password, member.password_hash))) {
      return json({ success: false, message: "Incorrect phone number or password." }, 401);
    }

    const sessionCookie = await startSession(member.id, request, env);

    return json({
      success: true,
      message: "Login successful."
    }, 200, { "Set-Cookie": sessionCookie });

  } catch (error) {
    console.error("Login error:", error);
    return json({ success: false, message: "Login could not be completed. Please try again." }, 500);
  }
}

async function logout(request, env) {
  if (!checkOrigin(request)) {
    return json({ success: false, message: "Invalid request origin." }, 403);
  }

  const token = getCookie(request, SESSION_COOKIE);

  if (token) {
    const tokenHash = await sha256(token);

    await env.royaltys_empire_db.prepare(`
      DELETE FROM sessions WHERE token_hash = ?
    `).bind(tokenHash).run();
  }

  return json(
    { success: true, message: "You have been logged out." },
    200,
    { "Set-Cookie": clearCookie(request) }
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (path.startsWith("/api/") && request.method === "OPTIONS") {
        return new Response(null, { status: 204 });
      }

      if (path === "/api/status" && request.method === "GET") {
        return json({
          success: true,
          message: "Royalty's Empire authentication server is running."
        });
      }

      if (path === "/api/register" && request.method === "POST") {
        return await register(request, env);
      }

      if (path === "/api/login" && request.method === "POST") {
        return await login(request, env);
      }

      if (path === "/api/logout" && request.method === "POST") {
        return await logout(request, env);
      }

      if (path === "/api/me" && request.method === "GET") {
        const member = await findMember(request, env);

        if (!member) {
          return json({ success: false, message: "Please log in." }, 401);
        }

        return json({ success: true, member: publicMember(member) });
      }

      if (path === "/api/profile-setup" && request.method === "POST") {
        const member = await findMember(request, env);

        if (!member) {
          return json({ success: false, message: "Please log in again." }, 401);
        }

        return json({
          success: false,
          message: "Cloud image storage is not configured yet. Your account is working, but image uploads will be available after storage is connected."
        }, 503);
      }

      if (
        (path === "/dashboard.html" || path === "/profile-setup.html") &&
        request.method === "GET"
      ) {
        const member = await findMember(request, env);

        if (!member) {
          return Response.redirect(new URL("/auth.html?mode=login", request.url), 302);
        }
      }

      return await env.ASSETS.fetch(request);

    } catch (error) {
      console.error("Worker error:", error);
      return json({ success: false, message: "A server error occurred. Please try again." }, 500);
    }
  }
};
