/**
 * Jalali (Persian) ↔ Gregorian date conversion
 * Algorithm based on Kazimierz M. Borkowski (used in jalaali-js).
 * Handles leap years in both calendars. Valid range ~1800–2256 Gregorian.
 */
(function (global) {
  'use strict';

  /**
   * Is Gregorian year a leap year?
   */
  function isGregorianLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  /**
   * Is Jalali year a leap year? (33-year cycle: years 1,5,9,13,17,22,26,30)
   */
  function isJalaliLeapYear(jy) {
    var breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
    var jp = breaks[0];
    var j;
    for (var i = 1, l = breaks.length; i < l; ++i) {
      j = breaks[i];
      var leap = j - jp - 1;
      leap = Math.floor(leap / 33) * 33 + Math.floor((leap % 33) / 4);
      jp = j;
      if (jy < j) break;
    }
    var n = jy - jp;
    if (n < 0) return false;
    n = Math.floor(n / 33) * 33 + Math.floor((n % 33) / 4);
    return (jy - jp) === n;
  }

  /**
   * Gregorian to Jalali: (gy, gm, gd) -> { jy, jm, jd }
   */
  function toJalali(gy, gm, gd) {
    var g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    var jy = (gy <= 1600) ? 0 : 979;
    gy -= (gy <= 1600) ? 621 : 1600;
    var gy2 = (gm > 2) ? (gy + 1) : gy;
    var days = (365 * gy) + (Math.floor((gy2 + 3) / 4)) - (Math.floor((gy2 + 99) / 100)) + (Math.floor((gy2 + 399) / 400)) - 80 + gd + g_d_m[gm - 1];
    jy += 33 * (Math.floor(days / 12053));
    days %= 12053;
    jy += 4 * (Math.floor(days / 1461));
    days %= 1461;
    jy += Math.floor((days - 1) / 365);
    if (days > 365) days = (days - 1) % 365;
    var jm = (days < 186) ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
    var jd = 1 + ((days < 186) ? (days % 31) : ((days - 186) % 30));
    return { jy: jy, jm: jm, jd: jd };
  }

  /**
   * Jalali to Gregorian: (jy, jm, jd) -> { gy, gm, gd }
   */
  function toGregorian(jy, jm, jd) {
    var sal_a = (jm <= 6) ? -1 : (jy % 33 % 4 - 1);
    var gy = (jy <= 979) ? 621 : 1600;
    jy -= (jy <= 979) ? 0 : 979;
    var days = (365 * jy) + ((Math.floor(jy / 33)) * 8) + (Math.floor(((jy % 33) + 3) / 4)) + 78 + jd + ((jm < 7) ? (jm - 1) * 31 : ((jm - 7) * 30) + 186);
    gy += 400 * (Math.floor(days / 146097));
    days %= 146097;
    if (days >= 36525) {
      gy += 100 * (Math.floor(--days / 36524));
      days %= 36524;
      if (days >= 365) days++;
    }
    gy += 4 * (Math.floor(days / 1461));
    days %= 1461;
    if (days >= 366) {
      gy += Math.floor((days - 1) / 365);
      days = (days - 1) % 365;
    }
    var gd = days + 1;
    var g_d_m = [0, 31, (isGregorianLeapYear(gy) ? 29 : 28), 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    var gm;
    for (gm = 0; gm < 13; gm++) {
      var v = g_d_m[gm];
      if (gd <= v) break;
      gd -= v;
    }
    return { gy: gy, gm: gm, gd: gd };
  }

  /**
   * Parse Jalali date string. Accepts:
   * - 1402/01/15, 1402-01-15, 1402.01.15
   * - 14020115 (8 digits)
   * - Persian digits (۰-۹) in same formats
   * Returns { jy, jm, jd } or null if invalid.
   */
  function parseJalaliString(str) {
    if (typeof str !== 'string') return null;
    var persianDigits = '۰۱۲۳۴۵۶۷۸۹';
    var normalized = str.trim().replace(/[\s\u200c\u200e\u200f\u202a-\u202e]/g, '');
    for (var i = 0; i < 10; i++) {
      normalized = normalized.split(persianDigits[i]).join(String(i));
    }
    var parts = normalized.split(/[\/\-\.]/);
    if (parts.length === 1 && /^\d{8}$/.test(normalized)) {
      parts = [normalized.slice(0, 4), normalized.slice(4, 6), normalized.slice(6, 8)];
    }
    if (parts.length !== 3) return null;
    var jy = parseInt(parts[0], 10);
    var jm = parseInt(parts[1], 10);
    var jd = parseInt(parts[2], 10);
    if (isNaN(jy) || isNaN(jm) || isNaN(jd)) return null;
    if (jy < 1 || jy > 3177) return null;
    if (jm < 1 || jm > 12) return null;
    var maxDay = (jm <= 6) ? 31 : (jm <= 11 ? 30 : (isJalaliLeapYear(jy) ? 30 : 29));
    if (jd < 1 || jd > maxDay) return null;
    return { jy: jy, jm: jm, jd: jd };
  }

  /**
   * Convert Jalali (jy, jm, jd) to Gregorian and format as YYYY-MM-DD for input[type="date"].
   */
  function jalaliToGregorianString(jy, jm, jd) {
    var g = toGregorian(jy, jm, jd);
    var gy = g.gy, gm = g.gm, gd = g.gd;
    return gy + '-' + String(gm).padStart(2, '0') + '-' + String(gd).padStart(2, '0');
  }

  global.JalaliConverter = {
    toJalali: toJalali,
    toGregorian: toGregorian,
    parseJalaliString: parseJalaliString,
    jalaliToGregorianString: jalaliToGregorianString,
    isJalaliLeapYear: isJalaliLeapYear
  };
})(typeof window !== 'undefined' ? window : this);
