'use strict';
/**
 * Verifies the role matrix straight from the Express routers (no database needed).
 * Source of truth is the project brief: "Admin creates budget allocation; Departments record expenditures".
 */
const test = require('node:test');
const assert = require('node:assert/strict');

const routers = {
  budgets: ['/api/budgets', require('../src/routes/budgets')],
  expenditures: ['/api/expenditures', require('../src/routes/expenditures')],
  alerts: ['/api/alerts', require('../src/routes/alerts')],
  admin: ['/api', require('../src/routes/admin')],
  owner: ['/api/owner', require('../src/routes/owner')],
};

/** Roles allowed on a route, or null when any signed-in user may call it. */
function rolesFor(name, method, path) {
  const [, router] = routers[name];
  const layer = router.stack.find((l) => l.route && l.route.path === path && l.route.methods[method]);
  assert.ok(layer, `route ${method.toUpperCase()} ${path} should exist in ${name}`);
  const guard = layer.route.stack.map((s) => s.handle).find((h) => h.roles);
  return guard ? guard.roles : null;
}

const sorted = (a) => (a ? [...a].sort() : a);

test('only Admin allocates funds (create / edit / delete budgets)', () => {
  assert.deepEqual(rolesFor('budgets', 'post', '/'), ['admin']);
  assert.deepEqual(rolesFor('budgets', 'put', '/:id'), ['admin']);
  assert.deepEqual(rolesFor('budgets', 'delete', '/:id'), ['admin']);
});

test('only a Department Head records expenditure', () => {
  assert.deepEqual(rolesFor('expenditures', 'post', '/'), ['department_head']);
});

test('only a Department Head edits a payment (own department only, checked in the route)', () => {
  assert.deepEqual(rolesFor('expenditures', 'put', '/:id'), ['department_head']);
});

test('Admin and the Department Head can delete a payment (Department Head: own department only)', () => {
  assert.deepEqual(rolesFor('expenditures', 'delete', '/:id'), ['admin', 'department_head']);
});

test('viewing is open to every signed-in role (data is then scoped by department)', () => {
  assert.equal(rolesFor('budgets', 'get', '/'), null);
  assert.equal(rolesFor('expenditures', 'get', '/'), null);
  assert.equal(rolesFor('alerts', 'get', '/'), null);
});

test('alert handling: any role acknowledges; Admin and Finance Officer resolve and run checks', () => {
  assert.equal(rolesFor('alerts', 'patch', '/:id/acknowledge'), null);
  assert.deepEqual(sorted(rolesFor('alerts', 'patch', '/:id/resolve')), ['admin', 'finance_officer']);
  assert.deepEqual(sorted(rolesFor('alerts', 'post', '/run')), ['admin', 'finance_officer']);
});

test('administration is Admin only: users, departments, thresholds, audit log', () => {
  assert.deepEqual(rolesFor('admin', 'post', '/users'), ['admin']);
  assert.deepEqual(rolesFor('admin', 'put', '/users/:id'), ['admin']);
  assert.deepEqual(rolesFor('admin', 'get', '/users'), ['admin']);
  assert.deepEqual(rolesFor('admin', 'post', '/departments'), ['admin']);
  assert.deepEqual(rolesFor('admin', 'put', '/settings/thresholds'), ['admin']);
  assert.deepEqual(rolesFor('admin', 'get', '/audit-logs'), ['admin']);
});
test('the owner can only list accounts and reset credentials', () => {
  assert.deepEqual(rolesFor('owner', 'get', '/users'), ['owner']);
  assert.deepEqual(rolesFor('owner', 'put', '/users/:id/credentials'), ['owner']);
  assert.equal(routers.owner[1].stack.filter((l) => l.route).length, 2);
});

test('the owner role cannot be assigned from the Admin screens', () => {
  assert.ok(!require('../src/models').ROLES.includes('owner'));
});