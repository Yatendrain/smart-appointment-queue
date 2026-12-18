const $ = (selector) => document.querySelector(selector);

let adminPassword = "";

// DATE SETTINGS
const today = new Date();

const localToday = new Date(
  today.getTime() - today.getTimezoneOffset() * 60000
).toISOString().slice(0, 10);

const dateInput = $('input[name="date"]');

if (dateInput) {
  dateInput.min = localToday;
}

if ($("#adminDate")) {
  $("#adminDate").value = localToday;
}

// TAB SWITCHING
document.querySelectorAll(".tab").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(tab => {
      tab.classList.remove("active");
    });

    button.classList.add("active");

    $("#customerPanel").classList.toggle(
      "hidden",
      button.dataset.tab !== "customer"
    );

    $("#adminPanel").classList.toggle(
      "hidden",
      button.dataset.tab !== "admin"
    );
  });
});

// SHOW MESSAGE
function showMessage(element, message, isError = false) {
  if (!element) return;

  element.textContent = message;
  element.style.color = isError ? "#c04d4d" : "#218052";
}

// ESCAPE HTML
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

// SHOW APPOINTMENT
function showAppointment(element, appointment) {
  if (!element || !appointment) return;

  element.classList.remove("hidden");

  element.innerHTML = `
    <strong>Appointment ${escapeHtml(appointment.status || "booked")}!</strong><br>
    Token: <strong>${escapeHtml(appointment.token)}</strong><br>
    Name: ${escapeHtml(appointment.name)}<br>
    Date & time: ${escapeHtml(appointment.date)} at ${escapeHtml(appointment.time)}<br>
    Service: ${escapeHtml(appointment.service)}<br>
    Status: <strong>${escapeHtml(appointment.status)}</strong>
  `;
}

// =================================
// 1. CUSTOMER BOOKING FORM
// =================================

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

    showMessage(
      $("#bookingMessage"),
      data.message || "Appointment booked successfully."
    );

    showAppointment(
      $("#bookingResult"),
      data.appointment
    );

    // RESET FORM AFTER SUCCESS
    bookingForm.reset();

    // KEEP MINIMUM DATE
    if (dateInput) {
      dateInput.min = localToday;
    }

  } catch (error) {
    showMessage(
      $("#bookingMessage"),
      error.message,
      true
    );
  }
});

// =================================
// 2. CUSTOMER TOKEN LOOKUP
// =================================

$("#lookupForm").addEventListener("submit", async event => {
  event.preventDefault();

  const form = new FormData(event.currentTarget);

  const token = String(form.get("token") || "").trim();
  const phone = String(form.get("phone") || "").trim();

  $("#lookupResult").classList.add("hidden");

  showMessage(
    $("#lookupMessage"),
    "Checking appointment..."
  );

  try {
    const response = await fetch(
      `/api/appointments/lookup?token=${encodeURIComponent(token)}&phone=${encodeURIComponent(phone)}`
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Lookup failed.");
    }

    showMessage(
      $("#lookupMessage"),
      "Appointment found successfully."
    );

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

// =================================
// 3. ADMIN LOGIN
// =================================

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

// =================================
// 4. LOAD ADMIN APPOINTMENTS
// =================================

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
    throw new Error(
      data.message || "Could not load appointments."
    );
  }

  renderAdmin(data.appointments || []);
}

// =================================
// 5. RENDER ADMIN DASHBOARD
// =================================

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
        <select
          class="status-select"
          data-id="${escapeHtml(item.id)}"
          aria-label="Update appointment status">

          ${["Waiting", "Serving", "Completed", "Cancelled"].map(status =>
            `<option value="${status}" ${item.status === status ? "selected" : ""}>${status}</option>`
          ).join("")}

        </select>
      </td>
    </tr>
  `).join("");

  // UPDATE APPOINTMENT STATUS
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
          throw new Error(
            data.message || "Status update failed."
          );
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

// =================================
// 6. REFRESH BUTTON
// =================================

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

// =================================
// 7. ADMIN DATE FILTER
// =================================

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
