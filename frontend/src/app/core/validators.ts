// /** Account rules. Keep in step with backend/src/utils/validators.js (the server checks them again). */
// export const EMAIL_DOMAIN = 'fiscaiwatch.local';
// export const PASSWORD_MESSAGE =
//   'Invalid password. Use at least 8 characters with letters, numbers and one special character (@ # $ % & * ! ?), and no spaces. Example: XYZ@1234';

// const PASSWORD_RX = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[@#$%&*!?])[A-Za-z\d@#$%&*!?]{8,64}$/;
// const BASIC_EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// export const headEmail = (code: string) => `${code.toLowerCase()}.head@${EMAIL_DOMAIN}`;

// /** Returns an error message, or '' when the email is fine for this role and department. */
// export function emailError(email: string, role: string, dept: { code: string; name: string } | undefined): string {
//   const e = (email || '').trim().toLowerCase();
//   if (!e) return '';
//   if (!BASIC_EMAIL_RX.test(e)) return 'Invalid Email';
//   if (role === 'department_head') {
//     if (!dept) return 'Choose a department first';
//     if (e !== headEmail(dept.code)) return `Invalid Email. For ${dept.name} it must be ${headEmail(dept.code)}`;
//   }
//   return '';
// }

// export const passwordError = (pw: string) => (!pw || PASSWORD_RX.test(pw) ? '' : PASSWORD_MESSAGE);


/** Account rules. Keep in step with backend/src/utils/validators.js (the server checks them again). */
export const EMAIL_DOMAIN = 'fiscaiwatch.gov.in';
export const PASSWORD_MESSAGE =
  'Invalid password. Start with a capital letter, then lowercase letters, then one special character (@ # $ % & * ! ?) and at least 3 digits. Example: Xyz@123';

const PASSWORD_RX = /^(?=.{7,64}$)[A-Z][a-z]{2,}[@#$%&*!?]\d{3,}$/;
const BASIC_EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const headEmail = (code: string) => `${code.toLowerCase()}.head@${EMAIL_DOMAIN}`;

/** Returns an error message, or '' when the email is fine for this role and department. */
export function emailError(email: string, role: string, dept: { code: string; name: string } | undefined): string {
  const e = (email || '').trim().toLowerCase();
  if (!e) return '';
  if (!BASIC_EMAIL_RX.test(e)) return 'Invalid Email';
  if (!e.endsWith(`@${EMAIL_DOMAIN}`)) return `Invalid Email. Use an address ending in @${EMAIL_DOMAIN}`;
  if (role === 'department_head') {
    if (!dept) return 'Choose a department first';
    if (e !== headEmail(dept.code)) return `Invalid Email. For ${dept.name} it must be ${headEmail(dept.code)}`;
  }
  return '';
}

export const passwordError = (pw: string) => (!pw || PASSWORD_RX.test(pw) ? '' : PASSWORD_MESSAGE);