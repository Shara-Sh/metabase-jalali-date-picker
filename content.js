/**
 * Metabase Jalali Date Input - Content Script
 * Detects date inputs (Metabase and generic), injects Jalali input overlay,
 * converts Jalali → Gregorian and writes to the native field without breaking existing UI.
 */
(function () {
  'use strict';

  if (typeof window.JalaliConverter === 'undefined') {
    console.warn('[Metabase Jalali] JalaliConverter not loaded; extension will not run.');
    return;
  }

  var CONVERTER = window.JalaliConverter;
  var WRAPPER_CLASS = 'mb-jalali-wrapper';
  var INPUT_CLASS = 'mb-jalali-input';
  var PICKER_CLASS = 'mb-jalali-picker';
  var PROCESSED_ATTR = 'data-mb-jalali-processed';
  var PLACEHOLDER = '۱۴۰۲/۰۱/۱۵ یا 1402/01/15';

  /** Persian month names (1-based index) */
  var JALALI_MONTH_NAMES = [
    '', 'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
  ];
  /** Weekday headers: Saturday first (Iran) */
  var WEEKDAY_HEADERS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

  /**
   * Selectors for Metabase (Mantine DateInput/DatePicker) and common date inputs.
   * Metabase uses Mantine: inputs have class mb-mantine-DateInput-input or data-dates-input="true".
   */
  function getDateInputCandidates() {
    var candidates = [];
    function add(el) {
      if (!el || el.hasAttribute(PROCESSED_ATTR) || candidates.indexOf(el) !== -1) return;
      candidates.push(el);
    }
    // Native date inputs
    var nativeDates = document.querySelectorAll('input[type="date"]');
    for (var i = 0; i < nativeDates.length; i++) add(nativeDates[i]);
    // Metabase/Mantine: DateInput and DatePicker inputs (no placeholder required)
    var mantine = document.querySelectorAll(
      'input.mb-mantine-DateInput-input, input[data-dates-input="true"], ' +
      'input[class*="DateInput"], input[class*="DatePicker"], ' +
      'input[aria-label*="date" i], input[aria-label*="Date" i]'
    );
    for (var m = 0; m < mantine.length; m++) add(mantine[m]);
    // Other text/date-like inputs
    var textInputs = document.querySelectorAll(
      'input[type="text"][placeholder*="ate"], input[type="text"][placeholder*="ate "], ' +
      'input[data-testid*="date"], input[data-testid*="Date"], ' +
      'input[class*="Date"], input[class*="date"], ' +
      '.Calendar input, [class*="Calendar"] input, [class*="DatePicker"] input, [class*="date-picker"] input'
    );
    for (var j = 0; j < textInputs.length; j++) add(textInputs[j]);
    return candidates;
  }

  /** Days in Jalali month (1-12); month 12 is leap-dependent. */
  function getJalaliMonthDays(jy, jm) {
    if (jm <= 6) return 31;
    if (jm <= 11) return 30;
    return CONVERTER.isJalaliLeapYear(jy) ? 30 : 29;
  }

  /** First day of week for Jalali (jy, jm, 1): 0 = Saturday, 6 = Friday. */
  function getFirstWeekdayJalali(jy, jm) {
    var g = CONVERTER.toGregorian(jy, jm, 1);
    var d = new Date(g.gy, g.gm - 1, g.gd);
    return (d.getDay() + 2) % 7; // Sat=0
  }

  /**
   * Normalize value for setting: native date inputs need YYYY-MM-DD;
   * text inputs may accept the same or locale-specific format. We use YYYY-MM-DD
   * as the canonical format Metabase expects.
   */
  function setInputValue(input, gregorianYYYYMMDD) {
    if (input.type === 'date') {
      input.value = gregorianYYYYMMDD;
    } else {
      input.value = gregorianYYYYMMDD;
    }
    // Dispatch input and change so Metabase/React see the update
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /**
   * Create the Jalali input UI: a small text field and optional label, placed
   * near the target so it doesn't obscure the native calendar.
   * @param {HTMLInputElement} targetInput
   * @param {string} labelText - 'تاریخ شروع' or 'تاریخ پایان'
   */
  function createJalaliUI(targetInput, labelText) {
    var wrapper = document.createElement('div');
    wrapper.className = WRAPPER_CLASS;
    wrapper.setAttribute(PROCESSED_ATTR, 'true');

    var label = document.createElement('label');
    label.className = 'mb-jalali-label';
    label.textContent = labelText || 'تاریخ شمسی';
    label.setAttribute('for', 'mb-jalali-input-' + Math.random().toString(36).slice(2, 9));

    var input = document.createElement('input');
    input.type = 'text';
    input.className = INPUT_CLASS;
    input.id = label.getAttribute('for');
    input.placeholder = PLACEHOLDER;
    input.autocomplete = 'off';
    input.setAttribute('dir', 'rtl');

    var errorSpan = document.createElement('span');
    errorSpan.className = 'mb-jalali-error';
    errorSpan.setAttribute('role', 'alert');
    errorSpan.setAttribute('aria-live', 'polite');

    var onConvert = function () {
      errorSpan.textContent = '';
      var raw = input.value.trim();
      if (!raw) return;
      var parsed = CONVERTER.parseJalaliString(raw);
      if (!parsed) {
        errorSpan.textContent = 'Invalid date. Use 1402/01/15 or ۱۴۰۲/۰۱/۱۵';
        return;
      }
      var gregorian = CONVERTER.jalaliToGregorianString(parsed.jy, parsed.jm, parsed.jd);
      setInputValue(targetInput, gregorian);
    };

    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        onConvert();
      }
    });
    input.addEventListener('blur', function () {
      if (input.value.trim()) onConvert();
    });

    /** Persian date picker: opens on input focus/click */
    var pickerEl = null;
    var pickerState = { jy: 1403, jm: 1 }; // default view

    function formatJalaliDisplay(jy, jm, jd) {
      return jy + '/' + String(jm).padStart(2, '0') + '/' + String(jd).padStart(2, '0');
    }

    function renderPicker() {
      if (!pickerEl) return;
      var jy = pickerState.jy;
      var jm = pickerState.jm;
      var firstWeekday = getFirstWeekdayJalali(jy, jm);
      var daysInMonth = getJalaliMonthDays(jy, jm);

      var header = pickerEl.querySelector('.mb-jalali-picker-header');
      var body = pickerEl.querySelector('.mb-jalali-picker-body');
      if (!header || !body) return;
      header.querySelector('.mb-jalali-picker-month-year').textContent = JALALI_MONTH_NAMES[jm] + ' ' + jy;
      body.innerHTML = '';

      var emptyCells = firstWeekday;
      while (emptyCells--) {
        var empty = document.createElement('span');
        empty.className = 'mb-jalali-picker-day mb-jalali-picker-day-empty';
        body.appendChild(empty);
      }
      for (var d = 1; d <= daysInMonth; d++) {
        var cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'mb-jalali-picker-day';
        cell.textContent = d;
        cell.setAttribute('data-jd', d);
        cell.addEventListener('click', function () {
          var jd = parseInt(this.getAttribute('data-jd'), 10);
          var gregorian = CONVERTER.jalaliToGregorianString(jy, jm, jd);
          setInputValue(targetInput, gregorian);
          input.value = formatJalaliDisplay(jy, jm, jd);
          errorSpan.textContent = '';
          hidePicker();
        });
        body.appendChild(cell);
      }
    }

    function showPicker() {
      if (pickerEl) {
        var inputRect = input.getBoundingClientRect();
        pickerEl.style.top = (inputRect.bottom + 4) + 'px';
        pickerEl.style.left = inputRect.left + 'px';
        pickerEl.classList.add('mb-jalali-picker-visible');
        renderPicker();
        return;
      }
      pickerEl = document.createElement('div');
      pickerEl.className = PICKER_CLASS;
      pickerEl.setAttribute('dir', 'rtl');
      pickerEl.addEventListener('click', function (e) {
        e.stopPropagation();
      });
      pickerEl.addEventListener('mousedown', function (e) {
        e.stopPropagation();
      });

      var currentParsed = CONVERTER.parseJalaliString(input.value.trim());
      if (currentParsed) {
        pickerState.jy = currentParsed.jy;
        pickerState.jm = currentParsed.jm;
      } else {
        var today = new Date();
        var j = CONVERTER.toJalali(today.getFullYear(), today.getMonth() + 1, today.getDate());
        pickerState.jy = j.jy;
        pickerState.jm = j.jm;
      }

      var header = document.createElement('div');
      header.className = 'mb-jalali-picker-header';
      header.innerHTML =
        '<button type="button" class="mb-jalali-picker-nav mb-jalali-picker-prev" aria-label="ماه قبل">‹</button>' +
        '<span class="mb-jalali-picker-month-year"></span>' +
        '<button type="button" class="mb-jalali-picker-nav mb-jalali-picker-next" aria-label="ماه بعد">›</button>';
      header.querySelector('.mb-jalali-picker-prev').addEventListener('click', function () {
        if (pickerState.jm === 1) {
          pickerState.jm = 12;
          pickerState.jy--;
        } else {
          pickerState.jm--;
        }
        renderPicker();
      });
      header.querySelector('.mb-jalali-picker-next').addEventListener('click', function () {
        if (pickerState.jm === 12) {
          pickerState.jm = 1;
          pickerState.jy++;
        } else {
          pickerState.jm++;
        }
        renderPicker();
      });

      var weekRow = document.createElement('div');
      weekRow.className = 'mb-jalali-picker-weekdays';
      WEEKDAY_HEADERS.forEach(function (w) {
        var s = document.createElement('span');
        s.className = 'mb-jalali-picker-weekday';
        s.textContent = w;
        weekRow.appendChild(s);
      });

      var body = document.createElement('div');
      body.className = 'mb-jalali-picker-body';

      pickerEl.appendChild(header);
      pickerEl.appendChild(weekRow);
      pickerEl.appendChild(body);
      wrapper.appendChild(pickerEl);
      renderPicker();

      var inputRect = input.getBoundingClientRect();
      pickerEl.style.top = (inputRect.bottom + 4) + 'px';
      pickerEl.style.left = inputRect.left + 'px';
      pickerEl.classList.add('mb-jalali-picker-visible');
    }

    function hidePicker() {
      if (pickerEl) pickerEl.classList.remove('mb-jalali-picker-visible');
    }

    input.addEventListener('focus', function () {
      showPicker();
    });
    input.addEventListener('click', function (e) {
      e.stopPropagation();
      showPicker();
    });

    function onDocClick(e) {
      if (pickerEl && !pickerEl.contains(e.target) && e.target !== input) {
        hidePicker();
      }
    }
    document.addEventListener('click', onDocClick);

    wrapper.appendChild(label);
    wrapper.appendChild(input);
    wrapper.appendChild(errorSpan);

    return { wrapper: wrapper, input: input, errorSpan: errorSpan };
  }

  /**
   * Insert Jalali UI relative to the target. We place it after the target's
   * parent (or the target if it's a standalone input) so it appears below/next
   * without breaking layout. If the target is inside a flex/grid, we wrap the
   * target in a small container and put the Jalali UI inside it.
   */
  var DATE_INPUT_SELECTOR =
    'input[type="date"], input.mb-mantine-DateInput-input, input[data-dates-input="true"], ' +
    'input[class*="DateInput"], input[class*="DatePicker"], input[aria-label*="date" i], input[aria-label*="Date" i]';

  function injectJalaliUI(targetInput) {
    if (targetInput.hasAttribute(PROCESSED_ATTR)) return;
    var parent = targetInput.parentElement;
    if (!parent) return;
    var ancestor = parent;
    var dateInputsInScope = [];
    while (ancestor && ancestor !== document.body) {
      dateInputsInScope = ancestor.querySelectorAll(DATE_INPUT_SELECTOR);
      if (dateInputsInScope.length >= 2) break;
      ancestor = ancestor.parentElement;
    }
    var isRightInput = false;
    if (dateInputsInScope.length >= 2) {
      var inputs = Array.prototype.slice.call(dateInputsInScope);
      inputs.sort(function (a, b) {
        return a.getBoundingClientRect().left - b.getBoundingClientRect().left;
      });
      isRightInput = inputs.indexOf(targetInput) === inputs.length - 1;
    }
    var labelText = isRightInput ? 'تاریخ پایان' : 'تاریخ شروع';
    var ui = createJalaliUI(targetInput, labelText);
    // Insert right after the date input so it appears below or beside
    if (targetInput.nextSibling) {
      parent.insertBefore(ui.wrapper, targetInput.nextSibling);
    } else {
      parent.appendChild(ui.wrapper);
    }
    targetInput.setAttribute(PROCESSED_ATTR, 'true');
  }

  /**
   * Find "and" text between date filters and mark for styling/alignment.
   * Look in common ancestor that contains both Jalali sections.
   */
  function styleAndText() {
    var wrappers = document.querySelectorAll('.' + WRAPPER_CLASS);
    if (wrappers.length < 2) return;
    var firstWrapper = wrappers[0];
    var secondWrapper = wrappers[1];
    var ancestor = firstWrapper.parentElement;
    while (ancestor && ancestor !== document.body) {
      if (ancestor.contains(secondWrapper)) break;
      ancestor = ancestor.parentElement;
    }
    if (!ancestor) return;
    var walk = ancestor.querySelectorAll('*');
    for (var i = 0; i < walk.length; i++) {
      var el = walk[i];
      var text = (el.textContent || '').trim();
      if (text === 'and' || text === 'And' || text === 'AND') {
        el.classList.add('mb-jalali-and');
      }
    }
  }

  /**
   * Process all current date input candidates on the page.
   */
  function processPage() {
    var candidates = getDateInputCandidates();
    for (var i = 0; i < candidates.length; i++) {
      injectJalaliUI(candidates[i]);
    }
    styleAndText();
  }

  /**
   * Observe DOM for dynamically added date inputs (e.g. Metabase modals, filters).
   */
  var observer = new MutationObserver(function (mutations) {
    var hasNewNodes = false;
    for (var i = 0; i < mutations.length; i++) {
      if (mutations[i].addedNodes.length) {
        hasNewNodes = true;
        break;
      }
    }
    if (hasNewNodes) {
      // Debounce: process after DOM settles
      clearTimeout(window._mbJalaliProcessTimeout);
      window._mbJalaliProcessTimeout = setTimeout(processPage, 300);
    }
  });

  function startObserver() {
    observer.observe(document.body, { childList: true, subtree: true });
  }

  // Run when DOM is ready; retry after delays to catch Metabase/Mantine popovers that open later
  function init() {
    processPage();
    startObserver();
    setTimeout(processPage, 1000);
    setTimeout(processPage, 3000);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
