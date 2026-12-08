/**
 * auth.js
 * Role-based authentication and strict screen isolation.
 * - Each user logs in via email + password + selected role.
 * - Passwords are verified using salted SHA-256 hashes (never plaintext).
 * - Each role screen (receptionist.html, doctor.html, patient.html) calls
 *   requireRole('...') so users can ONLY access their own screen.
 */

(function (global) {
  "use strict";

  var SESSION_KEY = "olivecare_active_session_v1";

  var ROLE_PAGES = {
    receptionist: "receptionist.html",
    doctor: "doctor.html",
    patient: "patient.html"
  };

  function getSession() {
    try {
      var raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function setSession(user) {
    var sessionObj = {
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      linkedId: user.linkedId || null,
      loginAt: new Date().toISOString()
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(sessionObj));
    localStorage.setItem(SESSION_KEY, JSON.stringify(sessionObj));
    return sessionObj;
  }

  function clearSession() {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
  }

  async function login(email, password, role) {
    await global.ClinicStore.initStore();
    var cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail || !password || !role) {
      throw new Error("Please select your role and enter both email and password.");
    }

    var users = global.ClinicStore.getAll("users");
    var user = users.find(function (u) {
      return u.email.toLowerCase() === cleanEmail && u.role === role;
    });

    if (!user) {
      throw new Error("No " + role + " account found with that email.");
    }

    var computedHash = await global.ClinicCrypto.hashPassword(password, user.salt);
    if (!global.ClinicCrypto.safeEqual(computedHash, user.passwordHash)) {
      throw new Error("Incorrect password. Please try again.");
    }

    var session = setSession(user);
    return session;
  }

  /**
   * Registers a new Patient user + creates their Patient record safely.
   */
  async function registerPatient(formData) {
    await global.ClinicStore.initStore();
    var email = String(formData.email || "").trim().toLowerCase();
    var password = String(formData.password || "");
    var name = String(formData.name || "").trim();

    if (!name || !email || !password) {
      throw new Error("Full name, email, and password are required.");
    }
    if (password.length < 8) {
      throw new Error("Password must be at least 8 characters long for safety.");
    }

    var users = global.ClinicStore.getAll("users");
    var duplicate = users.some(function (u) {
      return u.email.toLowerCase() === email;
    });
    if (duplicate) {
      throw new Error("An account with this email already exists.");
    }

    var patientRecord = global.ClinicStore.upsertRecord(
      "patients",
      {
        name: name,
        age: parseInt(formData.age, 10) || 25,
        gender: formData.gender || "Other",
        bloodGroup: formData.bloodGroup || "O+",
        phone: formData.phone || "",
        email: email,
        address: formData.address || "",
        allergies: formData.allergies || "None"
      },
      "pat"
    );

    var salt = global.ClinicCrypto.generateSalt();
    var passwordHash = await global.ClinicCrypto.hashPassword(password, salt);

    var userRecord = global.ClinicStore.upsertRecord(
      "users",
      {
        name: name,
        email: email,
        role: "patient",
        linkedId: patientRecord.id,
        salt: salt,
        passwordHash: passwordHash
      },
      "usr"
    );

    return setSession(userRecord);
  }

  /**
   * Guards each role's HTML page so only the matching role can view it.
   */
  async function requireRole(expectedRole) {
    await global.ClinicStore.initStore();
    var session = getSession();
    if (!session) {
      window.location.replace("index.html");
      return null;
    }
    if (session.role !== expectedRole) {
      var target = ROLE_PAGES[session.role] || "index.html";
      window.location.replace(target);
      return null;
    }
    return session;
  }

  function logout() {
    clearSession();
    window.location.replace("index.html");
  }

  function redirectForRole(role) {
    window.location.href = ROLE_PAGES[role] || "index.html";
  }

  global.ClinicAuth = {
    getSession: getSession,
    login: login,
    registerPatient: registerPatient,
    requireRole: requireRole,
    logout: logout,
    redirectForRole: redirectForRole
  };
})(window);
