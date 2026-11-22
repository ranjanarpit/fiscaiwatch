'use strict';
/** Shared account rules (the Angular form applies the same checks in frontend/src/app/core/validators.ts). */

const EMAIL_DOMAIN = 'fiscaiwatch.gov.in';
const PASSWORD_MESSAGE =
  'Invalid password. Start with a capital letter, then lowercase letters, then one special character (@ # $ % & * ! ?) and at least 3 digits. Example: Xyz@123';

const PASSWORD_RX = /^(?=.{7,64}$)[A-Z][a-z]{2,}[@#$%&*!?]\d{3,}$/;
const BASIC_EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const headEmail = (code) => `${String(code).toLowerCase()}.head@${EMAIL_DOMAIN}`;

/** Returns an error message, or null when the email is acceptable for this role/department. */
function emailError(email, role, department) {
  const e = String(email || '').trim().toLowerCase();
  if (!BASIC_EMAIL_RX.test(e)) return 'Invalid Email';
  if (!e.endsWith(`@${EMAIL_DOMAIN}`)) return `Invalid Email. Use an address ending in @${EMAIL_DOMAIN}`;
  if (role === 'department_head') {
    if (!department) return 'Choose a department first';
    if (e !== headEmail(department.code)) return `Invalid Email. For ${department.name} it must be ${headEmail(department.code)}`;
  }
  return null;
}

const passwordError = (pw) => (PASSWORD_RX.test(String(pw || '')) ? null : PASSWORD_MESSAGE);

module.exports = { EMAIL_DOMAIN, PASSWORD_MESSAGE, PASSWORD_RX, headEmail, emailError, passwordError };