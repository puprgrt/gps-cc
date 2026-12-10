const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const whatsappClient = require('./WhatsAppClient');

function makeTempSessionDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'wa-auth-test-'));
}

test('clearSessionAuth clears session files while preserving directory and safeSaveCreds prevents ENOENT crash', async () => {
  const tmpDir = makeTempSessionDir();
  const origLoggedOut = whatsappClient.isExplicitlyLoggedOut;
  const origEpoch = whatsappClient.authSessionEpoch;
  const origAddLog = whatsappClient.addLog;

  try {
    whatsappClient.addLog = async () => {};
    fs.writeFileSync(path.join(tmpDir, 'creds.json'), '{}', 'utf8');
    fs.writeFileSync(path.join(tmpDir, 'app-state.json'), '{}', 'utf8');

    const activeEpoch = ++whatsappClient.authSessionEpoch;
    whatsappClient.isExplicitlyLoggedOut = false;

    let writeAttempts = 0;
    const rawSaveCreds = async () => {
      writeAttempts += 1;
      // Simulate Node fs.promises.writeFile throwing ENOENT if folder were missing
      const target = path.join(tmpDir, 'creds.json');
      if (!fs.existsSync(tmpDir)) {
        const err = new Error(`ENOENT: no such file or directory, open '${target}'`);
        err.code = 'ENOENT';
        throw err;
      }
      fs.writeFileSync(target, '{"ok":true}', 'utf8');
    };

    const rawKeysSet = async () => {
      fs.writeFileSync(path.join(tmpDir, 'key-1.json'), '{"k":1}', 'utf8');
    };

    const safe = whatsappClient.createSafeAuthState(
      { creds: {}, keys: { get: async () => ({}), set: rawKeysSet } },
      rawSaveCreds,
      activeEpoch,
      tmpDir
    );

    // 1. Even if directory was externally deleted mid-flight, safeSaveCreds recreates dir & succeeds
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await safe.saveCreds();
    assert.equal(fs.existsSync(path.join(tmpDir, 'creds.json')), true);
    assert.equal(writeAttempts, 1);

    // 2. clearSessionAuth removes files but preserves directory
    whatsappClient.clearSessionAuth(tmpDir);
    assert.equal(fs.existsSync(tmpDir), true);
    assert.equal(fs.readdirSync(tmpDir).length, 0);

    // 3. Stale socket saveCreds / keys.set after clearSessionAuth is safely ignored (no ENOENT, no stale file)
    await safe.saveCreds();
    await safe.state.keys.set({ 'app-state': { '1': { ok: true } } });
    assert.equal(fs.readdirSync(tmpDir).length, 0);
    assert.equal(writeAttempts, 1);
  } finally {
    whatsappClient.isExplicitlyLoggedOut = origLoggedOut;
    whatsappClient.authSessionEpoch = origEpoch;
    whatsappClient.addLog = origAddLog;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
