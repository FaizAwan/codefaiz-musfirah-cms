/**
 * store.js
 * Centralized localStorage database for OliveCare Clinic Management System.
 * Manages all 6 required data tables:
 *   1. patients
 *   2. doctors
 *   3. appointments (with strict double-booking prevention & token generation)
 *   4. visits
 *   5. prescriptions
 *   6. payments
 * Plus:
 *   - users (with salted SHA-256 password hashes only)
 */

(function (global) {
  "use strict";

  var STORAGE_KEY = "olivecare_cms_db_v1";

  var TIME_SLOTS = [
    "09:00 AM",
    "09:30 AM",
    "10:00 AM",
    "10:30 AM",
    "11:00 AM",
    "11:30 AM",
    "12:00 PM",
    "02:00 PM",
    "02:30 PM",
    "03:00 PM",
    "03:30 PM",
    "04:00 PM",
    "04:30 PM"
  ];

  function todayISO() {
    var d = new Date();
    var yyyy = d.getFullYear();
    var mm = String(d.getMonth() + 1).padStart(2, "0");
    var dd = String(d.getDate()).padStart(2, "0");
    return yyyy + "-" + mm + "-" + dd;
  }

  function addDaysISO(offsetDays) {
    var d = new Date();
    d.setDate(d.getDate() + offsetDays);
    var yyyy = d.getFullYear();
    var mm = String(d.getMonth() + 1).padStart(2, "0");
    var dd = String(d.getDate()).padStart(2, "0");
    return yyyy + "-" + mm + "-" + dd;
  }

  function createUid(prefix) {
    return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
  }

  async function buildSeedDatabase() {
    var today = todayISO();
    var tomorrow = addDaysISO(1);
    var yesterday = addDaysISO(-1);

    // Hash starter credentials with unique random salts
    var recSalt = global.ClinicCrypto.generateSalt();
    var doc1Salt = global.ClinicCrypto.generateSalt();
    var doc2Salt = global.ClinicCrypto.generateSalt();
    var pat1Salt = global.ClinicCrypto.generateSalt();
    var pat2Salt = global.ClinicCrypto.generateSalt();

    var recHash = await global.ClinicCrypto.hashPassword("Reception@123", recSalt);
    var doc1Hash = await global.ClinicCrypto.hashPassword("Doctor@123", doc1Salt);
    var doc2Hash = await global.ClinicCrypto.hashPassword("Doctor@123", doc2Salt);
    var pat1Hash = await global.ClinicCrypto.hashPassword("Patient@123", pat1Salt);
    var pat2Hash = await global.ClinicCrypto.hashPassword("Patient@123", pat2Salt);

    return {
      users: [
        {
          id: "usr-rec-1",
          name: "Sarah Jenkins",
          email: "reception@olivecare.clinic",
          role: "receptionist",
          linkedId: null,
          salt: recSalt,
          passwordHash: recHash
        },
        {
          id: "usr-doc-1",
          name: "Dr. Amina Patel",
          email: "dr.amina@olivecare.clinic",
          role: "doctor",
          linkedId: "doc-1",
          salt: doc1Salt,
          passwordHash: doc1Hash
        },
        {
          id: "usr-doc-2",
          name: "Dr. Omar Hassan",
          email: "dr.omar@olivecare.clinic",
          role: "doctor",
          linkedId: "doc-2",
          salt: doc2Salt,
          passwordHash: doc2Hash
        },
        {
          id: "usr-pat-1",
          name: "Ali Raza",
          email: "patient.ali@olivecare.clinic",
          role: "patient",
          linkedId: "pat-1",
          salt: pat1Salt,
          passwordHash: pat1Hash
        },
        {
          id: "usr-pat-2",
          name: "Maya Lin",
          email: "patient.maya@olivecare.clinic",
          role: "patient",
          linkedId: "pat-2",
          salt: pat2Salt,
          passwordHash: pat2Hash
        }
      ],
      doctors: [
        {
          id: "doc-1",
          name: "Dr. Amina Patel",
          specialty: "General Medicine",
          phone: "555-0101",
          email: "dr.amina@olivecare.clinic",
          fee: 60,
          room: "Room 101",
          status: "Active"
        },
        {
          id: "doc-2",
          name: "Dr. Omar Hassan",
          specialty: "Cardiology",
          phone: "555-0102",
          email: "dr.omar@olivecare.clinic",
          fee: 95,
          room: "Room 204",
          status: "Active"
        },
        {
          id: "doc-3",
          name: "Dr. Elena Brooks",
          specialty: "Pediatrics",
          phone: "555-0103",
          email: "dr.elena@olivecare.clinic",
          fee: 70,
          room: "Room 105",
          status: "Active"
        }
      ],
      patients: [
        {
          id: "pat-1",
          name: "Ali Raza",
          age: 34,
          gender: "Male",
          bloodGroup: "O+",
          phone: "555-0201",
          email: "patient.ali@olivecare.clinic",
          address: "42 Olive Grove Ave",
          allergies: "Penicillin"
        },
        {
          id: "pat-2",
          name: "Maya Lin",
          age: 28,
          gender: "Female",
          bloodGroup: "A+",
          phone: "555-0202",
          email: "patient.maya@olivecare.clinic",
          address: "18 Cedar Lane",
          allergies: "None"
        },
        {
          id: "pat-3",
          name: "David Carter",
          age: 52,
          gender: "Male",
          bloodGroup: "B+",
          phone: "555-0203",
          email: "david.carter@example.com",
          address: "91 Meadow Park",
          allergies: "Sulfa drugs"
        }
      ],
      appointments: [
        {
          id: "apt-1",
          tokenNumber: "T-101",
          patientId: "pat-1",
          doctorId: "doc-1",
          date: today,
          timeSlot: "09:00 AM",
          reason: "Seasonal fever & fatigue follow-up",
          status: "Checked-In"
        },
        {
          id: "apt-2",
          tokenNumber: "T-102",
          patientId: "pat-2",
          doctorId: "doc-1",
          date: today,
          timeSlot: "09:30 AM",
          reason: "Annual wellness checkup",
          status: "Scheduled"
        },
        {
          id: "apt-3",
          tokenNumber: "T-103",
          patientId: "pat-3",
          doctorId: "doc-2",
          date: today,
          timeSlot: "10:00 AM",
          reason: "Blood pressure monitoring",
          status: "Scheduled"
        },
        {
          id: "apt-4",
          tokenNumber: "T-101",
          patientId: "pat-1",
          doctorId: "doc-2",
          date: tomorrow,
          timeSlot: "11:00 AM",
          reason: "ECG routine review",
          status: "Scheduled"
        },
        {
          id: "apt-5",
          tokenNumber: "T-101",
          patientId: "pat-1",
          doctorId: "doc-1",
          date: yesterday,
          timeSlot: "10:00 AM",
          reason: "Initial viral consultation",
          status: "Completed"
        }
      ],
      visits: [
        {
          id: "vis-1",
          appointmentId: "apt-5",
          patientId: "pat-1",
          doctorId: "doc-1",
          visitDate: yesterday,
          vitals: "BP 118/76, Temp 100.4 F, HR 82 bpm",
          symptoms: "Mild fever, sore throat, body ache for 2 days",
          diagnosis: "Acute viral pharyngitis",
          notes: "Advised hydration, warm saline gargles, and rest."
        },
        {
          id: "vis-2",
          appointmentId: "",
          patientId: "pat-3",
          doctorId: "doc-2",
          visitDate: yesterday,
          vitals: "BP 138/88, HR 76 bpm",
          symptoms: "Occasional morning headache",
          diagnosis: "Stage 1 Hypertension (stable)",
          notes: "Reduce sodium intake and continue daily BP log."
        }
      ],
      prescriptions: [
        {
          id: "rx-1",
          visitId: "vis-1",
          patientId: "pat-1",
          doctorId: "doc-1",
          date: yesterday,
          medications: "Paracetamol 500mg (1 tab every 6h as needed), Vitamin C 500mg (1 tab daily)",
          duration: "5 Days",
          instructions: "Take after meals. Avoid cold drinks."
        },
        {
          id: "rx-2",
          visitId: "vis-2",
          patientId: "pat-3",
          doctorId: "doc-2",
          date: yesterday,
          medications: "Amlodipine 5mg (1 tab once daily in the morning)",
          duration: "30 Days",
          instructions: "Monitor blood pressure every evening."
        }
      ],
      payments: [
        {
          id: "pay-1",
          invoiceNo: "INV-2026-001",
          patientId: "pat-1",
          appointmentId: "apt-5",
          billDate: yesterday,
          description: "General Consultation - Dr. Amina Patel",
          amount: 60,
          method: "Card",
          status: "Paid"
        },
        {
          id: "pay-2",
          invoiceNo: "INV-2026-002",
          patientId: "pat-1",
          appointmentId: "apt-1",
          billDate: today,
          description: "Follow-up Consultation & Lab Check",
          amount: 75,
          method: "Pending",
          status: "Pending"
        },
        {
          id: "pay-3",
          invoiceNo: "INV-2026-003",
          patientId: "pat-3",
          appointmentId: "apt-3",
          billDate: today,
          description: "Cardiology Consultation - Dr. Omar Hassan",
          amount: 95,
          method: "Cash",
          status: "Paid"
        }
      ]
    };
  }

  function loadRaw() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function saveRaw(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  var initPromise = null;

  async function initStore() {
    var existing = loadRaw();
    if (existing && existing.users && existing.patients && existing.doctors) {
      return existing;
    }
    if (!initPromise) {
      initPromise = buildSeedDatabase().then(function (seed) {
        saveRaw(seed);
        return seed;
      });
    }
    return initPromise;
  }

  async function resetDemoData() {
    initPromise = null;
    localStorage.removeItem(STORAGE_KEY);
    return initStore();
  }

  function getDb() {
    return loadRaw() || {
      users: [],
      patients: [],
      doctors: [],
      appointments: [],
      visits: [],
      prescriptions: [],
      payments: []
    };
  }

  function getAll(table) {
    var db = getDb();
    return Array.isArray(db[table]) ? db[table].slice() : [];
  }

  function getById(table, id) {
    return getAll(table).find(function (item) {
      return item.id === id;
    }) || null;
  }

  function upsertRecord(table, record, prefix) {
    var db = getDb();
    if (!Array.isArray(db[table])) db[table] = [];
    var idx = db[table].findIndex(function (item) {
      return item.id === record.id;
    });
    if (idx >= 0) {
      db[table][idx] = Object.assign({}, db[table][idx], record);
      saveRaw(db);
      return db[table][idx];
    } else {
      var created = Object.assign({}, record, {
        id: record.id || createUid(prefix || table.slice(0, 3))
      });
      db[table].unshift(created);
      saveRaw(db);
      return created;
    }
  }

  function deleteRecord(table, id) {
    var db = getDb();
    if (!Array.isArray(db[table])) return false;
    var before = db[table].length;
    db[table] = db[table].filter(function (item) {
      return item.id !== id;
    });
    saveRaw(db);
    return db[table].length < before;
  }

  /**
   * STRICT DOUBLE-BOOKING PREVENTION
   * Returns true if the given (doctorId, date, timeSlot) is already taken
   * by an active (non-Cancelled) appointment.
   */
  function isSlotBooked(doctorId, date, timeSlot, excludeAppointmentId) {
    if (!doctorId || !date || !timeSlot) return false;
    var appointments = getAll("appointments");
    return appointments.some(function (apt) {
      if (excludeAppointmentId && apt.id === excludeAppointmentId) return false;
      if (apt.status === "Cancelled") return false;
      return (
        apt.doctorId === doctorId &&
        apt.date === date &&
        apt.timeSlot === timeSlot
      );
    });
  }

  function getBookedSlots(doctorId, date, excludeAppointmentId) {
    var booked = {};
    if (!doctorId || !date) return booked;
    getAll("appointments").forEach(function (apt) {
      if (excludeAppointmentId && apt.id === excludeAppointmentId) return;
      if (apt.status === "Cancelled") return;
      if (apt.doctorId === doctorId && apt.date === date) {
        booked[apt.timeSlot] = true;
      }
    });
    return booked;
  }

  function generateNextToken(date) {
    var sameDay = getAll("appointments").filter(function (apt) {
      return apt.date === date;
    });
    var maxNum = 100;
    sameDay.forEach(function (apt) {
      var match = String(apt.tokenNumber || "").match(/(\d+)$/);
      if (match) {
        var n = parseInt(match[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
    return "T-" + (maxNum + 1);
  }

  /**
   * Saves a new or updated appointment after enforcing slot uniqueness.
   */
  function saveAppointment(data) {
    if (!data.patientId || !data.doctorId || !data.date || !data.timeSlot) {
      throw new Error("Patient, doctor, date, and time slot are all required.");
    }
    var targetStatus = data.status || "Scheduled";
    if (targetStatus !== "Cancelled") {
      if (isSlotBooked(data.doctorId, data.date, data.timeSlot, data.id)) {
        throw new Error(
          "Double-booking blocked: " +
            data.timeSlot +
            " on " +
            data.date +
            " is already booked for this doctor."
        );
      }
    }
    var payload = Object.assign({}, data, {
      status: targetStatus,
      tokenNumber: data.tokenNumber || generateNextToken(data.date)
    });
    return upsertRecord("appointments", payload, "apt");
  }

  function generateNextInvoiceNo() {
    var year = new Date().getFullYear();
    var payments = getAll("payments");
    var maxSeq = 0;
    payments.forEach(function (p) {
      var match = String(p.invoiceNo || "").match(/(\d+)$/);
      if (match) {
        var num = parseInt(match[1], 10);
        if (num > maxSeq) maxSeq = num;
      }
    });
    return "INV-" + year + "-" + String(maxSeq + 1).padStart(3, "0");
  }

  function savePayment(data) {
    var payload = Object.assign({}, data, {
      amount: parseFloat(data.amount) || 0,
      invoiceNo: data.invoiceNo || generateNextInvoiceNo()
    });
    return upsertRecord("payments", payload, "pay");
  }

  function findPatientName(patientId) {
    var p = getById("patients", patientId);
    return p ? p.name : "Unknown Patient";
  }

  function findDoctorName(doctorId) {
    var d = getById("doctors", doctorId);
    return d ? d.name : "Unknown Doctor";
  }

  global.ClinicStore = {
    TIME_SLOTS: TIME_SLOTS,
    todayISO: todayISO,
    initStore: initStore,
    resetDemoData: resetDemoData,
    getAll: getAll,
    getById: getById,
    upsertRecord: upsertRecord,
    deleteRecord: deleteRecord,
    isSlotBooked: isSlotBooked,
    getBookedSlots: getBookedSlots,
    generateNextToken: generateNextToken,
    saveAppointment: saveAppointment,
    savePayment: savePayment,
    findPatientName: findPatientName,
    findDoctorName: findDoctorName
  };
})(window);
