export function normalizeEthiopianPhone(value) {
  let digits = String(value || '').replace(/[\s()-]/g, '');
  if (digits.startsWith('+251')) digits = digits.slice(4);
  else if (digits.startsWith('251')) digits = digits.slice(3);
  else if (digits.startsWith('0')) digits = digits.slice(1);
  if (!/^[79]\d{8}$/.test(digits)) throw new Error('Enter a valid Ethiopian mobile number starting with 9 or 7.');
  return `+251${digits}`;
}

export function validatePhoneSignup(name, password) {
  const fullName = String(name || '').trim().replace(/\s+/g, ' ');
  if (fullName.length < 2 || fullName.length > 40 || /[\u0000-\u001f\u007f]/u.test(fullName)) throw new Error('Full name must be 2 to 40 characters.');
  if (String(password || '').length < 8) throw new Error('Use a password with at least 8 characters.');
  return fullName;
}
