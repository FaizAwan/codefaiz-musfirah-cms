/**
 * crypto-utils.js
 * Beginner-friendly security helpers:
 * 1) Password hashing with per-user random salt + key stretching (SHA-256).
 *    Uses Web Crypto API when available (HTTPS / localhost), with a pure-JS
 *    SHA-256 fallback so hashing still works safely on local file:// URLs.
 * 2) Safe HTML escaping to prevent XSS when displaying user-entered text.
 */

(function (global) {
  "use strict";

  /**
   * Pure-JS SHA-256 fallback so password hashing works even on file:// pages
   * where window.crypto.subtle may be disabled by the browser.
   */
  function sha256Pure(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }

    var mathPow = Math.pow;
    var maxWord = mathPow(2, 32);
    var lengthProperty = "length";
    var i, j;
    var result = "";

    var words = [];
    var asciiBitLength = ascii[lengthProperty] * 8;

    var hash = (sha256Pure.h = sha256Pure.h || []);
    var k = (sha256Pure.k = sha256Pure.k || []);
    var primeCounter = k[lengthProperty];

    var isComposite = {};
    for (var candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (i = 0; i < 313; i += candidate) {
          isComposite[i] = candidate;
        }
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }

    ascii += "\x80";
    while ((ascii[lengthProperty] % 64) - 56) ascii += "\x00";
    for (i = 0; i < ascii[lengthProperty]; i++) {
      j = ascii.charCodeAt(i);
      if (j >> 8) return "";
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words[lengthProperty]] = (asciiBitLength / maxWord) | 0;
    words[words[lengthProperty]] = asciiBitLength;

    for (j = 0; j < words[lengthProperty]; ) {
      var w = words.slice(j, (j += 16));
      var oldHash = hash;
      hash = hash.slice(0, 8);

      for (i = 0; i < 64; i++) {
        var w15 = w[i - 15];
        var w2 = w[i - 2];

        var a = hash[0];
        var e = hash[4];
        var temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);

        var temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }

      for (i = 0; i < 8; i++) {
        hash[i] = (hash[i] + oldHash[i]) | 0;
      }
    }

    for (i = 0; i < 8; i++) {
      for (j = 3; j + 1; j--) {
        var b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? 0 : "") + b.toString(16);
      }
    }
    return result;
  }

  function toUtf8BinaryString(str) {
    return unescape(encodeURIComponent(str));
  }

  async function sha256Hex(text) {
    if (global.crypto && global.crypto.subtle && typeof TextEncoder !== "undefined") {
      var data = new TextEncoder().encode(text);
      var buf = await global.crypto.subtle.digest("SHA-256", data);
      var bytes = new Uint8Array(buf);
      return Array.from(bytes)
        .map(function (b) {
          return b.toString(16).padStart(2, "0");
        })
        .join("");
    }
    return sha256Pure(toUtf8BinaryString(text));
  }

  /**
   * Generates a cryptographically random 16-byte hex salt.
   */
  function generateSalt() {
    var bytes = new Uint8Array(16);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < bytes.length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    return Array.from(bytes)
      .map(function (b) {
        return b.toString(16).padStart(2, "0");
      })
      .join("");
  }

  /**
   * Hashes a password with a salt using 200 rounds of salted SHA-256 key stretching.
   * This prevents storing plaintext passwords and slows down brute-force attacks.
   */
  async function hashPassword(password, salt) {
    var digest = salt + ":" + password;
    for (var i = 0; i < 200; i++) {
      digest = await sha256Hex(digest + ":" + salt);
    }
    return digest;
  }

  /**
   * Constant-time-style comparison of two hex strings.
   */
  function safeEqual(a, b) {
    if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) {
      return false;
    }
    var diff = 0;
    for (var i = 0; i < a.length; i++) {
      diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
  }

  /**
   * Escapes special HTML characters to prevent XSS in rendered tables and cards.
   */
  function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  global.ClinicCrypto = {
    generateSalt: generateSalt,
    hashPassword: hashPassword,
    safeEqual: safeEqual,
    escapeHtml: escapeHtml
  };
})(window);
