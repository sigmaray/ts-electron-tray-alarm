import { test, expect, _electron as electron, Page } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

test('backs up malformed settings and shows a recovery warning in the app', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tray-alarm-recovery-e2e-'));
  const settingsPath = path.join(root, 'settings.json');
  const damagedContents = '{ "alarms": [';
  fs.writeFileSync(settingsPath, damagedContents);

  const electronApp = await electron.launch({
    executablePath: require('electron'),
    args: ['--no-sandbox', path.join(__dirname, '../../dist/main.js')],
    env: {
      ...process.env,
      ELECTRON_DISABLE_SANDBOX: '1',
      ALLOW_ONLY_ONE_INSTANCE: 'false',
      ALARM_SETTINGS_PATH: settingsPath,
    },
  });

  try {
    await expect.poll(() => electronApp.windows().some(page => page.url().includes('index.html'))).toBe(true);
    const window: Page = electronApp.windows().find(page => page.url().includes('index.html'))!;
    await window.waitForLoadState('domcontentloaded');
    await electronApp.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows().find(item => item.webContents.getURL().includes('index.html'))?.show();
    });

    const warning = window.locator('#settingsRecoveryWarning');
    await expect(warning).toBeVisible();
    await expect(warning).toContainText('Settings could not be read');

    const backupName = fs.readdirSync(root).find(name => name.startsWith('settings.json.corrupt-'));
    expect(backupName).toBeTruthy();
    expect(fs.readFileSync(path.join(root, backupName!), 'utf8')).toBe(damagedContents);

    await window.getByRole('button', { name: 'Add custom alarm' }).click();
    await window.locator('#alarmOptionsMinute').fill('30');
    await window.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(window.locator('.alarm-item')).toHaveCount(1);
    await expect.poll(() => JSON.parse(fs.readFileSync(settingsPath, 'utf8')).alarms.length).toBe(1);
    expect(fs.readFileSync(path.join(root, backupName!), 'utf8')).toBe(damagedContents);

    fs.renameSync(settingsPath, `${settingsPath}.saved`);
    fs.mkdirSync(settingsPath);
    await window.getByRole('button', { name: 'Add custom alarm' }).click();
    await window.locator('#alarmOptionsMinute').fill('31');
    const saveError = window.waitForEvent('dialog');
    const saveClick = window.getByRole('button', { name: 'Save', exact: true }).click();
    const dialog = await saveError;
    expect(dialog.message()).toContain('Could not save settings to disk');
    expect(dialog.message()).toContain('alarm was not added');
    await dialog.accept();
    await saveClick;
    await expect(window.locator('.alarm-item')).toHaveCount(1);
    await window.locator('#alarmOptionsCancelBtn').click();

    const settingsWindowPromise = electronApp.waitForEvent('window');
    await window.getByRole('button', { name: 'Settings' }).click();
    const settingsWindow = await settingsWindowPromise;
    await settingsWindow.waitForLoadState('domcontentloaded');
    await settingsWindow.locator('#settingsTimezone').selectOption('Europe/Minsk');
    await settingsWindow.locator('#settingsApply').click();
    await expect(settingsWindow.locator('#settingsStatus')).toContainText('The time zone was not changed');
  } finally {
    await electronApp.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
