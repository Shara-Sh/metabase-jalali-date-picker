# Metabase Jalali Date Input

A Chrome extension (Manifest V3) that adds **Persian (Jalali) date input** to Metabase’s calendar/date fields. You type a Jalali date and it is converted to Gregorian and filled into Metabase’s native date picker.

## Features

- **Jalali input**: Enter dates in Persian calendar (e.g. `1402/01/15` or `۱۴۰۲/۰۱/۱۵`).
- **Automatic conversion**: Converts to Gregorian and sets the value in the existing date field.
- **No breaking changes**: Only adds an extra input below/next to date fields; Metabase’s calendar and behavior stay the same.
- **Lightweight**: No external network requests; conversion runs in the page.
- **Leap years**: Handles Jalali and Gregorian leap years correctly.

## Installation

1. **Download or clone** this folder.
2. Open Chrome and go to `chrome://extensions/`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select this folder (the one containing `manifest.json`).
5. The extension is active on all sites. For less impact, you can restrict it to your Metabase URL (see **Optional: Restrict to Metabase** below).

## Usage

1. Open your **Metabase** instance and go to any screen that has date filters or date inputs (e.g. question filters, dashboard filters, date range pickers).
2. When the extension finds a date-related input, it adds a small section below it:
   - **Label**: "تاریخ شمسی (Jalali)"
   - **Text field**: for the Jalali date.
3. Enter a Jalali date in one of these forms:
   - `1402/01/15` or `1402-01-15` or `1402.01.15`
   - `14020115` (8 digits)
   - Persian digits: `۱۴۰۲/۰۱/۱۵`
4. Press **Enter** or leave the field (**blur**); the extension converts to Gregorian and writes the value into the Metabase date field above.
5. Use Metabase as usual (submit filters, run questions, etc.); the value is the same as if you had picked the date in the normal calendar.

## Accepted Jalali formats

| Format     | Example        |
|-----------|----------------|
| Slash     | `1402/01/15`   |
| Dash      | `1402-01-15`   |
| Dot       | `1402.01.15`   |
| 8 digits  | `14020115`     |
| Persian   | `۱۴۰۲/۰۱/۱۵`   |

Invalid or out-of-range dates show an error message under the input; the Metabase field is not changed.

## Optional: Restrict to Metabase

To run the extension only on your Metabase host:

1. Open `manifest.json`.
2. Replace the `"matches": ["<all_urls>"]` in `content_scripts` with your Metabase base URL, for example:
   - `"matches": ["https://metabase.yourcompany.com/*"]`
   - or `"matches": ["https://*.metabase.example.com/*"]` for a subdomain pattern.

Save the file and reload the extension in `chrome://extensions/`.

## Technical notes

- **Conversion**: Jalali ↔ Gregorian uses an algorithm in the style of Borkowski/jalaali-js, implemented in `jalali-converter.js`. Valid range is roughly 1800–2256 Gregorian.
- **DOM**: The content script looks for `input[type="date"]` and for text inputs that look like date fields (e.g. placeholders or classes containing "date", "Date", "Calendar", "DatePicker"). A MutationObserver runs so that date inputs added later (e.g. in modals) also get the Jalali field.
- **Events**: After setting the value, the script dispatches `input` and `change` on the target field so Metabase/React see the update.
- **Icons**: The manifest does not include icons. You can add `icons/icon16.png`, `icons/icon48.png`, and `icons/icon128.png` and an `"icons"` entry in `manifest.json` if you want a custom icon in the toolbar.

## File layout

```
├── manifest.json        # Manifest V3
├── jalali-converter.js  # Jalali ↔ Gregorian conversion and parsing
├── content.js           # Detects date inputs, injects Jalali UI, converts and fills
├── content.css          # Styles for the Jalali input block
└── README.md            # This file
```

## Error handling

- **Invalid Jalali string**: Message under the field: *"Invalid date. Use 1402/01/15 or ۱۴۰۲/۰۱/۱۵"*; the Metabase field is unchanged.
- **Out-of-range year**: Treated as invalid (supported range in code is 1–3177 Jalali).
- **Invalid day for month**: Treated as invalid (e.g. 31 in month 12 in a non-leap year).
- If `JalaliConverter` is missing (e.g. script load order), the content script exits without injecting UI.

## License

Use and modify as you like. Conversion logic is based on established calendar algorithms (e.g. jalaali-js / Borkowski-style).
