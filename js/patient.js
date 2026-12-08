/**
 * patient.js
 * Patient-only portal:
 * - Strictly filters all tables to the logged-in patient's `linkedId`.
 * - Dashboard with personal totals + upcoming token summary
 * - Printable Personal Health & Billing Report
 * - My Appointments & Tokens (Book/Add, Reschedule/Edit, Cancel/Delete, Search + double-booking block)
 * - My Medical History & Visits (Search + View)
 * - My Prescriptions (Search + View + Print)
 * - My Bills & Payments (Search + Pay pending bill + Print receipt)
 */

(async function () {
  "use strict";

  var session = await window.ClinicAuth.requireRole("patient");
  if (!session) return;

  var Store = window.ClinicStore;
  var UI = window.ClinicUI;
  var esc = UI.esc;

  var patientId = session.linkedId;
  var currentSection = "dashboard";
  var searchState = {
    appointments: "",
    history: "",
    prescriptions: "",
    payments: ""
  };

  function myAppointments() {
    return Store.getAll("appointments").filter(function (a) { return a.patientId === patientId; });
  }
  function myVisits() {
    return Store.getAll("visits").filter(function (v) { return v.patientId === patientId; });
  }
  function myPrescriptions() {
    return Store.getAll("prescriptions").filter(function (r) { return r.patientId === patientId; });
  }
  function myPayments() {
    return Store.getAll("payments").filter(function (p) { return p.patientId === patientId; });
  }

  function renderCurrentSection() {
    var container = document.getElementById("mainContent");
    if (currentSection === "dashboard") renderDashboard(container);
    else if (currentSection === "report") renderReport(container);
    else if (currentSection === "appointments") renderAppointments(container);
    else if (currentSection === "history") renderHistory(container);
    else if (currentSection === "prescriptions") renderPrescriptions(container);
    else if (currentSection === "payments") renderPayments(container);
  }

  /* --------------------------------------------------------------------------
     1. Patient Dashboard
     -------------------------------------------------------------------------- */
  function renderDashboard(container) {
    var apts = myAppointments();
    var activeApts = apts.filter(function (a) {
      return a.status !== "Cancelled" && a.status !== "Completed";
    });
    var visits = myVisits();
    var rxs = myPrescriptions();
    var bills = myPayments();
    var pendingTotal = bills
      .filter(function (b) { return b.status !== "Paid"; })
      .reduce(function (sum, b) { return sum + (parseFloat(b.amount) || 0); }, 0);

    var rows = activeApts
      .map(function (a) {
        return (
          "<tr>" +
          '<td><span class="token-chip">' + esc(a.tokenNumber) + "</span></td>" +
          "<td>" + esc(a.date) + "</td>" +
          "<td><strong>" + esc(a.timeSlot) + "</strong></td>" +
          "<td>" + esc(Store.findDoctorName(a.doctorId)) + "</td>" +
          "<td>" + UI.statusBadge(a.status) + "</td>" +
          "</tr>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="kpi-grid">' +
      '  <div class="kpi-card"><div class="kpi-label">Active Tokens</div><div class="kpi-value">' + activeApts.length + '</div><div class="kpi-sub">Total appointments: ' + apts.length + '</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label">Past Visits</div><div class="kpi-value">' + visits.length + '</div><div class="kpi-sub">Doctor consultations</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label">Prescriptions</div><div class="kpi-value">' + rxs.length + '</div><div class="kpi-sub">Available medicines</div></div>' +
      '  <div class="kpi-card"><div class="kpi-label">Balance Due</div><div class="kpi-value">' + UI.formatCurrency(pendingTotal) + '</div><div class="kpi-sub">Total invoices: ' + bills.length + '</div></div>' +
      "</div>" +
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h2 class="card-title">My Upcoming Appointments &amp; Tokens</h2>' +
      '    <button type="button" class="btn btn-primary btn-sm" id="patDashBookBtn">+ Book Appointment</button>' +
      "  </div>" +
      '  <div class="card-body">' +
      (activeApts.length
        ? '<div class="table-responsive"><table class="data-table"><thead><tr><th>Token</th><th>Date</th><th>Time Slot</th><th>Doctor</th><th>Status</th></tr></thead><tbody>' +
          rows +
          "</tbody></table></div>"
        : '<div class="empty-state">You have no upcoming appointments. Book one anytime!</div>') +
      "  </div>" +
      "</div>";

    document.getElementById("patDashBookBtn").addEventListener("click", function () {
      openPatientAppointmentModal(null);
    });
  }

  /* --------------------------------------------------------------------------
     2. Printable Personal Report
     -------------------------------------------------------------------------- */
  function renderReport(container) {
    var patient = Store.getById("patients", patientId) || { name: session.name, age: "-", gender: "-", bloodGroup: "-", allergies: "None" };
    var apts = myAppointments();
    var visits = myVisits();
    var bills = myPayments();

    container.innerHTML =
      '<div class="toolbar no-print">' +
      '  <p style="margin:0; color:var(--text-muted);">Personal medical &amp; billing report ready to print or save as PDF.</p>' +
      '  <button type="button" class="btn btn-primary" id="patPrintReportBtn">Print / Save PDF</button>' +
      "</div>" +
      '<div class="report-sheet">' +
      '  <div class="report-letterhead">' +
      "    <div><h2 style='margin:0; color:var(--olive-800);'>OliveCare Clinic — Patient Health &amp; Billing Report</h2><p style='margin:4px 0 0;'>Patient: " + esc(patient.name) + " (Blood: " + esc(patient.bloodGroup) + ", Allergies: " + esc(patient.allergies) + ")</p></div>" +
      "    <div style='text-align:right; font-size:0.88rem;'><strong>Generated:</strong><br />" + esc(new Date().toLocaleString()) + "</div>" +
      "  </div>" +
      '  <div class="kpi-grid">' +
      '    <div class="kpi-card"><div class="kpi-label">Appointments</div><div class="kpi-value">' + apts.length + "</div></div>" +
      '    <div class="kpi-card"><div class="kpi-label">Visits</div><div class="kpi-value">' + visits.length + "</div></div>" +
      '    <div class="kpi-card"><div class="kpi-label">Invoices</div><div class="kpi-value">' + bills.length + "</div></div>" +
      "  </div>" +
      '  <h3 style="color:var(--olive-800);">Visit Summary</h3>' +
      '  <div class="table-responsive"><table class="data-table"><thead><tr><th>Date</th><th>Doctor</th><th>Vitals</th><th>Diagnosis</th></tr></thead><tbody>' +
      (visits.length
        ? visits.map(function (v) { return "<tr><td>" + esc(v.visitDate) + "</td><td>" + esc(Store.findDoctorName(v.doctorId)) + "</td><td>" + esc(v.vitals) + "</td><td>" + esc(v.diagnosis) + "</td></tr>"; }).join("")
        : '<tr><td colspan="4">No visits recorded.</td></tr>') +
      "</tbody></table></div>" +
      '  <h3 style="color:var(--olive-800); margin-top:20px;">Billing Summary</h3>' +
      '  <div class="table-responsive"><table class="data-table"><thead><tr><th>Invoice</th><th>Date</th><th>Description</th><th>Amount</th><th>Status</th></tr></thead><tbody>' +
      (bills.length
        ? bills.map(function (b) { return "<tr><td>" + esc(b.invoiceNo) + "</td><td>" + esc(b.billDate) + "</td><td>" + esc(b.description) + "</td><td>" + UI.formatCurrency(b.amount) + "</td><td>" + esc(b.status) + "</td></tr>"; }).join("")
        : '<tr><td colspan="5">No bills recorded.</td></tr>') +
      "</tbody></table></div>" +
      "</div>";

    document.getElementById("patPrintReportBtn").addEventListener("click", function () {
      window.print();
    });
  }

  /* --------------------------------------------------------------------------
     3. My Appointments & Tokens (Book, Reschedule, Cancel, Search)
     -------------------------------------------------------------------------- */
  function renderAppointments(container) {
    var q = searchState.appointments.trim().toLowerCase();
    var list = myAppointments().filter(function (a) {
      if (!q) return true;
      return (
        String(a.tokenNumber).toLowerCase().includes(q) ||
        Store.findDoctorName(a.doctorId).toLowerCase().includes(q) ||
        String(a.date).includes(q) ||
        String(a.status).toLowerCase().includes(q)
      );
    });

    var rows = list
      .map(function (a) {
        return (
          "<tr>" +
          '<td><span class="token-chip">' + esc(a.tokenNumber) + "</span></td>" +
          "<td>" + esc(a.date) + "</td>" +
          "<td><strong>" + esc(a.timeSlot) + "</strong></td>" +
          "<td>" + esc(Store.findDoctorName(a.doctorId)) + "</td>" +
          "<td>" + esc(a.reason) + "</td>" +
          "<td>" + UI.statusBadge(a.status) + "</td>" +
          '<td><div class="action-btns">' +
          '<button class="btn btn-secondary btn-sm" data-edit-papt="' + esc(a.id) + '">Reschedule</button>' +
          '<button class="btn btn-danger btn-sm" data-del-papt="' + esc(a.id) + '">Cancel</button>' +
          "</div></td>" +
          "</tr>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h2 class="card-title">My Appointments &amp; Tokens</h2>' +
      '    <button type="button" class="btn btn-primary" id="patBookBtn">+ Book Appointment</button>' +
      "  </div>" +
      '  <div class="card-body">' +
      '    <div class="toolbar"><input type="text" id="pAptSearch" class="form-control" style="max-width:340px;" placeholder="Search token, doctor, date, status..." value="' + esc(searchState.appointments) + '" /></div>' +
      '    <div class="table-responsive"><table class="data-table"><thead><tr><th>Token</th><th>Date</th><th>Time Slot</th><th>Doctor</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="7" class="empty-state">No appointments found.</td></tr>') +
      "</tbody></table></div>" +
      "  </div>" +
      "</div>";

    document.getElementById("patBookBtn").addEventListener("click", function () {
      openPatientAppointmentModal(null);
    });
    document.getElementById("pAptSearch").addEventListener("input", function (e) {
      searchState.appointments = e.target.value;
      renderAppointments(container);
      document.getElementById("pAptSearch").focus();
    });
    container.querySelectorAll("[data-edit-papt]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openPatientAppointmentModal(Store.getById("appointments", btn.getAttribute("data-edit-papt")));
      });
    });
    container.querySelectorAll("[data-del-papt]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (confirm("Cancel this appointment? Its time slot will become available again.")) {
          Store.upsertRecord("appointments", { id: btn.getAttribute("data-del-papt"), status: "Cancelled" }, "apt");
          UI.showToast("Appointment cancelled.");
          renderAppointments(container);
        }
      });
    });
  }

  function openPatientAppointmentModal(existing) {
    var isEdit = !!existing;
    var doctors = Store.getAll("doctors").filter(function (d) { return d.status === "Active"; });
    var defaultDoc = existing ? existing.doctorId : doctors[0] ? doctors[0].id : "";
    var defaultDate = existing ? existing.date : Store.todayISO();

    var docOptions = doctors
      .map(function (d) {
        return '<option value="' + esc(d.id) + '"' + (defaultDoc === d.id ? " selected" : "") + ">" + esc(d.name) + " (" + esc(d.specialty) + " — " + UI.formatCurrency(d.fee) + ")</option>";
      })
      .join("");

    var body =
      '<div id="pAptErr" class="alert alert-error hidden"></div>' +
      '<div class="form-grid">' +
      '  <div class="form-group"><label class="form-label">Select Doctor</label><select id="pAptDoc" class="form-control">' + docOptions + "</select></div>" +
      '  <div class="form-group"><label class="form-label">Select Date</label><input type="date" id="pAptDate" class="form-control" value="' + esc(defaultDate) + '" /></div>' +
      '  <div class="form-group full-width"><label class="form-label">Select Available Time Slot (Booked slots cannot be selected)</label><div id="pSlotPicker"></div><input type="hidden" id="pAptSlot" value="' + esc(existing ? existing.timeSlot : "") + '" /></div>' +
      '  <div class="form-group full-width"><label class="form-label">Reason / Symptoms</label><input id="pAptReason" class="form-control" value="' + esc(existing ? existing.reason : "") + '" placeholder="Describe briefly why you want to visit" /></div>' +
      "</div>";

    var footer =
      '<button type="button" class="btn btn-secondary" id="pAptCancel">Close</button>' +
      '<button type="button" class="btn btn-primary" id="pAptSave">' + (isEdit ? "Save Changes" : "Confirm Booking") + "</button>";

    UI.openModal(isEdit ? "Reschedule Appointment (" + existing.tokenNumber + ")" : "Book Appointment", body, footer);

    var docSel = document.getElementById("pAptDoc");
    var dateIn = document.getElementById("pAptDate");
    var slotPicker = document.getElementById("pSlotPicker");
    var slotHidden = document.getElementById("pAptSlot");

    function refreshSlots() {
      UI.renderSlotPicker(slotPicker, slotHidden, docSel.value, dateIn.value, slotHidden.value, existing ? existing.id : null);
    }
    refreshSlots();
    docSel.addEventListener("change", refreshSlots);
    dateIn.addEventListener("change", refreshSlots);
    document.getElementById("pAptCancel").addEventListener("click", UI.closeModal);

    document.getElementById("pAptSave").addEventListener("click", function () {
      var errEl = document.getElementById("pAptErr");
      try {
        var saved = Store.saveAppointment({
          id: existing ? existing.id : undefined,
          tokenNumber: existing ? existing.tokenNumber : undefined,
          patientId: patientId,
          doctorId: docSel.value,
          date: dateIn.value,
          timeSlot: slotHidden.value,
          status: "Scheduled",
          reason: document.getElementById("pAptReason").value.trim() || "General consultation"
        });
        UI.closeModal();
        UI.showToast("Booked! Your queue token is " + saved.tokenNumber + ".");
        renderCurrentSection();
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove("hidden");
      }
    });
  }

  /* --------------------------------------------------------------------------
     4. My Medical History
     -------------------------------------------------------------------------- */
  function renderHistory(container) {
    var q = searchState.history.trim().toLowerCase();
    var visits = myVisits().filter(function (v) {
      if (!q) return true;
      return (
        Store.findDoctorName(v.doctorId).toLowerCase().includes(q) ||
        String(v.diagnosis).toLowerCase().includes(q) ||
        String(v.symptoms).toLowerCase().includes(q) ||
        String(v.visitDate).includes(q)
      );
    });

    var items = visits
      .map(function (v) {
        return (
          '<div class="timeline-item">' +
          "<strong>" + esc(v.visitDate) + " &mdash; " + esc(Store.findDoctorName(v.doctorId)) + "</strong>" +
          '<p style="margin:6px 0 4px;"><strong>Diagnosis:</strong> ' + esc(v.diagnosis) + "</p>" +
          '<p style="margin:0 0 4px;"><strong>Vitals:</strong> ' + esc(v.vitals) + "</p>" +
          '<p style="margin:0; font-size:0.88rem; color:var(--text-muted);"><strong>Notes:</strong> ' + esc(v.notes) + "</p>" +
          "</div>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="card">' +
      '  <div class="card-header"><h2 class="card-title">My Medical History &amp; Visits</h2></div>' +
      '  <div class="card-body">' +
      '    <div class="toolbar"><input type="text" id="pHistSearch" class="form-control" style="max-width:340px;" placeholder="Search doctor, diagnosis, symptoms, date..." value="' + esc(searchState.history) + '" /></div>' +
      '    <div class="timeline-list">' + (items || '<div class="empty-state">No visit history found.</div>') + "</div>" +
      "  </div>" +
      "</div>";

    document.getElementById("pHistSearch").addEventListener("input", function (e) {
      searchState.history = e.target.value;
      renderHistory(container);
      document.getElementById("pHistSearch").focus();
    });
  }

  /* --------------------------------------------------------------------------
     5. My Prescriptions (Search + Print)
     -------------------------------------------------------------------------- */
  function renderPrescriptions(container) {
    var q = searchState.prescriptions.trim().toLowerCase();
    var list = myPrescriptions().filter(function (r) {
      if (!q) return true;
      return (
        Store.findDoctorName(r.doctorId).toLowerCase().includes(q) ||
        String(r.medications).toLowerCase().includes(q) ||
        String(r.date).includes(q)
      );
    });

    var rows = list
      .map(function (r) {
        return (
          "<tr>" +
          "<td>" + esc(r.date) + "</td>" +
          "<td>" + esc(Store.findDoctorName(r.doctorId)) + "</td>" +
          "<td>" + esc(r.medications) + "</td>" +
          "<td>" + esc(r.duration) + "</td>" +
          "<td>" + esc(r.instructions) + "</td>" +
          '<td><button class="btn btn-outline btn-sm" data-print-prx="' + esc(r.id) + '">Print Rx</button></td>' +
          "</tr>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="card">' +
      '  <div class="card-header"><h2 class="card-title">My Prescriptions</h2></div>' +
      '  <div class="card-body">' +
      '    <div class="toolbar"><input type="text" id="pRxSearch" class="form-control" style="max-width:340px;" placeholder="Search doctor, medication, date..." value="' + esc(searchState.prescriptions) + '" /></div>' +
      '    <div class="table-responsive"><table class="data-table"><thead><tr><th>Date</th><th>Doctor</th><th>Medications</th><th>Duration</th><th>Instructions</th><th>Action</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" class="empty-state">No prescriptions found.</td></tr>') +
      "</tbody></table></div>" +
      "  </div>" +
      "</div>";

    document.getElementById("pRxSearch").addEventListener("input", function (e) {
      searchState.prescriptions = e.target.value;
      renderPrescriptions(container);
      document.getElementById("pRxSearch").focus();
    });
    container.querySelectorAll("[data-print-prx]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var rx = Store.getById("prescriptions", btn.getAttribute("data-print-prx"));
        if (!rx) return;
        container.innerHTML =
          '<div class="toolbar no-print">' +
          '  <button type="button" class="btn btn-secondary" id="pRxBack">&larr; Back</button>' +
          '  <button type="button" class="btn btn-primary" id="pRxPrintBtn">Print Prescription</button>' +
          "</div>" +
          '<div class="report-sheet">' +
          '  <div class="report-letterhead"><div><h2 style="margin:0; color:var(--olive-800);">OliveCare Clinic — Prescription</h2><p style="margin:4px 0 0;">Doctor: ' + esc(Store.findDoctorName(rx.doctorId)) + '</p></div><div><strong>Date:</strong> ' + esc(rx.date) + "</div></div>" +
          "  <p><strong>Patient:</strong> " + esc(session.name) + "</p>" +
          '  <div class="timeline-item" style="margin:14px 0;"><strong>Medications:</strong><p style="margin:8px 0 0;">' + esc(rx.medications) + "</p></div>" +
          "  <p><strong>Duration:</strong> " + esc(rx.duration) + "</p>" +
          "  <p><strong>Instructions:</strong> " + esc(rx.instructions) + "</p>" +
          "</div>";
        document.getElementById("pRxBack").addEventListener("click", function () { renderPrescriptions(container); });
        document.getElementById("pRxPrintBtn").addEventListener("click", function () { window.print(); });
      });
    });
  }

  /* --------------------------------------------------------------------------
     6. My Bills & Payments (Search + Pay + Print Receipt)
     -------------------------------------------------------------------------- */
  function renderPayments(container) {
    var q = searchState.payments.trim().toLowerCase();
    var list = myPayments().filter(function (p) {
      if (!q) return true;
      return (
        String(p.invoiceNo).toLowerCase().includes(q) ||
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
          "<td>" + esc(p.description) + "</td>" +
          "<td><strong>" + UI.formatCurrency(p.amount) + "</strong></td>" +
          "<td>" + esc(p.method) + "</td>" +
          "<td>" + UI.statusBadge(p.status) + "</td>" +
          '<td><div class="action-btns">' +
          (p.status !== "Paid" ? '<button class="btn btn-primary btn-sm" data-pay-bill="' + esc(p.id) + '">Pay Now</button>' : "") +
          '<button class="btn btn-outline btn-sm" data-print-bill="' + esc(p.id) + '">Receipt</button>' +
          "</div></td>" +
          "</tr>"
        );
      })
      .join("");

    container.innerHTML =
      '<div class="card">' +
      '  <div class="card-header"><h2 class="card-title">My Bills &amp; Payments</h2></div>' +
      '  <div class="card-body">' +
      '    <div class="toolbar"><input type="text" id="pPaySearch" class="form-control" style="max-width:340px;" placeholder="Search invoice #, description, status..." value="' + esc(searchState.payments) + '" /></div>' +
      '    <div class="table-responsive"><table class="data-table"><thead><tr><th>Invoice</th><th>Date</th><th>Description</th><th>Amount</th><th>Method</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="7" class="empty-state">No bills found.</td></tr>') +
      "</tbody></table></div>" +
      "  </div>" +
      "</div>";

    document.getElementById("pPaySearch").addEventListener("input", function (e) {
      searchState.payments = e.target.value;
      renderPayments(container);
      document.getElementById("pPaySearch").focus();
    });
    container.querySelectorAll("[data-pay-bill]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var bill = Store.getById("payments", btn.getAttribute("data-pay-bill"));
        if (!bill) return;
        Store.upsertRecord("payments", { id: bill.id, status: "Paid", method: "Online" }, "pay");
        UI.showToast("Payment completed for " + bill.invoiceNo + ".");
        renderPayments(container);
      });
    });
    container.querySelectorAll("[data-print-bill]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var bill = Store.getById("payments", btn.getAttribute("data-print-bill"));
        if (!bill) return;
        container.innerHTML =
          '<div class="toolbar no-print"><button type="button" class="btn btn-secondary" id="pBillBack">&larr; Back</button><button type="button" class="btn btn-primary" id="pBillPrint">Print Receipt</button></div>' +
          '<div class="report-sheet">' +
          '  <div class="report-letterhead"><div><h2 style="margin:0; color:var(--olive-800);">OliveCare Clinic — Payment Receipt</h2><p style="margin:4px 0 0;">Invoice: ' + esc(bill.invoiceNo) + '</p></div><div><strong>Date:</strong> ' + esc(bill.billDate) + "</div></div>" +
          "  <p><strong>Patient:</strong> " + esc(session.name) + "</p>" +
          "  <p><strong>Description:</strong> " + esc(bill.description) + "</p>" +
          "  <p><strong>Amount:</strong> " + UI.formatCurrency(bill.amount) + "</p>" +
          "  <p><strong>Method:</strong> " + esc(bill.method) + " | <strong>Status:</strong> " + esc(bill.status) + "</p>" +
          "</div>";
        document.getElementById("pBillBack").addEventListener("click", function () { renderPayments(container); });
        document.getElementById("pBillPrint").addEventListener("click", function () { window.print(); });
      });
    });
  }

  UI.initShell(session, function (section) {
    currentSection = section;
    renderCurrentSection();
  });

  renderCurrentSection();
})();
