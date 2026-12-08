/**
 * receptionist.js
 * Receptionist-only workspace:
 * - Dashboard with clinic totals + live token queue
 * - Printable Clinic Report
 * - Appointments & Tokens (Add, Edit, Delete, Search + strict double-booking block)
 * - Patients (Add, Edit, Delete, Search)
 * - Doctors (Add, Edit, Delete, Search)
 * - Patient History (Search any patient and view full timeline)
 * - Bills & Payments (Add, Edit, Delete, Search, Print Receipt)
 */

(async function () {
  "use strict";

  var session = await window.ClinicAuth.requireRole("receptionist");
  if (!session) return;

  var Store = window.ClinicStore;
  var UI = window.ClinicUI;
  var esc = UI.esc;

  var currentSection = "dashboard";
  var searchState = {
    appointments: "",
    aptDate: "",
    patients: "",
    doctors: "",
    historyPatientId: "",
    payments: ""
  };

  function getTotals() {
    var patients = Store.getAll("patients");
    var doctors = Store.getAll("doctors");
    var appointments = Store.getAll("appointments");
    var payments = Store.getAll("payments");
    var today = Store.todayISO();

    var todayApts = appointments.filter(function (a) {
      return a.date === today && a.status !== "Cancelled";
    });
    var paidRevenue = payments
      .filter(function (p) {
        return p.status === "Paid";
      })
      .reduce(function (sum, p) {
        return sum + (parseFloat(p.amount) || 0);
      }, 0);
    var pendingAmount = payments
      .filter(function (p) {
        return p.status !== "Paid";
      })
      .reduce(function (sum, p) {
        return sum + (parseFloat(p.amount) || 0);
      }, 0);

    return {
      totalPatients: patients.length,
      totalDoctors: doctors.length,
      totalAppointments: appointments.length,
      todayAppointments: todayApts.length,
      paidRevenue: paidRevenue,
      pendingAmount: pendingAmount
    };
  }

  function renderCurrentSection() {
    var container = document.getElementById("mainContent");
    if (currentSection === "dashboard") renderDashboard(container);
    else if (currentSection === "report") renderReport(container);
    else if (currentSection === "appointments") renderAppointments(container);
    else if (currentSection === "patients") renderPatients(container);
    else if (currentSection === "doctors") renderDoctors(container);
    else if (currentSection === "history") renderPatientHistory(container);
    else if (currentSection === "payments") renderPayments(container);
  }

  /* --------------------------------------------------------------------------
     1. Dashboard with Totals
     -------------------------------------------------------------------------- */
  function renderDashboard(container) {
    var t = getTotals();
    var today = Store.todayISO();
    var queue = Store.getAll("appointments").filter(function (a) {
      return a.date === today;
    });

    var rows = queue
      .map(function (a) {
        return (
          "<tr>" +
          '<td><span class="token-chip">' + esc(a.tokenNumber) + "</span></td>" +
          "<td>" + esc(a.timeSlot) + "</td>" +
          "<td><strong>" + esc(Store.findPatientName(a.patientId)) + "</strong></td>" +
          "<td>" + esc(Store.findDoctorName(a.doctorId)) + "</td>" +
          "<td>" + UI.statusBadge(a.status) + "</td>" +
          '<td class="no-print"><button class="btn btn-outline btn-sm" data-quick-checkin="' +
          esc(a.id) +
          '">Check-In</button></td>' +
          "</tr>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="kpi-grid">' +
      '  <div class="kpi-card"><div class="kpi-label">Total Patients</div><div class="kpi-value">' + t.totalPatients + '</div><div class="kpi-sub">Registered profiles</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label">Total Doctors</div><div class="kpi-value">' + t.totalDoctors + '</div><div class="kpi-sub">Active specialists</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label">Today\'s Tokens</div><div class="kpi-value">' + t.todayAppointments + '</div><div class="kpi-sub">Total booked: ' + t.totalAppointments + '</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label">Collected Bills</div><div class="kpi-value">' + UI.formatCurrency(t.paidRevenue) + '</div><div class="kpi-sub">Pending: ' + UI.formatCurrency(t.pendingAmount) + '</div></div>' +
      "</div>" +
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h2 class="card-title">Today\'s Appointment &amp; Token Queue (' + esc(today) + ")</h2>" +
      '    <div class="action-btns">' +
      '      <button type="button" class="btn btn-primary btn-sm" id="dashBookBtn">+ Book Appointment</button>' +
      '      <button type="button" class="btn btn-outline btn-sm" id="dashNewPatBtn">+ Register Patient</button>' +
      "    </div>" +
      "  </div>" +
      '  <div class="card-body">' +
      (queue.length
        ? '<div class="table-responsive"><table class="data-table"><thead><tr><th>Token</th><th>Time Slot</th><th>Patient</th><th>Doctor</th><th>Status</th><th class="no-print">Quick Action</th></tr></thead><tbody>' +
          rows +
          "</tbody></table></div>"
        : '<div class="empty-state">No appointments scheduled for today yet.</div>') +
      "  </div>" +
      "</div>";

    document.getElementById("dashBookBtn").addEventListener("click", function () {
      openAppointmentModal(null);
    });
    document.getElementById("dashNewPatBtn").addEventListener("click", function () {
      openPatientModal(null);
    });
    container.querySelectorAll("[data-quick-checkin]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var apt = Store.getById("appointments", btn.getAttribute("data-quick-checkin"));
        if (!apt) return;
        Store.upsertRecord("appointments", { id: apt.id, status: "Checked-In" }, "apt");
        UI.showToast("Token " + apt.tokenNumber + " marked Checked-In.");
        renderDashboard(container);
      });
    });
  }

  /* --------------------------------------------------------------------------
     2. Printable Clinic Report
     -------------------------------------------------------------------------- */
  function renderReport(container) {
    var t = getTotals();
    var appointments = Store.getAll("appointments");
    var payments = Store.getAll("payments");
    var nowStr = new Date().toLocaleString();

    var aptRows = appointments
      .map(function (a) {
        return (
          "<tr>" +
          "<td>" + esc(a.tokenNumber) + "</td>" +
          "<td>" + esc(a.date) + "</td>" +
          "<td>" + esc(a.timeSlot) + "</td>" +
          "<td>" + esc(Store.findPatientName(a.patientId)) + "</td>" +
          "<td>" + esc(Store.findDoctorName(a.doctorId)) + "</td>" +
          "<td>" + esc(a.status) + "</td>" +
          "</tr>"
        );
      })
      .join("");

    var payRows = payments
      .map(function (p) {
        return (
          "<tr>" +
          "<td>" + esc(p.invoiceNo) + "</td>" +
          "<td>" + esc(p.billDate) + "</td>" +
          "<td>" + esc(Store.findPatientName(p.patientId)) + "</td>" +
          "<td>" + esc(p.description) + "</td>" +
          "<td>" + UI.formatCurrency(p.amount) + "</td>" +
          "<td>" + esc(p.status) + "</td>" +
          "</tr>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="toolbar no-print">' +
      '  <p style="margin:0; color:var(--text-muted);">Clean print layout ready for printer or Save as PDF.</p>' +
      '  <button type="button" class="btn btn-primary" id="printClinicReportBtn">Print / Save PDF</button>' +
      "</div>" +
      '<div class="report-sheet">' +
      '  <div class="report-letterhead">' +
      "    <div>" +
      '      <h2 style="margin:0; color:var(--olive-800);">OliveCare Clinic — Official Summary Report</h2>' +
      '      <p style="margin:4px 0 0; color:var(--text-muted);">Generated by: ' + esc(session.name) + " (Receptionist)</p>" +
      "    </div>" +
      '    <div style="text-align:right; font-size:0.88rem; color:var(--text-muted);">' +
      "      <strong>Report Date:</strong><br />" + esc(nowStr) +
      "    </div>" +
      "  </div>" +
      '  <div class="kpi-grid">' +
      '    <div class="kpi-card"><div class="kpi-label">Patients</div><div class="kpi-value">' + t.totalPatients + "</div></div>" +
      '    <div class="kpi-card"><div class="kpi-label">Doctors</div><div class="kpi-value">' + t.totalDoctors + "</div></div>" +
      '    <div class="kpi-card"><div class="kpi-label">Appointments</div><div class="kpi-value">' + t.totalAppointments + "</div></div>" +
      '    <div class="kpi-card"><div class="kpi-label">Paid Revenue</div><div class="kpi-value">' + UI.formatCurrency(t.paidRevenue) + "</div></div>" +
      "  </div>" +
      '  <h3 style="color:var(--olive-800); margin-top:20px;">Appointments &amp; Tokens</h3>' +
      '  <div class="table-responsive"><table class="data-table"><thead><tr><th>Token</th><th>Date</th><th>Slot</th><th>Patient</th><th>Doctor</th><th>Status</th></tr></thead><tbody>' +
      (aptRows || '<tr><td colspan="6">No appointments recorded.</td></tr>') +
      "</tbody></table></div>" +
      '  <h3 style="color:var(--olive-800); margin-top:24px;">Billing &amp; Payments</h3>' +
      '  <div class="table-responsive"><table class="data-table"><thead><tr><th>Invoice</th><th>Date</th><th>Patient</th><th>Description</th><th>Amount</th><th>Status</th></tr></thead><tbody>' +
      (payRows || '<tr><td colspan="6">No payments recorded.</td></tr>') +
      "</tbody></table></div>" +
      "</div>";

    document.getElementById("printClinicReportBtn").addEventListener("click", function () {
      window.print();
    });
  }

  /* --------------------------------------------------------------------------
     3. Appointments & Tokens (Add, Edit, Delete, Search + Double-Booking Guard)
     -------------------------------------------------------------------------- */
  function renderAppointments(container) {
    var q = searchState.appointments.trim().toLowerCase();
    var dateFilter = searchState.aptDate;

    var list = Store.getAll("appointments").filter(function (a) {
      if (dateFilter && a.date !== dateFilter) return false;
      if (!q) return true;
      var patName = Store.findPatientName(a.patientId).toLowerCase();
      var docName = Store.findDoctorName(a.doctorId).toLowerCase();
      return (
        String(a.tokenNumber).toLowerCase().includes(q) ||
        patName.includes(q) ||
        docName.includes(q) ||
        String(a.status).toLowerCase().includes(q) ||
        String(a.timeSlot).toLowerCase().includes(q)
      );
    });

    var rows = list
      .map(function (a) {
        return (
          "<tr>" +
          '<td><span class="token-chip">' + esc(a.tokenNumber) + "</span></td>" +
          "<td>" + esc(a.date) + "</td>" +
          "<td><strong>" + esc(a.timeSlot) + "</strong></td>" +
          "<td>" + esc(Store.findPatientName(a.patientId)) + "</td>" +
          "<td>" + esc(Store.findDoctorName(a.doctorId)) + "</td>" +
          "<td>" + esc(a.reason) + "</td>" +
          "<td>" + UI.statusBadge(a.status) + "</td>" +
          '<td><div class="action-btns">' +
          '<button class="btn btn-secondary btn-sm" data-edit-apt="' + esc(a.id) + '">Edit</button>' +
          '<button class="btn btn-danger btn-sm" data-del-apt="' + esc(a.id) + '">Delete</button>' +
          "</div></td>" +
          "</tr>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h2 class="card-title">Appointments &amp; Queue Tokens</h2>' +
      '    <button type="button" class="btn btn-primary" id="addAptBtn">+ Add Appointment</button>' +
      "  </div>" +
      '  <div class="card-body">' +
      '    <div class="toolbar">' +
      '      <div class="search-group">' +
      '        <input type="text" id="aptSearchInput" class="form-control" style="max-width:300px;" placeholder="Search token, patient, doctor, status..." value="' + esc(searchState.appointments) + '" />' +
      '        <input type="date" id="aptDateFilter" class="form-control" style="max-width:180px;" value="' + esc(searchState.aptDate) + '" />' +
      '        <button type="button" id="aptClearFilter" class="btn btn-secondary btn-sm">Clear</button>' +
      "      </div>" +
      "    </div>" +
      '    <div class="table-responsive"><table class="data-table"><thead><tr><th>Token</th><th>Date</th><th>Time Slot</th><th>Patient</th><th>Doctor</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="8" class="empty-state">No matching appointments found.</td></tr>') +
      "</tbody></table></div>" +
      "  </div>" +
      "</div>";

    document.getElementById("addAptBtn").addEventListener("click", function () {
      openAppointmentModal(null);
    });
    document.getElementById("aptSearchInput").addEventListener("input", function (e) {
      searchState.appointments = e.target.value;
      renderAppointments(container);
      document.getElementById("aptSearchInput").focus();
    });
    document.getElementById("aptDateFilter").addEventListener("change", function (e) {
      searchState.aptDate = e.target.value;
      renderAppointments(container);
    });
    document.getElementById("aptClearFilter").addEventListener("click", function () {
      searchState.appointments = "";
      searchState.aptDate = "";
      renderAppointments(container);
    });
    container.querySelectorAll("[data-edit-apt]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openAppointmentModal(Store.getById("appointments", btn.getAttribute("data-edit-apt")));
      });
    });
    container.querySelectorAll("[data-del-apt]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (confirm("Delete this appointment permanently?")) {
          Store.deleteRecord("appointments", btn.getAttribute("data-del-apt"));
          UI.showToast("Appointment deleted.");
          renderAppointments(container);
        }
      });
    });
  }

  function openAppointmentModal(existing) {
    var patients = Store.getAll("patients");
    var doctors = Store.getAll("doctors");
    var isEdit = !!existing;
    var defaultDate = existing ? existing.date : Store.todayISO();
    var defaultDoctor = existing ? existing.doctorId : doctors[0] ? doctors[0].id : "";

    var patOptions = patients
      .map(function (p) {
        return (
          '<option value="' + esc(p.id) + '"' + (existing && existing.patientId === p.id ? " selected" : "") + ">" +
          esc(p.name) + " (" + esc(p.phone) + ")</option>"
        );
      })
      .join("");

    var docOptions = doctors
      .map(function (d) {
        return (
          '<option value="' + esc(d.id) + '"' + (defaultDoctor === d.id ? " selected" : "") + ">" +
          esc(d.name) + " — " + esc(d.specialty) + "</option>"
        );
      })
      .join("");

    var body =
      '<div id="aptFormError" class="alert alert-error hidden"></div>' +
      '<form id="aptModalForm">' +
      '  <div class="form-grid">' +
      '    <div class="form-group"><label class="form-label">Patient</label><select id="mAptPatient" class="form-control" required>' + patOptions + "</select></div>" +
      '    <div class="form-group"><label class="form-label">Doctor</label><select id="mAptDoctor" class="form-control" required>' + docOptions + "</select></div>" +
      '    <div class="form-group"><label class="form-label">Date</label><input type="date" id="mAptDate" class="form-control" value="' + esc(defaultDate) + '" required /></div>' +
      '    <div class="form-group"><label class="form-label">Status</label><select id="mAptStatus" class="form-control">' +
      ["Scheduled", "Checked-In", "In-Progress", "Completed", "Cancelled"]
        .map(function (st) {
          return '<option value="' + st + '"' + (existing && existing.status === st ? " selected" : "") + ">" + st + "</option>";
        })
        .join("") +
      "    </select></div>" +
      '    <div class="form-group full-width"><label class="form-label">Available Time Slots (Double-booking is blocked)</label><div id="mSlotPicker"></div><input type="hidden" id="mAptSlot" value="' + esc(existing ? existing.timeSlot : "") + '" /></div>' +
      '    <div class="form-group full-width"><label class="form-label">Reason for Visit</label><input type="text" id="mAptReason" class="form-control" value="' + esc(existing ? existing.reason : "") + '" placeholder="e.g. Routine consultation" required /></div>' +
      "  </div>" +
      "</form>";

    var footer =
      '<button type="button" class="btn btn-secondary" id="mCancelBtn">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="mSaveAptBtn">' + (isEdit ? "Update Appointment" : "Book & Issue Token") + "</button>";

    UI.openModal(isEdit ? "Edit Appointment (" + existing.tokenNumber + ")" : "Book New Appointment", body, footer);

    var docSelect = document.getElementById("mAptDoctor");
    var dateInput = document.getElementById("mAptDate");
    var slotPicker = document.getElementById("mSlotPicker");
    var slotHidden = document.getElementById("mAptSlot");

    function refreshSlots() {
      UI.renderSlotPicker(
        slotPicker,
        slotHidden,
        docSelect.value,
        dateInput.value,
        slotHidden.value,
        existing ? existing.id : null
      );
    }

    refreshSlots();
    docSelect.addEventListener("change", refreshSlots);
    dateInput.addEventListener("change", refreshSlots);
    document.getElementById("mCancelBtn").addEventListener("click", UI.closeModal);

    document.getElementById("mSaveAptBtn").addEventListener("click", function () {
      var errEl = document.getElementById("aptFormError");
      try {
        var saved = Store.saveAppointment({
          id: existing ? existing.id : undefined,
          tokenNumber: existing ? existing.tokenNumber : undefined,
          patientId: document.getElementById("mAptPatient").value,
          doctorId: docSelect.value,
          date: dateInput.value,
          timeSlot: slotHidden.value,
          status: document.getElementById("mAptStatus").value,
          reason: document.getElementById("mAptReason").value.trim()
        });
        UI.closeModal();
        UI.showToast("Saved appointment with token " + saved.tokenNumber + ".");
        renderCurrentSection();
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove("hidden");
      }
    });
  }

  /* --------------------------------------------------------------------------
     4. Patients Table (Add, Edit, Delete, Search)
     -------------------------------------------------------------------------- */
  function renderPatients(container) {
    var q = searchState.patients.trim().toLowerCase();
    var list = Store.getAll("patients").filter(function (p) {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        String(p.phone).toLowerCase().includes(q) ||
        String(p.email).toLowerCase().includes(q) ||
        String(p.bloodGroup).toLowerCase().includes(q)
      );
    });

    var rows = list
      .map(function (p) {
        return (
          "<tr>" +
          "<td><strong>" + esc(p.name) + "</strong></td>" +
          "<td>" + esc(p.age) + " / " + esc(p.gender) + "</td>" +
          '<td><span class="badge badge-olive">' + esc(p.bloodGroup) + "</span></td>" +
          "<td>" + esc(p.phone) + "<br /><small>" + esc(p.email) + "</small></td>" +
          "<td>" + esc(p.allergies || "None") + "</td>" +
          '<td><div class="action-btns">' +
          '<button class="btn btn-secondary btn-sm" data-edit-pat="' + esc(p.id) + '">Edit</button>' +
          '<button class="btn btn-danger btn-sm" data-del-pat="' + esc(p.id) + '">Delete</button>' +
          "</div></td>" +
          "</tr>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h2 class="card-title">Patients Directory</h2>' +
      '    <button type="button" class="btn btn-primary" id="addPatBtn">+ Add Patient</button>' +
      "  </div>" +
      '  <div class="card-body">' +
      '    <div class="toolbar"><input type="text" id="patSearchInput" class="form-control" style="max-width:340px;" placeholder="Search patient name, phone, email, blood group..." value="' + esc(searchState.patients) + '" /></div>' +
      '    <div class="table-responsive"><table class="data-table"><thead><tr><th>Name</th><th>Age / Gender</th><th>Blood</th><th>Contact</th><th>Allergies</th><th>Actions</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" class="empty-state">No patients match your search.</td></tr>') +
      "</tbody></table></div>" +
      "  </div>" +
      "</div>";

    document.getElementById("addPatBtn").addEventListener("click", function () {
      openPatientModal(null);
    });
    document.getElementById("patSearchInput").addEventListener("input", function (e) {
      searchState.patients = e.target.value;
      renderPatients(container);
      document.getElementById("patSearchInput").focus();
    });
    container.querySelectorAll("[data-edit-pat]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openPatientModal(Store.getById("patients", btn.getAttribute("data-edit-pat")));
      });
    });
    container.querySelectorAll("[data-del-pat]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (confirm("Delete this patient record?")) {
          Store.deleteRecord("patients", btn.getAttribute("data-del-pat"));
          UI.showToast("Patient record deleted.");
          renderPatients(container);
        }
      });
    });
  }

  function openPatientModal(existing) {
    var isEdit = !!existing;
    var p = existing || { name: "", age: 30, gender: "Female", bloodGroup: "O+", phone: "", email: "", address: "", allergies: "None" };

    var body =
      '<div class="form-grid">' +
      '  <div class="form-group"><label class="form-label">Full Name</label><input id="mPatName" class="form-control" value="' + esc(p.name) + '" required /></div>' +
      '  <div class="form-group"><label class="form-label">Age</label><input type="number" id="mPatAge" class="form-control" value="' + esc(p.age) + '" required /></div>' +
      '  <div class="form-group"><label class="form-label">Gender</label><select id="mPatGender" class="form-control">' +
      ["Male", "Female", "Other"].map(function (g) { return '<option value="' + g + '"' + (p.gender === g ? " selected" : "") + ">" + g + "</option>"; }).join("") +
      "</select></div>" +
      '  <div class="form-group"><label class="form-label">Blood Group</label><select id="mPatBlood" class="form-control">' +
      ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map(function (b) { return '<option value="' + b + '"' + (p.bloodGroup === b ? " selected" : "") + ">" + b + "</option>"; }).join("") +
      "</select></div>" +
      '  <div class="form-group"><label class="form-label">Phone</label><input id="mPatPhone" class="form-control" value="' + esc(p.phone) + '" /></div>' +
      '  <div class="form-group"><label class="form-label">Email</label><input type="email" id="mPatEmail" class="form-control" value="' + esc(p.email) + '" /></div>' +
      '  <div class="form-group"><label class="form-label">Allergies</label><input id="mPatAllergies" class="form-control" value="' + esc(p.allergies) + '" /></div>' +
      '  <div class="form-group"><label class="form-label">Address</label><input id="mPatAddress" class="form-control" value="' + esc(p.address) + '" /></div>' +
      "</div>";

    var footer =
      '<button type="button" class="btn btn-secondary" id="mPatCancel">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="mPatSave">' + (isEdit ? "Update Patient" : "Add Patient") + "</button>";

    UI.openModal(isEdit ? "Edit Patient" : "Register New Patient", body, footer);
    document.getElementById("mPatCancel").addEventListener("click", UI.closeModal);
    document.getElementById("mPatSave").addEventListener("click", function () {
      var name = document.getElementById("mPatName").value.trim();
      if (!name) {
        UI.showToast("Patient name is required.", true);
        return;
      }
      Store.upsertRecord(
        "patients",
        {
          id: existing ? existing.id : undefined,
          name: name,
          age: parseInt(document.getElementById("mPatAge").value, 10) || 0,
          gender: document.getElementById("mPatGender").value,
          bloodGroup: document.getElementById("mPatBlood").value,
          phone: document.getElementById("mPatPhone").value.trim(),
          email: document.getElementById("mPatEmail").value.trim(),
          allergies: document.getElementById("mPatAllergies").value.trim() || "None",
          address: document.getElementById("mPatAddress").value.trim()
        },
        "pat"
      );
      UI.closeModal();
      UI.showToast(isEdit ? "Patient updated." : "Patient added.");
      renderCurrentSection();
    });
  }

  /* --------------------------------------------------------------------------
     5. Doctors Table (Add, Edit, Delete, Search)
     -------------------------------------------------------------------------- */
  function renderDoctors(container) {
    var q = searchState.doctors.trim().toLowerCase();
    var list = Store.getAll("doctors").filter(function (d) {
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.specialty.toLowerCase().includes(q) ||
        String(d.room).toLowerCase().includes(q)
      );
    });

    var rows = list
      .map(function (d) {
        return (
          "<tr>" +
          "<td><strong>" + esc(d.name) + "</strong></td>" +
          "<td>" + esc(d.specialty) + "</td>" +
          "<td>" + esc(d.room) + "</td>" +
          "<td>" + UI.formatCurrency(d.fee) + "</td>" +
          "<td>" + esc(d.phone) + "<br /><small>" + esc(d.email) + "</small></td>" +
          "<td>" + UI.statusBadge(d.status) + "</td>" +
          '<td><div class="action-btns">' +
          '<button class="btn btn-secondary btn-sm" data-edit-doc="' + esc(d.id) + '">Edit</button>' +
          '<button class="btn btn-danger btn-sm" data-del-doc="' + esc(d.id) + '">Delete</button>' +
          "</div></td>" +
          "</tr>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h2 class="card-title">Doctors Directory</h2>' +
      '    <button type="button" class="btn btn-primary" id="addDocBtn">+ Add Doctor</button>' +
      "  </div>" +
      '  <div class="card-body">' +
      '    <div class="toolbar"><input type="text" id="docSearchInput" class="form-control" style="max-width:340px;" placeholder="Search doctor name, specialty, room..." value="' + esc(searchState.doctors) + '" /></div>' +
      '    <div class="table-responsive"><table class="data-table"><thead><tr><th>Name</th><th>Specialty</th><th>Room</th><th>Fee</th><th>Contact</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="7" class="empty-state">No doctors found.</td></tr>') +
      "</tbody></table></div>" +
      "  </div>" +
      "</div>";

    document.getElementById("addDocBtn").addEventListener("click", function () {
      openDoctorModal(null);
    });
    document.getElementById("docSearchInput").addEventListener("input", function (e) {
      searchState.doctors = e.target.value;
      renderDoctors(container);
      document.getElementById("docSearchInput").focus();
    });
    container.querySelectorAll("[data-edit-doc]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openDoctorModal(Store.getById("doctors", btn.getAttribute("data-edit-doc")));
      });
    });
    container.querySelectorAll("[data-del-doc]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (confirm("Delete this doctor record?")) {
          Store.deleteRecord("doctors", btn.getAttribute("data-del-doc"));
          UI.showToast("Doctor deleted.");
          renderDoctors(container);
        }
      });
    });
  }

  function openDoctorModal(existing) {
    var isEdit = !!existing;
    var d = existing || { name: "", specialty: "", room: "Room 102", fee: 60, phone: "", email: "", status: "Active" };

    var body =
      '<div class="form-grid">' +
      '  <div class="form-group"><label class="form-label">Doctor Name</label><input id="mDocName" class="form-control" value="' + esc(d.name) + '" placeholder="Dr. Full Name" required /></div>' +
      '  <div class="form-group"><label class="form-label">Specialty</label><input id="mDocSpec" class="form-control" value="' + esc(d.specialty) + '" placeholder="e.g. Dermatology" required /></div>' +
      '  <div class="form-group"><label class="form-label">Room</label><input id="mDocRoom" class="form-control" value="' + esc(d.room) + '" /></div>' +
      '  <div class="form-group"><label class="form-label">Consultation Fee ($)</label><input type="number" id="mDocFee" class="form-control" value="' + esc(d.fee) + '" /></div>' +
      '  <div class="form-group"><label class="form-label">Phone</label><input id="mDocPhone" class="form-control" value="' + esc(d.phone) + '" /></div>' +
      '  <div class="form-group"><label class="form-label">Email</label><input type="email" id="mDocEmail" class="form-control" value="' + esc(d.email) + '" /></div>' +
      '  <div class="form-group"><label class="form-label">Status</label><select id="mDocStatus" class="form-control">' +
      ["Active", "Inactive"].map(function (st) { return '<option value="' + st + '"' + (d.status === st ? " selected" : "") + ">" + st + "</option>"; }).join("") +
      "</select></div>" +
      "</div>";

    var footer =
      '<button type="button" class="btn btn-secondary" id="mDocCancel">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="mDocSave">' + (isEdit ? "Update Doctor" : "Add Doctor") + "</button>";

    UI.openModal(isEdit ? "Edit Doctor" : "Add New Doctor", body, footer);
    document.getElementById("mDocCancel").addEventListener("click", UI.closeModal);
    document.getElementById("mDocSave").addEventListener("click", function () {
      var name = document.getElementById("mDocName").value.trim();
      if (!name) {
        UI.showToast("Doctor name is required.", true);
        return;
      }
      Store.upsertRecord(
        "doctors",
        {
          id: existing ? existing.id : undefined,
          name: name,
          specialty: document.getElementById("mDocSpec").value.trim(),
          room: document.getElementById("mDocRoom").value.trim(),
          fee: parseFloat(document.getElementById("mDocFee").value) || 0,
          phone: document.getElementById("mDocPhone").value.trim(),
          email: document.getElementById("mDocEmail").value.trim(),
          status: document.getElementById("mDocStatus").value
        },
        "doc"
      );
      UI.closeModal();
      UI.showToast(isEdit ? "Doctor updated." : "Doctor added.");
      renderDoctors(document.getElementById("mainContent"));
    });
  }

  /* --------------------------------------------------------------------------
     6. Patient History Search & Timeline
     -------------------------------------------------------------------------- */
  function renderPatientHistory(container) {
    var patients = Store.getAll("patients");
    if (!searchState.historyPatientId && patients[0]) {
      searchState.historyPatientId = patients[0].id;
    }

    var patOptions = patients
      .map(function (p) {
        return '<option value="' + esc(p.id) + '"' + (p.id === searchState.historyPatientId ? " selected" : "") + ">" + esc(p.name) + " (" + esc(p.phone) + ")</option>";
      })
      .join("");

    var pid = searchState.historyPatientId;
    var patient = Store.getById("patients", pid);
    var visits = Store.getAll("visits").filter(function (v) { return v.patientId === pid; });
    var rxs = Store.getAll("prescriptions").filter(function (r) { return r.patientId === pid; });
    var bills = Store.getAll("payments").filter(function (b) { return b.patientId === pid; });

    var visitHtml = visits
      .map(function (v) {
        return (
          '<div class="timeline-item">' +
          "<strong>" + esc(v.visitDate) + " — " + esc(Store.findDoctorName(v.doctorId)) + "</strong>" +
          '<p style="margin:6px 0 4px;"><strong>Diagnosis:</strong> ' + esc(v.diagnosis) + "</p>" +
          '<p style="margin:0; font-size:0.88rem; color:var(--text-muted);"><strong>Vitals:</strong> ' + esc(v.vitals) + " | <strong>Symptoms:</strong> " + esc(v.symptoms) + "</p>" +
          "</div>"
        );
      })
      .join("");

    var rxHtml = rxs
      .map(function (r) {
        return (
          '<div class="timeline-item">' +
          "<strong>" + esc(r.date) + " — Rx by " + esc(Store.findDoctorName(r.doctorId)) + "</strong>" +
          '<p style="margin:6px 0 4px;">' + esc(r.medications) + "</p>" +
          '<small style="color:var(--text-muted);">Duration: ' + esc(r.duration) + " — " + esc(r.instructions) + "</small>" +
          "</div>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h2 class="card-title">Patient Medical History Lookup</h2>' +
      '    <select id="histPatientSelect" class="form-control" style="max-width:300px;">' + patOptions + "</select>" +
      "  </div>" +
      '  <div class="card-body">' +
      (patient
        ? '<div class="alert alert-info"><strong>' + esc(patient.name) + "</strong> &bull; Age " + esc(patient.age) + " (" + esc(patient.gender) + ") &bull; Blood: <strong>" + esc(patient.bloodGroup) + "</strong> &bull; Allergies: <strong>" + esc(patient.allergies) + "</strong></div>" +
          '<h3 style="color:var(--olive-800);">Clinical Visits (' + visits.length + ")</h3>" +
          '<div class="timeline-list">' + (visitHtml || '<p class="empty-state">No visits recorded yet.</p>') + "</div>" +
          '<h3 style="color:var(--olive-800); margin-top:20px;">Prescriptions (' + rxs.length + ")</h3>" +
          '<div class="timeline-list">' + (rxHtml || '<p class="empty-state">No prescriptions recorded yet.</p>') + "</div>" +
          '<h3 style="color:var(--olive-800); margin-top:20px;">Billing Records (' + bills.length + ")</h3>" +
          '<p>Total Paid/Billed entries: ' + bills.length + "</p>"
        : '<div class="empty-state">Select a patient to view history.</div>') +
      "  </div>" +
      "</div>";

    document.getElementById("histPatientSelect").addEventListener("change", function (e) {
      searchState.historyPatientId = e.target.value;
      renderPatientHistory(container);
    });
  }

  /* --------------------------------------------------------------------------
     7. Bills & Payments (Add, Edit, Delete, Search, Print Receipt)
     -------------------------------------------------------------------------- */
  function renderPayments(container) {
    var q = searchState.payments.trim().toLowerCase();
    var list = Store.getAll("payments").filter(function (p) {
      if (!q) return true;
      return (
        String(p.invoiceNo).toLowerCase().includes(q) ||
        Store.findPatientName(p.patientId).toLowerCase().includes(q) ||
        String(p.description).toLowerCase().includes(q) ||
        String(p.status).toLowerCase().includes(q)
      );
    });

    var rows = list
      .map(function (p) {
        return (
          "<tr>" +
          "<td><strong>" + esc(p.invoiceNo) + "</strong></td>" +
          "<td>" + esc(p.billDate) + "</td>" +
          "<td>" + esc(Store.findPatientName(p.patientId)) + "</td>" +
          "<td>" + esc(p.description) + "</td>" +
          "<td><strong>" + UI.formatCurrency(p.amount) + "</strong></td>" +
          "<td>" + esc(p.method) + "</td>" +
          "<td>" + UI.statusBadge(p.status) + "</td>" +
          '<td><div class="action-btns">' +
          '<button class="btn btn-secondary btn-sm" data-edit-pay="' + esc(p.id) + '">Edit</button>' +
          '<button class="btn btn-danger btn-sm" data-del-pay="' + esc(p.id) + '">Delete</button>' +
          "</div></td>" +
          "</tr>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h2 class="card-title">Bills &amp; Payments</h2>' +
      '    <button type="button" class="btn btn-primary" id="addPayBtn">+ Create Bill / Payment</button>' +
      "  </div>" +
      '  <div class="card-body">' +
      '    <div class="toolbar"><input type="text" id="paySearchInput" class="form-control" style="max-width:340px;" placeholder="Search invoice #, patient, status..." value="' + esc(searchState.payments) + '" /></div>' +
      '    <div class="table-responsive"><table class="data-table"><thead><tr><th>Invoice</th><th>Date</th><th>Patient</th><th>Description</th><th>Amount</th><th>Method</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="8" class="empty-state">No bills found.</td></tr>') +
      "</tbody></table></div>" +
      "  </div>" +
      "</div>";

    document.getElementById("addPayBtn").addEventListener("click", function () {
      openPaymentModal(null);
    });
    document.getElementById("paySearchInput").addEventListener("input", function (e) {
      searchState.payments = e.target.value;
      renderPayments(container);
      document.getElementById("paySearchInput").focus();
    });
    container.querySelectorAll("[data-edit-pay]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openPaymentModal(Store.getById("payments", btn.getAttribute("data-edit-pay")));
      });
    });
    container.querySelectorAll("[data-del-pay]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (confirm("Delete this bill record?")) {
          Store.deleteRecord("payments", btn.getAttribute("data-del-pay"));
          UI.showToast("Bill deleted.");
          renderPayments(container);
        }
      });
    });
  }

  function openPaymentModal(existing) {
    var isEdit = !!existing;
    var p = existing || { patientId: "", billDate: Store.todayISO(), description: "Consultation Fee", amount: 60, method: "Card", status: "Paid" };
    var patients = Store.getAll("patients");

    var patOptions = patients
      .map(function (pat) {
        return '<option value="' + esc(pat.id) + '"' + (p.patientId === pat.id ? " selected" : "") + ">" + esc(pat.name) + "</option>";
      })
      .join("");

    var body =
      '<div class="form-grid">' +
      '  <div class="form-group"><label class="form-label">Patient</label><select id="mPayPat" class="form-control">' + patOptions + "</select></div>" +
      '  <div class="form-group"><label class="form-label">Bill Date</label><input type="date" id="mPayDate" class="form-control" value="' + esc(p.billDate) + '" /></div>' +
      '  <div class="form-group full-width"><label class="form-label">Description</label><input id="mPayDesc" class="form-control" value="' + esc(p.description) + '" /></div>' +
      '  <div class="form-group"><label class="form-label">Amount ($)</label><input type="number" step="0.01" id="mPayAmt" class="form-control" value="' + esc(p.amount) + '" /></div>' +
      '  <div class="form-group"><label class="form-label">Payment Method</label><select id="mPayMethod" class="form-control">' +
      ["Cash", "Card", "Insurance", "Online", "Pending"].map(function (m) { return '<option value="' + m + '"' + (p.method === m ? " selected" : "") + ">" + m + "</option>"; }).join("") +
      "</select></div>" +
      '  <div class="form-group"><label class="form-label">Status</label><select id="mPayStatus" class="form-control">' +
      ["Paid", "Pending", "Partial"].map(function (s) { return '<option value="' + s + '"' + (p.status === s ? " selected" : "") + ">" + s + "</option>"; }).join("") +
      "</select></div>" +
      "</div>";

    var footer =
      '<button type="button" class="btn btn-secondary" id="mPayCancel">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="mPaySave">' + (isEdit ? "Update Bill" : "Save Bill") + "</button>";

    UI.openModal(isEdit ? "Edit Bill (" + p.invoiceNo + ")" : "Create New Bill", body, footer);
    document.getElementById("mPayCancel").addEventListener("click", UI.closeModal);
    document.getElementById("mPaySave").addEventListener("click", function () {
      Store.savePayment({
        id: existing ? existing.id : undefined,
        invoiceNo: existing ? existing.invoiceNo : undefined,
        patientId: document.getElementById("mPayPat").value,
        billDate: document.getElementById("mPayDate").value,
        description: document.getElementById("mPayDesc").value.trim(),
        amount: document.getElementById("mPayAmt").value,
        method: document.getElementById("mPayMethod").value,
        status: document.getElementById("mPayStatus").value
      });
      UI.closeModal();
      UI.showToast(isEdit ? "Bill updated." : "Bill created.");
      renderPayments(document.getElementById("mainContent"));
    });
  }

  UI.initShell(session, function (section) {
    currentSection = section;
    renderCurrentSection();
  });

  renderCurrentSection();
})();
