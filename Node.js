// Import libraries
const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

// Create app
const app = express();
const PORT = 5000;

// Middlewares
app.use(cors());              // Allow frontend to talk to backend
app.use(express.json());      // Parse JSON body

// File where we will save questions
const LOG_FILE = path.join(__dirname, "questions.log");

// API endpoint: receive question
app.post("/api/question", (req, res) => {
  const { question } = req.body;

  if (!question || !question.trim()) {
    return res.status(400).json({ ok: false, error: "Question is required" });
  }

  // Save to file
  const record = { question, time: new Date().toISOString() };
  fs.appendFileSync(LOG_FILE, JSON.stringify(record) + "\n");

  console.log("✅ New question received:", record);

  // Respond to frontend
  res.json({ ok: true, message: "Question saved successfully" });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
