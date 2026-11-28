const test = require('node:test');
const assert = require('node:assert/strict');
const { registerIpcHandlers } = require('../../dist/ipc-handlers.js');

function createHarness(saveSettings = () => true) {
  let alarms = [];
  let timezonePref = null;
  const channels = new Map();
  const ipc = {
    handle: (name, handler) => channels.set(name, handler),
    on: (name, handler) => channels.set(name, handler),
  };
  const noop = () => {};
  const dependencies = {
    getAlarms: () => alarms,
    setAlarms: value => { alarms = value; },
    saveSettings,
    updateTrayIcon: noop,
    sendAlarmsToRenderer: noop,
    minimizeWindow: noop,
    trayClick: noop,
    toggleCountdownWindow: noop,
    destroyCountdownWindow: noop,
    showCountdownWindowMenu: noop,
    stopBlinking: noop,
    postponeAlarm: () => ({ ok: true }),
    previewAlarm: noop,
    closeAlarmPreview: noop,
    closeAlarmCreationWindow: noop,
    notifyAlarmDismissed: noop,
    openSettingsWindow: noop,
    requestQuit: noop,
    getAppPreferences: () => ({ confirmQuit: true, countdownFormat: 'compact', countdownMenuButtonVisible: true, countdownFontSize: 15 }),
    saveAppPreferences: () => ({ ok: true }),
    notifyTimezoneUpdated: noop,
    getEffectiveTimezone: () => timezonePref ?? 'UTC',
    getTimezonePref: () => timezonePref,
    setTimezonePref: value => { timezonePref = value; },
    getSettingsLoadWarning: () => null,
  };
  registerIpcHandlers(dependencies, ipc);
  return { channels, getAlarms: () => alarms, setAlarms: value => { alarms = value; }, getTimezone: () => timezonePref };
}

test('hourly alarms with stale dates can be created and edited', () => {
  const { channels, getAlarms } = createHarness();
  const hourly = {
    id: 'hourly-1', hour: 0, minute: 15, second: 0,
    enabled: true, recurring: true, frequency: 'hourly',
    scheduledDate: '2020-01-01',
  };

  const added = channels.get('alarm-add')({}, hourly);
  assert.deepEqual(added, { ok: true });
  assert.equal(getAlarms()[0].frequency, 'hourly');
  assert.ok(getAlarms()[0].scheduledAt > Date.now());

  const updated = channels.get('alarm-update')({}, {
    ...getAlarms()[0], scheduledDate: '2020-01-01', scheduledAt: undefined,
  });
  assert.deepEqual(updated, { ok: true });
  assert.ok(getAlarms()[0].scheduledAt > Date.now());
});

test('one-time alarms still reject a selected date in the past', () => {
  const { channels } = createHarness();
  const result = channels.get('alarm-add')({}, {
    id: 'past-once', hour: 8, minute: 0, second: 0,
    enabled: true, recurring: false, frequency: 'once',
    scheduledDate: '2020-01-01',
  });
  assert.deepEqual(result, { ok: false, error: 'Choose a future date and time.' });
});

test('failed alarm add, update, and delete saves restore the previous in-memory alarms', () => {
  const { channels, getAlarms, setAlarms } = createHarness(() => false);
  const original = {
    id: 'alarm-existing', hour: 8, minute: 30, second: 0,
    enabled: true, recurring: false,
  };
  setAlarms([original]);

  const addResult = channels.get('alarm-add')({}, {
    id: 'alarm-new', hour: 9, minute: 30, second: 0, enabled: true, recurring: false,
  });
  assert.equal(addResult.ok, false);
  assert.match(addResult.error, /not added/);
  assert.deepEqual(getAlarms(), [original]);

  const updateResult = channels.get('alarm-update')({}, { ...original, minute: 45 });
  assert.equal(updateResult.ok, false);
  assert.match(updateResult.error, /not changed/);
  assert.deepEqual(getAlarms(), [original]);

  const deleteResult = channels.get('alarm-delete')({}, original.id);
  assert.equal(deleteResult.ok, false);
  assert.match(deleteResult.error, /not deleted/);
  assert.deepEqual(getAlarms(), [original]);
});

test('failed time-zone save restores the previous time zone and alarm schedule', () => {
  const { channels, getAlarms, setAlarms, getTimezone } = createHarness(() => false);
  const original = {
    id: 'alarm-timezone', hour: 8, minute: 30, second: 0,
    enabled: true, recurring: true, frequency: 'daily',
    scheduledAt: Date.parse('2026-12-01T08:30:00.000Z'), scheduledDate: '2026-12-01',
  };
  setAlarms([original]);

  const result = channels.get('set-timezone')({}, 'Europe/Minsk');

  assert.equal(result.ok, false);
  assert.match(result.error, /time zone was not changed/);
  assert.equal(getTimezone(), null);
  assert.deepEqual(getAlarms(), [original]);
});
