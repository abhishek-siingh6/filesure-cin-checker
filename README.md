# CIN & LLPIN Checker

A fast, client-side web application for validating and decoding Indian **Corporate Identity Numbers (CIN)** and **LLP Identification Numbers (LLPIN)** — built for CAs, lawyers, and business owners.

## Features

- **Bulk Paste & Instant Decode:** Paste 1 or 5,000+ CINs and LLPINs (one per line) and get instant results.
- **Exact Error Diagnostics:** When an identifier is invalid, it pinpoints the exact segment and reason (length, listing flag, NIC code, MCA state/UT code, incorporation year, company type, ROC number, or LLPIN format).
- **Decoded Fields:**
  - Valid / Invalid status
  - Entity kind (Company or LLP)
  - Listing status (Listed / Unlisted)
  - State / UT of registration
  - Year of incorporation
  - Company type (Public, Private, One Person Company, Government of India, State Government, Foreign Subsidiary, Not-for-Profit, etc.)
  - 2-digit NIC industry sector & 6-digit ROC registration number
- **Filter, Search & Export:** Filter by All / Valid / Invalid / Companies / LLPs, search across any field, and export filtered results to CSV.
- **Responsive & Accessible:** Desktop data table, mobile card layout, light/dark theme toggle, and zero external dependencies.

## Project Structure

- `index.html` — Semantic HTML5 page structure
- `styles.css` — Responsive styles with light/dark theme support
- `src/data.js` — MCA State/UT codes, Company Type codes, and NIC 2-digit industry divisions
- `src/parser.js` — Pure validation and decoding engine for CIN and LLPIN
- `src/app.js` — UI controller, filtering, search, and CSV export
