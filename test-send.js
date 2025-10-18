// ========================
// 1️⃣ Imports
// ========================
const express = require("express");
const fs = require("fs");
const path = require("path");
const sgMail = require("@sendgrid/mail");
require("dotenv").config();

// ========================
// 2️⃣ Configurations
// ========================
const app = express();
const PORT = process.env.PORT || 5000;
const publicPath = path.join(__dirname, "public");
const USERS_FILE = path.join(publicPath, "users.json");
const LOG_FILE = path.join(publicPath, "questions.log");

sgMail.setApiKey(process.env.SENDGRID_API_KEY || "");

// ========================
// 3️⃣ Middleware
// ========================
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(publicPath));

// ========================
// 4️⃣ Helper functions
// ========================
function readUsers() {
  if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, "[]");
  return JSON.parse(fs.readFileSync(USERS_FILE, "utf8"));
}

function writeUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

async function sendEmail(to, subject, text) {
  if (!process.env.SENDGRID_API_KEY) return console.log("SendGrid key missing, email not sent");
  try {
    await sgMail.send({ to, from: process.env.FROM_EMAIL, subject, text });
    console.log("✅ Email sent to", to);
  } catch (err) {
    console.error("❌ Error sending email:", err);
  }
}

// ========================
// 5️⃣ Routes
// ========================

// Home page
app.get("/", (req, res) => {
  res.sendFile(path.join(publicPath, "home.html"));
});

// Main chat page
app.get("/index.html", (req, res) => {
  res.sendFile(path.join(publicPath, "index.html"));
});

// Registration
app.post("/register", async (req, res) => {
  const { email, nickname } = req.body;
  if (!email || !nickname) return res.status(400).json({ message: "Email & nickname required" });

  const users = readUsers();
  if (users.find(u => u.email === email)) return res.status(400).json({ message: "Email already registered" });

  const user = { email, nickname, trialUsed: false, subscribed: false };
  users.push(user);
  writeUsers(users);

  await sendEmail(email, "Welcome to ThothMind!", `Hi ${nickname}, thank you for registering!`);

  res.json({ message: "Registration successful!", nickname });
});

// Login
app.post("/login", (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ message: "Email required" });

  const users = readUsers();
  let user = users.find(u => u.email === email);

  if (!user) {
    user = { email, nickname: "User", trialUsed: false, subscribed: false };
    users.push(user);
    writeUsers(users);
  }

  res.json({ nickname: user.nickname, trialUsed: user.trialUsed });
});

// Free trial
app.post("/trial", (req, res) => {
  const { email, nickname } = req.body;
  if (!email || !nickname) return res.status(400).json({ message: "Email and nickname required" });

  const users = readUsers();
  let user = users.find(u => u.email === email);

  if (!user) {
    user = { email, nickname, trialUsed: true, subscribed: false };
    users.push(user);
  } else if (user.trialUsed) {
    return res.status(400).json({ message: "Free trial already used" });
  } else {
    user.trialUsed = true;
  }

  writeUsers(users);
  res.json({ ok: true, message: "Free trial started!", nickname: user.nickname });
});

// Receive question
app.post("/api/question", async (req, res) => {
  const { question, email, subject } = req.body;
  if (!email || !question) return res.status(400).json({ ok: false, error: "Missing email or question" });

  const users = readUsers();
  const user = users.find(u => u.email === email);
  if (!user) return res.status(404).json({ ok: false, error: "User not found" });

  const record = { question, email, subject, time: new Date().toISOString() };
  fs.appendFileSync(LOG_FILE, JSON.stringify(record) + "\n");

  await sendEmail(process.env.FROM_EMAIL, "New Question Received",
    `Question from ${email} (Subject: ${subject}): ${question}\nTime: ${record.time}`
  );

  res.json({ ok: true, message: "Question received" });
});

// ========================
// 6️⃣ AI Chat (Demo Mode Only)
// ========================
app.post("/api/ai", (req, res) => {
  const { message } = req.body;
  if (!message) return res.status(400).json({ ok: false, error: "Missing message" });

  const reply = `🤖 ThothMind AI: "${message}" — got it! This is just a demo response.`;
  fs.appendFileSync(LOG_FILE, JSON.stringify({ type: "AI_DEMO", message, reply, time: new Date().toISOString() }) + "\n");

  res.json({ ok: true, reply });
});

// ========================
// 7️⃣ Start server
// ========================
app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT} (Demo AI mode)`);
});
