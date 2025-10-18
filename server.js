// ========================
// 1️⃣ Imports & Config
// ========================
require("dotenv").config();
const express = require("express");
const fs = require("fs");
const path = require("path");
const sgMail = require("@sendgrid/mail");
const OpenAI = require("openai");

// ========================
// 2️⃣ Configurations
// ========================
const app = express();
const PORT = process.env.PORT || 5000;
const publicPath = path.join(__dirname, "public");
const USERS_FILE = path.join(publicPath, "users.json");
const LOG_FILE = path.join(publicPath, "questions.log");

// Setup SendGrid
sgMail.setApiKey(process.env.SENDGRID_API_KEY);

// Setup OpenAI if API key exists
let client = null;
if (process.env.OPENAI_API_KEY) {
  client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  console.log("✅ OpenAI client ready");
} else {
  console.log("❌ OPENAI_API_KEY not found! AI route will use demo responses.");
}

// ========================
// 3️⃣ Middleware
// ========================
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(publicPath, { index: false })); // disable automatic index.html fallback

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
  try {
    await sgMail.send({
      to,
      from: process.env.FROM_EMAIL,
      subject,
      text,
    });
    console.log("✅ Email sent to", to);
  } catch (err) {
    console.error("❌ Error sending email:", err);
  }
}

// ========================
// 5️⃣ Routes
// ========================

// Landing page
app.get("/", (req, res) => {
  res.sendFile(path.join(publicPath, "home.html"));
});

// Main chat page (protected by front-end check)
app.get("/index.html", (req, res) => {
  res.sendFile(path.join(publicPath, "index.html"));
});

// Registration
app.post("/register", async (req, res) => {
  const { email, nickname } = req.body;
  if (!email || !nickname)
    return res.status(400).json({ message: "Email & nickname required" });

  const users = readUsers();
  if (users.find((u) => u.email === email))
    return res.status(400).json({ message: "Email already registered" });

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
  let user = users.find((u) => u.email === email);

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
  if (!email || !nickname)
    return res.status(400).json({ message: "Email and nickname required" });

  const users = readUsers();
  let user = users.find((u) => u.email === email);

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

// Receive questions
app.post("/api/question", async (req, res) => {
  const { question, email, subject } = req.body;
  if (!email || !question)
    return res.status(400).json({ ok: false, error: "Missing email or question" });

  const users = readUsers();
  const user = users.find((u) => u.email === email);
  if (!user) return res.status(404).json({ ok: false, error: "User not found" });

  const record = { question, email, subject, time: new Date().toISOString() };
  fs.appendFileSync(LOG_FILE, JSON.stringify(record) + "\n");

  await sendEmail(
    process.env.FROM_EMAIL,
    "New Question Received",
    `Question from ${email} (Subject: ${subject}): ${question}\nTime: ${record.time}`
  );

  res.json({ ok: true, message: "Question received" });
});

// ========================
// 6️⃣ AI Chat Route
// ========================
app.post("/api/ai", async (req, res) => {
  const { message } = req.body;
  if (!message) return res.status(400).json({ ok: false, error: "Missing message" });

  if (client) {
    try {
      const completion = await client.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [{ role: "user", content: message }],
      });

      const reply = completion.choices[0].message.content.trim();

      fs.appendFileSync(
        LOG_FILE,
        JSON.stringify({ type: "AI", message, reply, time: new Date().toISOString() }) + "\n"
      );

      return res.json({ ok: true, reply: `🤖 ThothMind AI: ${reply}` });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ ok: false, error: "⚠️ Internal AI error" });
    }
  }

  // Fallback demo
  const demoReply = `🤖 ThothMind AI: "${message}" — got it! This is just a demo response.`;
  fs.appendFileSync(
    LOG_FILE,
    JSON.stringify({ type: "AI_DEMO", message, reply: demoReply, time: new Date().toISOString() }) + "\n"
  );
  res.json({ ok: true, reply: demoReply });
});

// ========================
// 7️⃣ Start Server
// ========================
app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});
