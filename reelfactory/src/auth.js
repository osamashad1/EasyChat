// Accounts for the family/team: one owner, any number of members, each with a username and password.
// Sessions live in an HttpOnly cookie (works the same on phones and laptops). Passwords are stored as scrypt hashes.
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const DAY = 864e5, SESSION_DAYS = 30;
const hash = (password, salt) => crypto.scryptSync(String(password), salt, 64).toString("hex");
export const cleanUsername = (u) => String(u || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 32);

export function createAuth(dataDir, { ownerPassword = "" } = {}) {
  const usersFile = path.join(dataDir, "users.json"), sessionsFile = path.join(dataDir, "sessions.json");
  const load = async (f, d) => { try { return JSON.parse(await fs.readFile(f, "utf8")); } catch { return d; } };
  const save = async (f, v) => { await fs.mkdir(dataDir, { recursive: true }); await fs.writeFile(f + ".tmp", JSON.stringify(v, null, 1)); await fs.rename(f + ".tmp", f); };
  const attempts = new Map(); // ip -> [timestamps], login throttle

  const pub = (u) => u && { id: u.id, username: u.username, name: u.name, role: u.role, created: u.created };

  async function users() {
    let list = await load(usersFile, []);
    // First start: the owner account is created from ADMIN_TOKEN (username "owner").
    if (!list.length && ownerPassword) {
      const salt = crypto.randomBytes(16).toString("hex");
      list = [{ id: crypto.randomBytes(8).toString("hex"), username: "owner", name: "Owner", role: "owner", salt, hash: hash(ownerPassword, salt), created: new Date().toISOString() }];
      await save(usersFile, list);
    }
    return list;
  }

  async function addUser({ username, name, password, role = "member" }) {
    const u = cleanUsername(username);
    if (u.length < 3) throw Object.assign(new Error("Username needs at least 3 letters or digits"), { status: 400 });
    if (String(password || "").length < 8) throw Object.assign(new Error("Password needs at least 8 characters"), { status: 400 });
    const list = await users();
    if (list.some((x) => x.username === u)) throw Object.assign(new Error("That username is taken"), { status: 409 });
    const salt = crypto.randomBytes(16).toString("hex");
    const user = { id: crypto.randomBytes(8).toString("hex"), username: u, name: String(name || u).slice(0, 40), role: role === "owner" ? "owner" : "member", salt, hash: hash(password, salt), created: new Date().toISOString() };
    list.push(user); await save(usersFile, list);
    return pub(user);
  }

  async function removeUser(id) {
    const list = await users(), u = list.find((x) => x.id === id);
    if (!u) return false;
    if (u.role === "owner" && list.filter((x) => x.role === "owner").length === 1) throw Object.assign(new Error("Can't remove the only owner"), { status: 400 });
    await save(usersFile, list.filter((x) => x.id !== id));
    const s = await load(sessionsFile, {});
    for (const [k, v] of Object.entries(s)) if (v.userId === id) delete s[k];
    await save(sessionsFile, s);
    return true;
  }

  async function setPassword(id, password) {
    if (String(password || "").length < 8) throw Object.assign(new Error("Password needs at least 8 characters"), { status: 400 });
    const list = await users(), u = list.find((x) => x.id === id);
    if (!u) return false;
    u.salt = crypto.randomBytes(16).toString("hex"); u.hash = hash(password, u.salt);
    await save(usersFile, list);
    return true;
  }

  function throttled(ip) {
    const now = Date.now(), recent = (attempts.get(ip) || []).filter((t) => now - t < 15 * 60e3);
    attempts.set(ip, recent);
    return recent.length >= 10;
  }

  async function login(username, password, ip) {
    if (throttled(ip)) throw Object.assign(new Error("Too many attempts. Wait 15 minutes."), { status: 429 });
    const u = (await users()).find((x) => x.username === cleanUsername(username));
    const ok = u && crypto.timingSafeEqual(Buffer.from(hash(password, u.salt), "hex"), Buffer.from(u.hash, "hex"));
    if (!ok) { attempts.get(ip).push(Date.now()); throw Object.assign(new Error("Wrong username or password"), { status: 401 }); }
    const token = crypto.randomBytes(32).toString("hex");
    const s = await load(sessionsFile, {});
    for (const [k, v] of Object.entries(s)) if (v.expires < Date.now()) delete s[k];
    s[token] = { userId: u.id, expires: Date.now() + SESSION_DAYS * DAY };
    await save(sessionsFile, s);
    return { token, user: pub(u) };
  }

  async function logout(token) {
    const s = await load(sessionsFile, {});
    if (s[token]) { delete s[token]; await save(sessionsFile, s); }
  }

  async function userForToken(token) {
    if (!/^[a-f0-9]{64}$/.test(String(token || ""))) return null;
    const s = (await load(sessionsFile, {}))[token];
    if (!s || s.expires < Date.now()) return null;
    return pub((await users()).find((x) => x.id === s.userId));
  }

  return { users: async () => (await users()).map(pub), addUser, removeUser, setPassword, login, logout, userForToken };
}

export const readCookie = (req, name) => {
  for (const part of String(req.headers.cookie || "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return "";
};
