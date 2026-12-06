import { test } from "node:test";
import assert from "node:assert/strict";
import { canManageStaff, creatableRoles } from "./peran";

const owner = { id: "o", role: "SUPERADMIN" as const };
const admin = { id: "a", role: "ADMIN" as const };
const admin2 = { id: "a2", role: "ADMIN" as const };
const guru = { id: "g", role: "PELATIH" as const };

test("Super Admin mengelola semua admin dan guru, tetapi akun pemilik hanya oleh dirinya", () => {
  assert.equal(canManageStaff(owner, admin), true);
  assert.equal(canManageStaff(owner, guru), true);
  assert.equal(canManageStaff(owner, owner), true);
  assert.equal(canManageStaff(admin, owner), false);
});

test("Admin operasional hanya mengelola guru dan dirinya sendiri", () => {
  assert.equal(canManageStaff(admin, guru), true);
  assert.equal(canManageStaff(admin, admin), true);
  assert.equal(canManageStaff(admin, admin2), false);
  assert.equal(canManageStaff(guru, guru), false);
});

test("Hanya Super Admin yang bisa membuat akun admin", () => {
  assert.deepEqual(creatableRoles("SUPERADMIN"), ["PELATIH", "ADMIN"]);
  assert.deepEqual(creatableRoles("ADMIN"), ["PELATIH"]);
});
