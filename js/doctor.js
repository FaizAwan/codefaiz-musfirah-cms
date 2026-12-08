/**
 * doctor.js
 * Doctor-only workspace:
 * - Dashboard with totals + today's token queue
 * - Printable Clinical Report
 * - My Appointments & Tokens (Add follow-up, Edit, Delete, Search + double-booking block)
 * - Patient History & Visits (Add, Edit, Delete, Search + Patient Timeline)
 * - Prescriptions (Add, Edit, Delete, Search, Print Rx)
 */

(async function () {
  "use strict";

  var session = await window.ClinicAuth.requireRole("doctor");
  if (!session) return;

  var Store = window.ClinicStore;
  var UI = window.ClinicUI;
  var esc = UI.esc;

  var doctorId = session.linkedId || "doc-1";
  var currentSection = "dashboard";
  var searchState = {
    appointments: "",
    visits: "",
    prescriptions: ""
  };

  function getMyAppointments() {
    return Store.getAll("appointments").filter(function (a) {
      return a.doctorId === doctorId;
    });
  }

  function getMyVisits() {
    return Store.getAll("visits").filter(function (v) {
      return v.doctorId === doctorId;
    });
  }

  function getMyPrescriptions() {
    return Store.getAll("prescriptions").filter(function (r) {
      return r.doctorId === doctorId;
    });
  }

  function renderCurrentSection() {
    var container = document.getElementById("mainContent");
    if (currentSection === "dashboard") renderDashboard(container);
    else if (currentSection === "report") renderReport(container);
    else if (currentSection === "appointments") renderAppointments(container);
    else if (currentSection === "visits") renderVisits(container);
    else if (currentSection === "prescriptions") renderPrescriptions(container);
  }

  /* --------------------------------------------------------------------------
     1. Doctor Dashboard
     -------------------------------------------------------------------------- */
  function renderDashboard(container) {
    var today = Store.todayISO();
    var myApts = getMyAppointments();
    var todayQueue = myApts.filter(function (a) {
      return a.date === today && a.status !== "Cancelled";
    });
    var myVisits = getMyVisits();
    var myRxs = getMyPrescriptions();

    var rows = todayQueue
      .map(function (a) {
        return (
          "<tr>" +
          '<td><span class="token-chip">' + esc(a.tokenNumber) + "</span></td>" +
          "<td><strong>" + esc(a.timeSlot) + "</strong></td>" +
          "<td>" + esc(Store.findPatientName(a.patientId)) + "</td>" +
          "<td>" + esc(a.reason) + "</td>" +
          "<td>" + UI.statusBadge(a.status) + "</td>" +
          '<td><div class="action-btns">' +
          '<button class="btn btn-outline btn-sm" data-consult-apt="' + esc(a.id) + '">Record Visit</button>' +
          '<button class="btn btn-secondary btn-sm" data-complete-apt="' + esc(a.id) + '">Complete</button>' +
          "</div></td>" +
          "</tr>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="kpi-grid">' +
      '  <div class="kpi-card"><div class="kpi-label">Today\'s Queue</div><div class="kpi-value">' + todayQueue.length + '</div><div class="kpi-sub">Active tokens today</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label">My Appointments</div><div class="kpi-value">' + myApts.length + '</div><div class="kpi-sub">Total scheduled</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label">Patient Visits</div><div class="kpi-value">' + myVisits.length + '</div><div class="kpi-sub">Consultations logged</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label">Prescriptions</div><div class="kpi-value">' + myRxs.length + '</div><div class="kpi-sub">Issued by you</div></div>' +
      "</div>" +
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h2 class="card-title">Today\'s Patient Token Queue (' + esc(today) + ")</h2>" +
      '    <button type="button" class="btn btn-primary btn-sm" id="docQuickRxBtn">+ Write Prescription</button>' +
      "  </div>" +
      '  <div class="card-body">' +
      (todayQueue.length
        ? '<div class="table-responsive"><table class="data-table"><thead><tr><th>Token</th><th>Slot</th><th>Patient</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
          rows +
          "</tbody></table></div>"
        : '<div class="empty-state">No appointments in your queue for today.</div>') +
      "  </div>" +
      "</div>";

    document.getElementById("docQuickRxBtn").addEventListener("click", function () {
      openPrescriptionModal(null);
    });
    container.querySelectorAll("[data-consult-apt]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var apt = Store.getById("appointments", btn.getAttribute("data-consult-apt"));
        if (!apt) return;
        Store.upsertRecord("appointments", { id: apt.id, status: "In-Progress" }, "apt");
        openVisitModal({ patientId: apt.patientId, appointmentId: apt.id, visitDate: Store.todayISO(), vitals: "", symptoms: apt.reason, diagnosis: "", notes: "" }, false);
      });
    });
    container.querySelectorAll("[data-complete-apt]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-complete-apt");
        Store.upsertRecord("appointments", { id: id, status: "Completed" }, "apt");
        UI.showToast("Appointment marked Completed.");
        renderDashboard(container);
      });
    });
  }

  /* --------------------------------------------------------------------------
     2. Printable Clinical Report
     -------------------------------------------------------------------------- */
  function renderReport(container) {
    var myApts = getMyAppointments();
    var myVisits = getMyVisits();
    var myRxs = getMyPrescriptions();

    var visitRows = myVisits
      .map(function (v) {
        return (
          "<tr>" +
          "<td>" + esc(v.visitDate) + "</td>" +
          "<td>" + esc(Store.findPatientName(v.patientId)) + "</td>" +
          "<td>" + esc(v.vitals) + "</td>" +
          "<td>" + esc(v.diagnosis) + "</td>" +
          "</tr>"
        );
      })
      .join("");

    var rxRows = myRxs
      .map(function (r) {
        return (
          "<tr>" +
          "<td>" + esc(r.date) + "</td>" +
          "<td>" + esc(Store.findPatientName(r.patientId)) + "</td>" +
          "<td>" + esc(r.medications) + "</td>" +
          "<td>" + esc(r.duration) + "</td>" +
          "</tr>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="toolbar no-print">' +
      '  <p style="margin:0; color:var(--text-muted);">Clinical activity summary ready to print or save as PDF.</p>' +
      '  <button type="button" class="btn btn-primary" id="docPrintReportBtn">Print / Save PDF</button>' +
      "</div>" +
      '<div class="report-sheet">' +
      '  <div class="report-letterhead">' +
      "    <div>" +
      '      <h2 style="margin:0; color:var(--olive-800);">OliveCare Clinic — Doctor Clinical Report</h2>' +
      '      <p style="margin:4px 0 0; color:var(--text-muted);">Physician: ' + esc(session.name) + "</p>" +
      "    </div>" +
      '    <div style="text-align:right; font-size:0.88rem; color:var(--text-muted);"><strong>Printed:</strong><br />' + esc(new Date().toLocaleString()) + "</div>" +
      "  </div>" +
      '  <div class="kpi-grid">' +
      '    <div class="kpi-card"><div class="kpi-label">Appointments</div><div class="kpi-value">' + myApts.length + "</div></div>" +
      '    <div class="kpi-card"><div class="kpi-label">Visits</div><div class="kpi-value">' + myVisits.length + "</div></div>" +
      '    <div class="kpi-card"><div class="kpi-label">Prescriptions</div><div class="kpi-value">' + myRxs.length + "</div></div>" +
      "  </div>" +
      '  <h3 style="color:var(--olive-800);">Clinical Visits</h3>' +
      '  <div class="table-responsive"><table class="data-table"><thead><tr><th>Date</th><th>Patient</th><th>Vitals</th><th>Diagnosis</th></tr></thead><tbody>' +
      (visitRows || '<tr><td colspan="4">No visits logged.</td></tr>') +
      "</tbody></table></div>" +
      '  <h3 style="color:var(--olive-800); margin-top:22px;">Prescriptions Issued</h3>' +
      '  <div class="table-responsive"><table class="data-table"><thead><tr><th>Date</th><th>Patient</th><th>Medications</th><th>Duration</th></tr></thead><tbody>' +
      (rxRows || '<tr><td colspan="4">No prescriptions issued.</td></tr>') +
      "</tbody></table></div>" +
      "</div>";

    document.getElementById("docPrintReportBtn").addEventListener("click", function () {
      window.print();
    });
  }

  /* --------------------------------------------------------------------------
     3. Doctor's Appointments & Tokens (Add follow-up, Edit, Delete, Search)
     -------------------------------------------------------------------------- */
  function renderAppointments(container) {
    var q = searchState.appointments.trim().toLowerCase();
    var list = getMyAppointments().filter(function (a) {
      if (!q) return true;
      return (
        String(a.tokenNumber).toLowerCase().includes(q) ||
        Store.findPatientName(a.patientId).toLowerCase().includes(q) ||
        String(a.status).toLowerCase().includes(q) ||
        String(a.date).includes(q)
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
          "<td>" + esc(a.reason) + "</td>" +
          "<td>" + UI.statusBadge(a.status) + "</td>" +
          '<td><div class="action-btns">' +
          '<button class="btn btn-secondary btn-sm" data-edit-dapt="' + esc(a.id) + '">Edit</button>' +
          '<button class="btn btn-danger btn-sm" data-del-dapt="' + esc(a.id) + '">Delete</button>' +
          "</div></td>" +
          "</tr>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h2 class="card-title">My Appointments &amp; Tokens</h2>' +
      '    <button type="button" class="btn btn-primary" id="addFollowupBtn">+ Schedule Follow-up</button>' +
      "  </div>" +
      '  <div class="card-body">' +
      '    <div class="toolbar"><input type="text" id="dAptSearch" class="form-control" style="max-width:340px;" placeholder="Search token, patient, date, status..." value="' + esc(searchState.appointments) + '" /></div>' +
      '    <div class="table-responsive"><table class="data-table"><thead><tr><th>Token</th><th>Date</th><th>Time Slot</th><th>Patient</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="7" class="empty-state">No appointments found.</td></tr>') +
      "</tbody></table></div>" +
      "  </div>" +
      "</div>";

    document.getElementById("addFollowupBtn").addEventListener("click", function () {
      openDocAppointmentModal(null);
    });
    document.getElementById("dAptSearch").addEventListener("input", function (e) {
      searchState.appointments = e.target.value;
      renderAppointments(container);
      document.getElementById("dAptSearch").focus();
    });
    container.querySelectorAll("[data-edit-dapt]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openDocAppointmentModal(Store.getById("appointments", btn.getAttribute("data-edit-dapt")));
      });
    });
    container.querySelectorAll("[data-del-dapt]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (confirm("Delete this appointment?")) {
          Store.deleteRecord("appointments", btn.getAttribute("data-del-dapt"));
          UI.showToast("Appointment deleted.");
          renderAppointments(container);
        }
      });
    });
  }

  function openDocAppointmentModal(existing) {
    var isEdit = !!existing;
    var patients = Store.getAll("patients");
    var patOptions = patients
      .map(function (p) {
        return '<option value="' + esc(p.id) + '"' + (existing && existing.patientId === p.id ? " selected" : "") + ">" + esc(p.name) + "</option>";
      })
      .join("");

    var defaultDate = existing ? existing.date : Store.todayISO();
    var body =
      '<div id="dAptErr" class="alert alert-error hidden"></div>' +
      '<div class="form-grid">' +
      '  <div class="form-group"><label class="form-label">Patient</label><select id="dAptPat" class="form-control">' + patOptions + "</select></div>" +
      '  <div class="form-group"><label class="form-label">Date</label><input type="date" id="dAptDate" class="form-control" value="' + esc(defaultDate) + '" /></div>' +
      '  <div class="form-group"><label class="form-label">Status</label><select id="dAptStatus" class="form-control">' +
      ["Scheduled", "Checked-In", "In-Progress", "Completed", "Cancelled"]
        .map(function (s) { return '<option value="' + s + '"' + (existing && existing.status === s ? " selected" : "") + ">" + s + "</option>"; })
        .join("") +
      "</select></div>" +
      '  <div class="form-group"><label class="form-label">Reason</label><input id="dAptReason" class="form-control" value="' + esc(existing ? existing.reason : "Follow-up consultation") + '" /></div>' +
      '  <div class="form-group full-width"><label class="form-label">Available Time Slots (Same slot cannot be booked twice)</label><div id="dSlotPicker"></div><input type="hidden" id="dAptSlot" value="' + esc(existing ? existing.timeSlot : "") + '" /></div>' +
      "</div>";

    var footer =
      '<button type="button" class="btn btn-secondary" id="dAptCancel">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="dAptSave">' + (isEdit ? "Update" : "Book Follow-up") + "</button>";

    UI.openModal(isEdit ? "Edit Appointment (" + existing.tokenNumber + ")" : "Schedule Follow-up", body, footer);

    var dateInput = document.getElementById("dAptDate");
    var slotPicker = document.getElementById("dSlotPicker");
    var slotHidden = document.getElementById("dAptSlot");

    function refreshSlots() {
      UI.renderSlotPicker(slotPicker, slotHidden, doctorId, dateInput.value, slotHidden.value, existing ? existing.id : null);
    }
    refreshSlots();
    dateInput.addEventListener("change", refreshSlots);
    document.getElementById("dAptCancel").addEventListener("click", UI.closeModal);
    document.getElementById("dAptSave").addEventListener("click", function () {
      var errEl = document.getElementById("dAptErr");
      try {
        var saved = Store.saveAppointment({
          id: existing ? existing.id : undefined,
          tokenNumber: existing ? existing.tokenNumber : undefined,
          patientId: document.getElementById("dAptPat").value,
          doctorId: doctorId,
          date: dateInput.value,
          timeSlot: slotHidden.value,
          status: document.getElementById("dAptStatus").value,
          reason: document.getElementById("dAptReason").value.trim()
        });
        UI.closeModal();
        UI.showToast("Saved appointment " + saved.tokenNumber + ".");
        renderCurrentSection();
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove("hidden");
      }
    });
  }

  /* --------------------------------------------------------------------------
     4. Patient History & Visits (Add, Edit, Delete, Search + Timeline)
     -------------------------------------------------------------------------- */
  function renderVisits(container) {
    var q = searchState.visits.trim().toLowerCase();
    var list = Store.getAll("visits").filter(function (v) {
      if (!q) return true;
      return (
        Store.findPatientName(v.patientId).toLowerCase().includes(q) ||
        String(v.diagnosis).toLowerCase().includes(q) ||
        String(v.symptoms).toLowerCase().includes(q) ||
        String(v.visitDate).includes(q)
      );
    });

    var rows = list
      .map(function (v) {
        return (
          "<tr>" +
          "<td>" + esc(v.visitDate) + "</td>" +
          "<td><strong>" + esc(Store.findPatientName(v.patientId)) + "</strong></td>" +
          "<td>" + esc(Store.findDoctorName(v.doctorId)) + "</td>" +
          "<td>" + esc(v.vitals) + "</td>" +
          "<td>" + esc(v.diagnosis) + "</td>" +
          '<td><div class="action-btns">' +
          '<button class="btn btn-outline btn-sm" data-view-hist="' + esc(v.patientId) + '">History</button>' +
          '<button class="btn btn-secondary btn-sm" data-edit-vis="' + esc(v.id) + '">Edit</button>' +
          '<button class="btn btn-danger btn-sm" data-del-vis="' + esc(v.id) + '">Delete</button>' +
          "</div></td>" +
          "</tr>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h2 class="card-title">Patient History &amp; Clinical Visits</h2>' +
      '    <button type="button" class="btn btn-primary" id="addVisitBtn">+ Add Visit Record</button>' +
      "  </div>" +
      '  <div class="card-body">' +
      '    <div class="toolbar"><input type="text" id="visitSearchInput" class="form-control" style="max-width:360px;" placeholder="Search patient, symptoms, diagnosis, date..." value="' + esc(searchState.visits) + '" /></div>' +
      '    <div class="table-responsive"><table class="data-table"><thead><tr><th>Date</th><th>Patient</th><th>Doctor</th><th>Vitals</th><th>Diagnosis</th><th>Actions</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" class="empty-state">No visit records found.</td></tr>') +
      "</tbody></table></div>" +
      "  </div>" +
      "</div>";

    document.getElementById("addVisitBtn").addEventListener("click", function () {
      openVisitModal(null, false);
    });
    document.getElementById("visitSearchInput").addEventListener("input", function (e) {
      searchState.visits = e.target.value;
      renderVisits(container);
      document.getElementById("visitSearchInput").focus();
    });
    container.querySelectorAll("[data-view-hist]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openPatientTimelineModal(btn.getAttribute("data-view-hist"));
      });
    });
    container.querySelectorAll("[data-edit-vis]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openVisitModal(Store.getById("visits", btn.getAttribute("data-edit-vis")), true);
      });
    });
    container.querySelectorAll("[data-del-vis]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (confirm("Delete this visit record?")) {
          Store.deleteRecord("visits", btn.getAttribute("data-del-vis"));
          UI.showToast("Visit record deleted.");
          renderVisits(container);
        }
      });
    });
  }

  function openPatientTimelineModal(patientId) {
    var patient = Store.getById("patients", patientId);
    if (!patient) return;
    var visits = Store.getAll("visits").filter(function (v) { return v.patientId === patientId; });
    var rxs = Store.getAll("prescriptions").filter(function (r) { return r.patientId === patientId; });

    var html =
      '<div class="alert alert-info"><strong>' + esc(patient.name) + "</strong> &bull; Age " + esc(patient.age) +
      " &bull; Blood: " + esc(patient.bloodGroup) + " &bull; Allergies: <strong>" + esc(patient.allergies) + "</strong></div>" +
      "<h4>Visits (" + visits.length + ")</h4>" +
      '<div class="timeline-list">' +
      (visits.length
        ? visits
            .map(function (v) {
              return (
                '<div class="timeline-item"><strong>' + esc(v.visitDate) + "</strong> — " + esc(v.diagnosis) +
                "<br /><small>Vitals: " + esc(v.vitals) + " | Notes: " + esc(v.notes) + "</small></div>"
              );
            })
            .join("")
        : "<p>No prior visits.</p>") +
      "</div><h4 style='margin-top:16px;'>Prescriptions (" + rxs.length + ")</h4><div class='timeline-list'>" +
      (rxs.length
        ? rxs
            .map(function (r) {
              return '<div class="timeline-item"><strong>' + esc(r.date) + "</strong> — " + esc(r.medications) + "<br /><small>" + esc(r.instructions) + "</small></div>";
            })
            .join("")
        : "<p>No prescriptions.</p>") +
      "</div>";

    UI.openModal("Medical History — " + patient.name, html, '<button type="button" class="btn btn-primary" id="closeHistBtn">Close</button>');
    document.getElementById("closeHistBtn").addEventListener("click", UI.closeModal);
  }

  function openVisitModal(existing, isEdit) {
    var v = existing || { patientId: "", visitDate: Store.todayISO(), vitals: "", symptoms: "", diagnosis: "", notes: "" };
    var patients = Store.getAll("patients");
    var patOptions = patients
      .map(function (p) {
        return '<option value="' + esc(p.id) + '"' + (v.patientId === p.id ? " selected" : "") + ">" + esc(p.name) + "</option>";
      })
      .join("");

    var body =
      '<div class="form-grid">' +
      '  <div class="form-group"><label class="form-label">Patient</label><select id="mVisPat" class="form-control">' + patOptions + "</select></div>" +
      '  <div class="form-group"><label class="form-label">Visit Date</label><input type="date" id="mVisDate" class="form-control" value="' + esc(v.visitDate) + '" /></div>' +
      '  <div class="form-group full-width"><label class="form-label">Vitals</label><input id="mVisVitals" class="form-control" value="' + esc(v.vitals) + '" placeholder="e.g. BP 120/80, Temp 98.6 F, HR 74 bpm" /></div>' +
      '  <div class="form-group full-width"><label class="form-label">Symptoms</label><textarea id="mVisSymp" class="form-control" rows="2">' + esc(v.symptoms) + "</textarea></div>" +
      '  <div class="form-group full-width"><label class="form-label">Diagnosis</label><input id="mVisDiag" class="form-control" value="' + esc(v.diagnosis) + '" placeholder="Primary diagnosis" required /></div>' +
      '  <div class="form-group full-width"><label class="form-label">Clinical Notes</label><textarea id="mVisNotes" class="form-control" rows="2">' + esc(v.notes) + "</textarea></div>" +
      "</div>";

    var footer =
      '<button type="button" class="btn btn-secondary" id="mVisCancel">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="mVisSave">' + (isEdit ? "Update Visit" : "Save Visit") + "</button>";

    UI.openModal(isEdit ? "Edit Visit Record" : "Log Clinical Visit", body, footer);
    document.getElementById("mVisCancel").addEventListener("click", UI.closeModal);
    document.getElementById("mVisSave").addEventListener("click", function () {
      var diag = document.getElementById("mVisDiag").value.trim();
      if (!diag) {
        UI.showToast("Diagnosis is required.", true);
        return;
      }
      Store.upsertRecord(
        "visits",
        {
          id: isEdit && existing ? existing.id : undefined,
          appointmentId: existing && existing.appointmentId ? existing.appointmentId : "",
          patientId: document.getElementById("mVisPat").value,
          doctorId: doctorId,
          visitDate: document.getElementById("mVisDate").value,
          vitals: document.getElementById("mVisVitals").value.trim(),
          symptoms: document.getElementById("mVisSymp").value.trim(),
          diagnosis: diag,
          notes: document.getElementById("mVisNotes").value.trim()
        },
        "vis"
      );
      UI.closeModal();
      UI.showToast(isEdit ? "Visit updated." : "Visit logged.");
      renderCurrentSection();
    });
  }

  /* --------------------------------------------------------------------------
     5. Prescriptions (Add, Edit, Delete, Search, Print)
     -------------------------------------------------------------------------- */
  function renderPrescriptions(container) {
    var q = searchState.prescriptions.trim().toLowerCase();
    var list = Store.getAll("prescriptions").filter(function (r) {
      if (!q) return true;
      return (
        Store.findPatientName(r.patientId).toLowerCase().includes(q) ||
        String(r.medications).toLowerCase().includes(q) ||
        String(r.date).includes(q)
      );
    });

    var rows = list
      .map(function (r) {
        return (
          "<tr>" +
          "<td>" + esc(r.date) + "</td>" +
          "<td><strong>" + esc(Store.findPatientName(r.patientId)) + "</strong></td>" +
          "<td>" + esc(r.medications) + "</td>" +
          "<td>" + esc(r.duration) + "</td>" +
          "<td>" + esc(r.instructions) + "</td>" +
          '<td><div class="action-btns">' +
          '<button class="btn btn-outline btn-sm" data-print-rx="' + esc(r.id) + '">Print</button>' +
          '<button class="btn btn-secondary btn-sm" data-edit-rx="' + esc(r.id) + '">Edit</button>' +
          '<button class="btn btn-danger btn-sm" data-del-rx="' + esc(r.id) + '">Delete</button>' +
          "</div></td>" +
          "</tr>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h2 class="card-title">Prescriptions</h2>' +
      '    <button type="button" class="btn btn-primary" id="addRxBtn">+ Write Prescription</button>' +
      "  </div>" +
      '  <div class="card-body">' +
      '    <div class="toolbar"><input type="text" id="rxSearchInput" class="form-control" style="max-width:340px;" placeholder="Search patient, medicine, date..." value="' + esc(searchState.prescriptions) + '" /></div>' +
      '    <div class="table-responsive"><table class="data-table"><thead><tr><th>Date</th><th>Patient</th><th>Medications</th><th>Duration</th><th>Instructions</th><th>Actions</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" class="empty-state">No prescriptions found.</td></tr>') +
      "</tbody></table></div>" +
      "  </div>" +
      "</div>";

    document.getElementById("addRxBtn").addEventListener("click", function () {
      openPrescriptionModal(null);
    });
    document.getElementById("rxSearchInput").addEventListener("input", function (e) {
      searchState.prescriptions = e.target.value;
      renderPrescriptions(container);
      document.getElementById("rxSearchInput").focus();
    });
    container.querySelectorAll("[data-edit-rx]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openPrescriptionModal(Store.getById("prescriptions", btn.getAttribute("data-edit-rx")));
      });
    });
    container.querySelectorAll("[data-del-rx]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (confirm("Delete this prescription?")) {
          Store.deleteRecord("prescriptions", btn.getAttribute("data-del-rx"));
          UI.showToast("Prescription deleted.");
          renderPrescriptions(container);
        }
      });
    });
    container.querySelectorAll("[data-print-rx]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        renderSingleRxPrintView(container, Store.getById("prescriptions", btn.getAttribute("data-print-rx")));
      });
    });
  }

  function renderSingleRxPrintView(container, rx) {
    if (!rx) return;
    container.innerHTML =
      '<div class="toolbar no-print">' +
      '  <button type="button" class="btn btn-secondary" id="backFromRxBtn">&larr; Back to Prescriptions</button>' +
      '  <button type="button" class="btn btn-primary" id="printNowRxBtn">Print Prescription</button>' +
      "</div>" +
      '<div class="report-sheet">' +
      '  <div class="report-letterhead">' +
      "    <div><h2 style='margin:0; color:var(--olive-800);'>OliveCare Clinic — Medical Prescription (Rx)</h2><p style='margin:4px 0 0;'>Prescribed by: " + esc(Store.findDoctorName(rx.doctorId)) + "</p></div>" +
      "    <div><strong>Date:</strong> " + esc(rx.date) + "</div>" +
      "  </div>" +
      '  <p><strong>Patient:</strong> ' + esc(Store.findPatientName(rx.patientId)) + "</p>" +
      '  <div class="timeline-item" style="margin:16px 0;"><strong>Medications &amp; Dosage:</strong><p style="margin:8px 0 0; font-size:1.05rem;">' + esc(rx.medications) + "</p></div>" +
      "  <p><strong>Duration:</strong> " + esc(rx.duration) + "</p>" +
      "  <p><strong>Instructions:</strong> " + esc(rx.instructions) + "</p>" +
      "</div>";

    document.getElementById("backFromRxBtn").addEventListener("click", function () {
      renderPrescriptions(container);
    });
    document.getElementById("printNowRxBtn").addEventListener("click", function () {
      window.print();
    });
  }

  function openPrescriptionModal(existing) {
    var isEdit = !!existing;
    var r = existing || { patientId: "", date: Store.todayISO(), medications: "", duration: "5 Days", instructions: "" };
    var patients = Store.getAll("patients");
    var patOptions = patients
      .map(function (p) {
        return '<option value="' + esc(p.id) + '"' + (r.patientId === p.id ? " selected" : "") + ">" + esc(p.name) + "</option>";
      })
      .join("");

    var body =
      '<div class="form-grid">' +
      '  <div class="form-group"><label class="form-label">Patient</label><select id="mRxPat" class="form-control">' + patOptions + "</select></div>" +
      '  <div class="form-group"><label class="form-label">Date</label><input type="date" id="mRxDate" class="form-control" value="' + esc(r.date) + '" /></div>' +
      '  <div class="form-group full-width"><label class="form-label">Medications &amp; Dosage</label><textarea id="mRxMeds" class="form-control" rows="3" placeholder="e.g. Amoxicillin 500mg — 1 cap 3x daily">' + esc(r.medications) + "</textarea></div>" +
      '  <div class="form-group"><label class="form-label">Duration</label><input id="mRxDur" class="form-control" value="' + esc(r.duration) + '" /></div>' +
      '  <div class="form-group"><label class="form-label">Instructions</label><input id="mRxInst" class="form-control" value="' + esc(r.instructions) + '" placeholder="Take after meals" /></div>' +
      "</div>";

    var footer =
      '<button type="button" class="btn btn-secondary" id="mRxCancel">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="mRxSave">' + (isEdit ? "Update Rx" : "Save Rx") + "</button>";

    UI.openModal(isEdit ? "Edit Prescription" : "Write New Prescription", body, footer);
    document.getElementById("mRxCancel").addEventListener("click", UI.closeModal);
    document.getElementById("mRxSave").addEventListener("click", function () {
      var meds = document.getElementById("mRxMeds").value.trim();
      if (!meds) {
        UI.showToast("Please enter medication details.", true);
        return;
      }
      Store.upsertRecord(
        "prescriptions",
        {
          id: existing ? existing.id : undefined,
          visitId: existing ? existing.visitId : "",
          patientId: document.getElementById("mRxPat").value,
          doctorId: doctorId,
          date: document.getElementById("mRxDate").value,
          medications: meds,
          duration: document.getElementById("mRxDur").value.trim(),
          instructions: document.getElementById("mRxInst").value.trim()
        },
        "rx"
      );
      UI.closeModal();
      UI.showToast(isEdit ? "Prescription updated." : "Prescription saved.");
      renderCurrentSection();
    });
  }

  UI.initShell(session, function (section) {
    currentSection = section;
    renderCurrentSection();
  });

  renderCurrentSection();
})();
