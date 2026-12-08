/**
 * ui.js
 * Shared UI helpers for navigation, mobile drawer, modals, toasts,
 * conflict-free time slot picker, and print triggers.
 */

(function (global) {
  "use strict";

  function esc(val) {
    return global.ClinicCrypto.escapeHtml(val);
  }

  function formatCurrency(amount) {
    var num = parseFloat(amount) || 0;
    return "$" + num.toFixed(2);
  }

  function statusBadge(status) {
    var s = String(status || "");
    var cls = "badge-olive";
    if (s === "Paid" || s === "Completed" || s === "Active") cls = "badge-success";
    else if (s === "Pending" || s === "Checked-In" || s === "Partial") cls = "badge-warning";
    else if (s === "Cancelled" || s === "Inactive") cls = "badge-danger";
    else if (s === "Scheduled" || s === "In-Progress") cls = "badge-info";
    return '<span class="badge ' + cls + '">' + esc(s) + "</span>";
  }

  function showToast(message, isError) {
    var container = document.getElementById("toastContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "toastContainer";
      container.className = "toast-container";
      document.body.appendChild(container);
    }
    var toast = document.createElement("div");
    toast.className = "toast" + (isError ? " error" : "");
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(function () {
      toast.remove();
    }, 3600);
  }

  function openModal(title, bodyHtml, footerHtml) {
    var backdrop = document.getElementById("appModal");
    if (!backdrop) return;
    document.getElementById("modalTitle").textContent = title;
    document.getElementById("modalBody").innerHTML = bodyHtml;
    document.getElementById("modalFooter").innerHTML = footerHtml || "";
    backdrop.classList.add("open");
  }

  function closeModal() {
    var backdrop = document.getElementById("appModal");
    if (backdrop) backdrop.classList.remove("open");
  }

  function initShell(session, onSectionChange) {
    var userNameEl = document.getElementById("topbarUserName");
    if (userNameEl && session) {
      userNameEl.textContent = session.name;
    }

    var logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", function () {
        global.ClinicAuth.logout();
      });
    }

    // Mobile sidebar drawer controls
    var sidebar = document.getElementById("appSidebar");
    var backdrop = document.getElementById("sidebarBackdrop");
    var menuBtn = document.getElementById("mobileMenuBtn");

    function closeDrawer() {
      if (sidebar) sidebar.classList.remove("open");
      if (backdrop) backdrop.classList.remove("open");
    }

    if (menuBtn) {
      menuBtn.addEventListener("click", function () {
        if (sidebar) sidebar.classList.toggle("open");
        if (backdrop) backdrop.classList.toggle("open");
      });
    }
    if (backdrop) {
      backdrop.addEventListener("click", closeDrawer);
    }

    // Sidebar section navigation
    var navButtons = document.querySelectorAll(".nav-link[data-section]");
    navButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var section = btn.getAttribute("data-section");
        navButtons.forEach(function (b) {
          b.classList.toggle("active", b === btn);
        });
        var heading = document.getElementById("pageHeading");
        if (heading) {
          heading.textContent = btn.getAttribute("data-title") || btn.textContent.trim();
        }
        closeDrawer();
        if (typeof onSectionChange === "function") {
          onSectionChange(section);
        }
      });
    });

    // Modal close events
    var modalCloseBtn = document.getElementById("modalCloseBtn");
    var modalBackdrop = document.getElementById("appModal");
    if (modalCloseBtn) modalCloseBtn.addEventListener("click", closeModal);
    if (modalBackdrop) {
      modalBackdrop.addEventListener("click", function (e) {
        if (e.target === modalBackdrop) closeModal();
      });
    }
  }

  /**
   * Renders an interactive conflict-free Time Slot Picker inside `containerEl`.
   * Already-booked slots for (doctorId, date) are disabled & clearly marked.
   */
  function renderSlotPicker(containerEl, hiddenInputEl, doctorId, date, selectedSlot, excludeAptId) {
    if (!containerEl || !hiddenInputEl) return;
    if (!doctorId || !date) {
      containerEl.innerHTML =
        '<p class="alert alert-info" style="margin:0;">Select a doctor and date first to view available time slots.</p>';
      hiddenInputEl.value = "";
      return;
    }

    var booked = global.ClinicStore.getBookedSlots(doctorId, date, excludeAptId);
    var html = '<div class="slot-picker-grid">';
    global.ClinicStore.TIME_SLOTS.forEach(function (slot) {
      var isTaken = !!booked[slot];
      var isSelected = !isTaken && selectedSlot === slot;
      html +=
        '<button type="button" class="slot-pill' +
        (isTaken ? " booked" : "") +
        (isSelected ? " selected" : "") +
        '" data-slot="' +
        esc(slot) +
        '" ' +
        (isTaken ? "disabled title='Already booked'" : "") +
        ">" +
        esc(slot) +
        (isTaken ? " (Booked)" : "") +
        "</button>";
    });
    html += "</div>";
    html +=
      '<div class="slot-legend">' +
      "<span><strong>White:</strong> Available</span>" +
      "<span><strong>Olive Green:</strong> Selected</span>" +
      "<span><strong>Strikethrough:</strong> Already Booked (Blocked)</span>" +
      "</div>";

    containerEl.innerHTML = html;

    if (selectedSlot && !booked[selectedSlot]) {
      hiddenInputEl.value = selectedSlot;
    } else {
      hiddenInputEl.value = "";
    }

    containerEl.querySelectorAll(".slot-pill:not(:disabled)").forEach(function (btn) {
      btn.addEventListener("click", function () {
        containerEl.querySelectorAll(".slot-pill").forEach(function (b) {
          b.classList.remove("selected");
        });
        btn.classList.add("selected");
        hiddenInputEl.value = btn.getAttribute("data-slot");
      });
    });
  }

  global.ClinicUI = {
    esc: esc,
    formatCurrency: formatCurrency,
    statusBadge: statusBadge,
    showToast: showToast,
    openModal: openModal,
    closeModal: closeModal,
    initShell: initShell,
    renderSlotPicker: renderSlotPicker
  };
})(window);
