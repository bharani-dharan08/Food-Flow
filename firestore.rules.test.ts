import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesText = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

test('firestore.rules enforces default deny and covers every blueprint collection', () => {
  assert.ok(rulesText.includes('match /{document=**} {\n      allow read, write: if false;\n    }'));
  const expectedMatches = [
    'match /users/{userId}',
    'match /admins/{userId}',
    'match /restaurants/{restaurantId}',
    'match /menus/{menuId}',
    'match /orders/{orderId}',
    'match /events/{eventId}',
    'match /deliveryAssignments/{assignmentId}',
    'match /groupOrders/{groupId}',
    'match /members/{memberUid}',
    'match /mealPlans/{planId}',
    'match /surplusListings/{listingId}',
    'match /supportTickets/{ticketId}',
    'match /refundRequests/{refundId}',
    'match /platformSettings/{settingId}',
    'match /auditEvents/{eventId}',
  ];
  for (const m of expectedMatches) {
    assert.ok(rulesText.includes(m), `Missing match block: ${m}`);
  }
  assert.ok(Object.keys(blueprint.firestore).length >= 15);
});

test('firestore.rules prevents self-promotion, unverified email admin spoof, and audit mutation', () => {
  assert.ok(rulesText.includes("incoming().role == 'customer'"));
  assert.ok(rulesText.includes('incoming().role == existing().role'));
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesText.includes("match /auditEvents/{eventId}"));
  assert.ok(rulesText.includes('allow update, delete: if false;'));
  assert.ok(rulesText.includes("!('deliveryPartnerUid' in incoming())"));
});
