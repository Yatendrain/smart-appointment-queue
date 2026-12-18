require("dotenv").config();

const express = require("express");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ChangeThisPassword123!";
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "appointments.json");

app.use(express.json());
app.use(express.static(path.join(__dirname)));

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, "[]", "utf8");

function readAppointments() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return [];
  }
}

function saveAppointments(items) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(items, null, 2), "utf8");
}

function requireAdmin(req, res, next) {
  const supplied = req.get("x-admin-password");
  if (!supplied || supplied !== ADMIN_PASSWORD) {
    return res.status(401).json({ message: "Admin password incorrect." });
  }
  next();
}

function makeToken(date, items) {
  const day = date.replaceAll("-", "");
  const count = items.filter(item => item.date === date).length + 1;
  return `AT-${day}-${String(count).padStart(3, "0")}`;
}

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.post("/api/appointments", (req, res) => {
  const { name, phone, date, time, service } = req.body || {};

  if (!name || !phone || !date || !time || !service) {
    return res.status(400).json({ message: "Please fill in all fields." });
  }
  if (!/^[0-9+\-\s]{10,15}$/.test(phone.trim())) {
    return res.status(400).json({ message: "Enter a valid phone number (10–15 digits)." });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ message: "Please select a valid date." });
  }
  if (date < new Date().toISOString().slice(0, 10)) {
    return res.status(400).json({ message: "Appointment date cannot be in the past." });
  }

  const appointments = readAppointments();
  const appointment = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    token: makeToken(date, appointments),
    name: name.trim(),
    phone: phone.trim(),
    date,
    time,
    service: service.trim(),
    status: "Waiting",
    createdAt: new Date().toISOString()
  };

  appointments.push(appointment);
  saveAppointments(appointments);
  res.status(201).json({
    message: "Appointment booked successfully.",
    appointment: {
      token: appointment.token,
      name: appointment.name,
      date: appointment.date,
      time: appointment.time,
      service: appointment.service,
      status: appointment.status
    }
  });
});

app.get("/api/appointments/lookup", (req, res) => {
  const token = String(req.query.token || "").trim().toUpperCase();
  const phone = String(req.query.phone || "").trim();
  if (!token || !phone) {
    return res.status(400).json({ message: "Enter your token and phone number." });
  }
  const appointment = readAppointments().find(item =>
    item.token.toUpperCase() === token && item.phone === phone
  );
  if (!appointment) {
    return res.status(404).json({ message: "No appointment found. Check your token and phone number." });
  }
  res.json({
    appointment: {
      token: appointment.token,
      name: appointment.name,
      date: appointment.date,
      time: appointment.time,
      service: appointment.service,
      status: appointment.status
    }
  });
});

app.get("/api/admin/appointments", requireAdmin, (req, res) => {
  const date = String(req.query.date || "");
  let items = readAppointments();
  if (date) items = items.filter(item => item.date === date);
  items.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  res.json({ appointments: items });
});

app.patch("/api/admin/appointments/:id", requireAdmin, (req, res) => {
  const allowed = ["Waiting", "Serving", "Completed", "Cancelled"];
  const status = req.body && req.body.status;
  if (!allowed.includes(status)) {
    return res.status(400).json({ message: "Invalid appointment status." });
  }
  const appointments = readAppointments();
  const item = appointments.find(entry => entry.id === req.params.id);
  if (!item) return res.status(404).json({ message: "Appointment not found." });
  item.status = status;
  saveAppointments(appointments);
  res.json({ message: "Status updated.", appointment: item });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Smart Appointment System running on port ${PORT}`);
});
