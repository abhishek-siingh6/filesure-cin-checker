import {
  LISTING_STATUS,
  STATE_CODES,
  COMPANY_TYPES,
  NIC_DIVISIONS,
} from './data.js';

const MIN_INCORP_YEAR = 1850;
const CURRENT_YEAR = new Date().getFullYear();

/**
 * Parse and validate a single CIN or LLPIN string.
 * Returns a structured object with decoded fields or exact error diagnostics.
 */
export function parseIdentifier(rawInput, lineNumber = 1) {
  const raw = rawInput.trim();
  const normalized = raw.toUpperCase();

  if (!normalized) {
    return null;
  }

  // Detect if it looks like an LLPIN (short, or has a hyphen, or <= 10 chars)
  const looksLikeLLPIN =
    normalized.includes('-') ||
    (/^[A-Z]{1,4}-?\d{0,5}$/.test(normalized) && normalized.length <= 10);

  if (looksLikeLLPIN) {
    return parseLLPIN(raw, normalized, lineNumber);
  }

  return parseCIN(raw, normalized, lineNumber);
}

function parseLLPIN(raw, normalized, lineNumber) {
  const errors = [];
  const compact = normalized.replace(/-/g, '');

  // Standard LLPIN format: AAA-1234 (3 letters + hyphen + 4 digits)
  const hasHyphen = normalized.includes('-');
  if (hasHyphen) {
    const parts = normalized.split('-');
    if (parts.length !== 2) {
      errors.push('LLPIN must contain at most one hyphen (format: AAA-1234).');
    } else {
      const [prefix, digits] = parts;
      if (!/^[A-Z]{3}$/.test(prefix)) {
        errors.push(`Prefix "${prefix || '(empty)'}" must be exactly 3 letters (A–Z).`);
      }
      if (!/^\d{4}$/.test(digits)) {
        errors.push(`Suffix "${digits || '(empty)'}" must be exactly 4 digits (0–9).`);
      }
    }
  } else {
    if (!/^[A-Z]{3}\d{4}$/.test(compact)) {
      errors.push(
        `Invalid LLPIN "${raw}". Expected 3 letters followed by a hyphen and 4 digits (e.g., AAA-1234).`
      );
    }
  }

  const isValid = errors.length === 0;
  const formatted = isValid
    ? `${compact.slice(0, 3)}-${compact.slice(3, 7)}`
    : normalized;

  return {
    lineNumber,
    raw,
    normalized: formatted,
    valid: isValid,
    entityKind: 'LLP',
    listingStatus: 'Unlisted (LLPs cannot be listed)',
    state: 'Not encoded in LLPIN',
    stateCode: null,
    year: 'Not encoded in LLPIN',
    companyType: 'Limited Liability Partnership (LLP)',
    companyTypeCode: 'LLP',
    nicCode: null,
    nicSector: null,
    rocNumber: null,
    errors,
  };
}

function parseCIN(raw, normalized, lineNumber) {
  const errors = [];

  if (/[^A-Z0-9]/.test(normalized)) {
    errors.push('CIN must contain only letters (A–Z) and digits (0–9), with no spaces or symbols.');
  }

  if (normalized.length !== 21) {
    errors.push(
      `Expected 21 characters for a CIN, but got ${normalized.length}.`
    );
  }

  // Extract segments safely even if length != 21 so we can report all issues
  const listingChar = normalized.slice(0, 1);
  const nicCode = normalized.slice(1, 6);
  const stateCode = normalized.slice(6, 8);
  const yearStr = normalized.slice(8, 12);
  const typeCode = normalized.slice(12, 15);
  const rocNumber = normalized.slice(15, 21);

  // 1. Listing status
  const listingStatus = LISTING_STATUS[listingChar] || null;
  if (normalized.length >= 1 && !listingStatus) {
    errors.push(
      `Position 1 ("${listingChar}") must be "L" (Listed) or "U" (Unlisted).`
    );
  }

  // 2. NIC 5-digit industry code
  if (nicCode.length === 5 && !/^\d{5}$/.test(nicCode)) {
    errors.push(
      `Positions 2–6 ("${nicCode}") must be a 5-digit NIC industry code.`
    );
  }

  // 3. State code
  const stateName = STATE_CODES[stateCode] || null;
  if (stateCode.length === 2 && !stateName) {
    errors.push(
      `Positions 7–8 ("${stateCode}") is not a recognized MCA State/UT code.`
    );
  }

  // 4. Year of incorporation
  let validYear = null;
  if (yearStr.length === 4) {
    if (!/^\d{4}$/.test(yearStr)) {
      errors.push(
        `Positions 9–12 ("${yearStr}") must be a 4-digit incorporation year.`
      );
    } else {
      const yr = Number(yearStr);
      if (yr < MIN_INCORP_YEAR || yr > CURRENT_YEAR) {
        errors.push(
          `Incorporation year ${yr} is out of valid range (${MIN_INCORP_YEAR}–${CURRENT_YEAR}).`
        );
      } else {
        validYear = yr;
      }
    }
  }

  // 5. Company type
  const companyType = COMPANY_TYPES[typeCode] || null;
  if (typeCode.length === 3 && !companyType) {
    errors.push(
      `Positions 13–15 ("${typeCode}") is not a recognized MCA company type (e.g., PLC, PTC, OPC, GOI, SGC).`
    );
  }

  // 6. ROC registration number
  if (rocNumber.length === 6 && !/^\d{6}$/.test(rocNumber)) {
    errors.push(
      `Positions 16–21 ("${rocNumber}") must be a 6-digit ROC registration number.`
    );
  }

  const nicDivision = nicCode.slice(0, 2);
  const nicSector = NIC_DIVISIONS[nicDivision] || null;

  return {
    lineNumber,
    raw,
    normalized,
    valid: errors.length === 0,
    entityKind: 'Company',
    listingStatus: listingStatus || 'Unknown',
    state: stateName || 'Unknown',
    stateCode: stateName ? stateCode : null,
    year: validYear !== null ? String(validYear) : 'Invalid',
    companyType: companyType || 'Unknown',
    companyTypeCode: companyType ? typeCode : null,
    nicCode: /^\d{5}$/.test(nicCode) ? nicCode : null,
    nicSector,
    rocNumber: /^\d{6}$/.test(rocNumber) ? rocNumber : null,
    errors,
  };
}

/**
 * Parse a multi-line string of CINs and LLPINs.
 */
export function parseBatch(text) {
  const lines = text.split(/\r?\n/);
  const results = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    const parsed = parseIdentifier(trimmed, i + 1);
    if (parsed) {
      results.push(parsed);
    }
  }

  return results;
}
