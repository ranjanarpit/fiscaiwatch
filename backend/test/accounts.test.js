'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { emailError, passwordError, headEmail } = require('../src/utils/validators');

const mod = { name: 'Ministry of Defence', code: 'MOD' };

test('department head email must be <code>.head@fiscaiwatch.gov.in', () => {
  assert.equal(headEmail('MOD'), 'mod.head@fiscaiwatch.gov.in');
  assert.equal(emailError('mod.head@fiscaiwatch.gov.in', 'department_head', mod), null);
  assert.equal(emailError('MOD.Head@FiscAIWatch.gov.in', 'department_head', mod), null);
  assert.match(emailError('rly.head@fiscaiwatch.gov.in', 'department_head', mod), /^Invalid Email/);
  assert.match(emailError('mod.head@gmail.com', 'department_head', mod), /^Invalid Email/);
  assert.equal(emailError('nonsense', 'department_head', mod), 'Invalid Email');
});

test('other roles only need a well-formed email', () => {
  assert.equal(emailError('admin@fiscaiwatch.gov.in', 'admin', null), null);
  assert.match(emailError('admin@fiscaiwatch.local', 'admin', null), /^Invalid Email/);
  assert.match(emailError('admin@gmail.com', 'finance_officer', null), /^Invalid Email/);
  assert.equal(emailError('admin', 'admin', null), 'Invalid Email');
});

test('password is Capital + lowercase letters + special character + digits, like Xyz@123', () => {
  assert.equal(passwordError('Xyz@123'), null);
  assert.equal(passwordError('Budget@2026'), null);
  for (const bad of ['XYZ@123', 'xyz@123', 'Xyz123', 'Xyz@12', 'Xy@123', 'Xyz@abc', 'Xyz @123', '12345678@', 'Xyz@123x']) assert.ok(passwordError(bad), bad);
});