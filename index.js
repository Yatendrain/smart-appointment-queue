const $ = (selector) => document.querySelector(selector);
let adminPassword = "";

const today = new Date();
const localToday = new Date(
  today.getTime() - today.getTimezoneOffset() * 60000
).toISOString().slice(0, 10);

$('input[name="date"]').min = localToday;
$('#adminDate').value = localToday;

// Tab switching
document.querySelectorAll(".tab").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(tab =>
      tab.classList.remove("active")
    );

    button.classList.add("active");

    $("#customerPanel").classList.toggle(
      "hidden", button.dataset.tab !== "customer"
    );

    $("#adminPanel").classList.toggle(
      "hidden", button.dataset.tab !== "admin"
    );
  });
});

// Show messages
function showMessage(element, message, isError = false) {
  element.textContent = message;
  element.style.color = isError ? "#c04d4d" : "#218052";
}

// Show appointment
function showAppointment(element, appointment) {
  element.classList.remove("hidden");

  element.innerHTML = `
    <strong>Appointment ${appointment.status || "booked"}!</strong><br>
    Token: <strong>${escapeHtml(appointment.token)}</strong><br>
    Name: ${escapeHtml(appointment.name)}<br>
    Date & time: ${escapeHtml(appointment.date)} at ${escapeHtml(appointment.time)}<br>
    Service: ${escapeHtml(appointment.service)}<br>
    Status: <strong>${escapeHtml(appointment.status)}</strong>
  `;
}

// Escape HTML
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

// BOOKING FORM
$("#bookingForm").addEventListener("submit", async event => {
  event.preventDefault();

  const bookingForm = event.currentTarget;
  const form = new FormData(bookingForm);
  const payload = Object.fromEntries(form.entries());

  $("#bookingResult").classList.add("hidden");

  showMessage(
    $("#bookingMessage"),
    "Submitting appointment..."
  );

  try {
    const response = await fetch("/api/appointments", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Booking failed.");
    }

    showMessage($("#bookingMessage"), data.message);

    showAppointment(
      $("#bookingResult"),
      data.appointment
    );

    bookingForm.reset();

    $('input[name="date"]').min = localToday;

  } catch (error) {
    showMessage(
      $("#bookingMessage"),
      error.message,
      true
    );
  }
});

// LOOKUP FORM
$("#lookupForm").addEventListener("submit", async event => {
  event.preventDefault();

  const form = new FormData(event.currentTarget);
  const token = form.get("token").trim();
  const phone = form.get("phone").trim();

  $("#lookupResult").classList.add("hidden");

  showMessage($("#lookupMessage"), "Checking token...");

  try {
    const response = await fetch(
      `/api/appointments/lookup?token=${encodeURIComponent(token)}&phone=${encodeURIComponent(phone)}`
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Lookup failed.");
    }

    showMessage($("#lookupMessage"), "Appointment found.");

    showAppointment(
      $("#lookupResult"),
      data.appointment
    );

  } catch (error) {
    showMessage(
      $("#lookupMessage"),
      error.message,
      true
    );
  }
});

// ADMIN LOGIN
$("#adminLoginForm").addEventListener("submit", async event => {
  event.preventDefault();

  adminPassword = $("#adminPassword").value;

  try {
    await loadAdminAppointments();

    $("#adminContent").classList.remove("hidden");

    showMessage(
      $("#adminMessage"),
      "Admin login successful."
    );

  } catch (error) {
    adminPassword = "";

    $("#adminContent").classList.add("hidden");

    showMessage(
      $("#adminMessage"),
      error.message,
      true
    );
  }
});

// LOAD ADMIN APPOINTMENTS
async function loadAdminAppointments() {
  const date = $("#adminDate").value;

  const response = await fetch(
    `/api/admin/appointments?date=${encodeURIComponent(date)}`,
    {
      headers: {
        "x-admin-password": adminPassword
      }
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Could not load appointments.");
  }

  renderAdmin(data.appointments);
}

// RENDER ADMIN
function renderAdmin(items) {
  $("#totalCount").textContent = items.length;

  $("#waitingCount").textContent =
    items.filter(item => item.status === "Waiting").length;

  $("#servingCount").textContent =
    items.filter(item => item.status === "Serving").length;

  $("#completedCount").textContent =
    items.filter(item => item.status === "Completed").length;

  const body = $("#appointmentsBody");

  if (!items.length) {
    body.innerHTML =
      '<tr><td colspan="7" class="empty">No appointments for this date.</td></tr>';
    return;
  }

  body.innerHTML = items.map(item => `
    <tr>
      <td><strong>${escapeHtml(item.token)}</strong></td>
      <td>${escapeHtml(item.name)}</td>
      <td>${escapeHtml(item.phone)}</td>
      <td>${escapeHtml(item.date)} ${escapeHtml(item.time)}</td>
      <td>${escapeHtml(item.service)}</td>
      <td>${escapeHtml(item.status)}</td>
      <td>
        <select class="status-select"
          data-id="${escapeHtml(item.id)}"
          aria-label="Update status for ${escapeHtml(item.token)}">
          ${["Waiting", "Serving", "Completed", "Cancelled"].map(status =>
            `<option ${item.status === status ? "selected" : ""}>${status}</option>`
          ).join("")}
        </select>
      </td>
    </tr>
  `).join("");

  body.querySelectorAll(".status-select").forEach(select => {
    select.addEventListener("change", async () => {
      try {
        const response = await fetch(
          `/api/admin/appointments/${encodeURIComponent(select.dataset.id)}`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              "x-admin-password": adminPassword
            },
            body: JSON.stringify({
              status: select.value
            })
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Status update failed.");
        }

        showMessage(
          $("#adminMessage"),
          "Appointment status updated."
        );

        await loadAdminAppointments();

      } catch (error) {
        showMessage(
          $("#adminMessage"),
          error.message,
          true
        );
      }
    });
  });
}

// REFRESH BUTTON
$("#refreshBtn").addEventListener("click", async () => {
  try {
    await loadAdminAppointments();

    showMessage(
      $("#adminMessage"),
      "Appointments refreshed."
    );

  } catch (error) {
    showMessage(
      $("#adminMessage"),
      error.message,
      true
    );
  }
});

// ADMIN DATE FILTER
$("#adminDate").addEventListener("change", async () => {
  if (!adminPassword) return;

  try {
    await loadAdminAppointments();

    showMessage(
      $("#adminMessage"),
      "Appointments filtered."
    );

  } catch (error) {
    showMessage(
      $("#adminMessage"),
      error.message,
      true
    );
  }
});
