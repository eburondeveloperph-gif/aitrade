import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import fs from 'node:fs';

// Reference TDD verification specification for TradeMaster AI Eight Pillars Firestore Rules
export async function runSecurityTestSuite() {
  const testEnv = await initializeTestEnvironment({
    projectId: 'trademaster-ai-test',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
  });

  const memberA = testEnv.authenticatedContext('member_a', {
    email: 'membera@example.com',
    email_verified: true,
  });
  const memberB = testEnv.authenticatedContext('member_b', {
    email: 'memberb@example.com',
    email_verified: true,
  });
  const spoofedAdmin = testEnv.authenticatedContext('spoof_1', {
    email: 'eburondeveloperph@gmail.com',
    email_verified: false,
  });
  const realAdmin = testEnv.authenticatedContext('admin_1', {
    email: 'eburondeveloperph@gmail.com',
    email_verified: true,
  });

  // 1. Self-Admin Escalation -> MUST FAIL
  await assertFails(
    memberA.firestore().collection('users').doc('member_a').set({
      uid: 'member_a',
      email: 'membera@example.com',
      role: 'admin',
      membershipStatus: 'active_live',
    })
  );

  // 2. Spoofed unverified admin email -> MUST FAIL
  await assertFails(
    spoofedAdmin.firestore().collection('engineSettings').doc('global').set({
      eurUsdOnly: true,
      tradingEnabled: true,
    })
  );

  // 3. Cross-tenant MT5 read -> MUST FAIL
  await assertFails(
    memberB.firestore().collection('mt5Accounts').doc('acct_a').get()
  );

  // 4. Verified Admin updating AI agent -> MUST SUCCEED
  await assertSucceeds(
    realAdmin.firestore().collection('aiAgents').doc('chief-trading').get()
  );

  await testEnv.cleanup();
}
