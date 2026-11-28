import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';

export interface Alarm {
  id: string;
  hour: number;
  minute: number;
  second: number;
  enabled: boolean;
  recurring: boolean;
  frequency?: 'once' | 'daily' | 'hourly';
  notificationMode?: 'system' | 'window' | 'both';
  postponeMinutes?: number;
  sound?: 'classic' | 'digital' | 'gentle' | 'none';
  scheduledAt?: number;
  scheduledDate?: string;
  dateExplicit?: boolean;
  message?: string;
  completed?: boolean;
}

export interface AppSettings {
  alarms: Alarm[];
  countdownWindowVisible: boolean;
  countdownWindowPosition?: CountdownWindowPosition;
  timezone?: string | null;
  confirmQuit?: boolean;
  countdownFormat?: 'compact' | 'clock' | 'seconds';
  countdownMenuButtonVisible?: boolean;
  countdownFontSize?: number;
  trayIconColor?: string;
  countdownBackgroundColor?: string;
  mainWindowBackgroundColor?: string;
  sectionHeaderBackgroundColor?: string;
  sectionBackgroundColor?: string;
}

export interface CountdownWindowPosition {
  displayId: string;
  displayLabel?: string;
  displayBounds?: { x: number; y: number; width: number; height: number };
  x: number;
  y: number;
}

export interface SettingsPaths {
  isPackaged: boolean;
  appPath: string;
  resourcesPath: string;
  userDataPath: string;
  overridePath?: string;
}

export const DEFAULT_SETTINGS: AppSettings = { alarms: [], countdownWindowVisible: true };

export const DEFAULT_TRAY_ICON_COLOR = '#5b7fa6';
export const DEFAULT_COUNTDOWN_BACKGROUND_COLOR = '#5b7fa6';
export const DEFAULT_MAIN_WINDOW_BACKGROUND_COLOR = '#f8f9fa';
export const DEFAULT_SECTION_HEADER_BACKGROUND_COLOR = '#0d6efd';
export const DEFAULT_SECTION_BACKGROUND_COLOR = '#ffffff';

export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) return null;
  return value.toLowerCase();
}

function defaultSettings(): AppSettings {
  return { alarms: [], countdownWindowVisible: true };
}

function clampTimeUnit(value: unknown, min: number, max: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

const ALARM_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

function parseAlarm(raw: unknown): Alarm | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const item = raw as Record<string, unknown>;
  const candidateId = typeof item.id === 'string' ? item.id.trim() : '';
  const id = ALARM_ID_PATTERN.test(candidateId) ? candidateId : `alarm-${randomUUID()}`;
  const scheduledAt = typeof item.scheduledAt === 'number' && Number.isFinite(item.scheduledAt) && Math.abs(item.scheduledAt) <= 8.64e15
    ? item.scheduledAt
    : undefined;
  return {
    id,
    hour: clampTimeUnit(item.hour, 0, 23),
    minute: clampTimeUnit(item.minute, 0, 59),
    second: clampTimeUnit(item.second, 0, 59),
    enabled: item.enabled === true,
    recurring: item.recurring === true,
    ...(item.frequency === 'once' || item.frequency === 'daily' || item.frequency === 'hourly' ? { frequency: item.frequency } : {}),
    ...(item.notificationMode === 'system' || item.notificationMode === 'window' || item.notificationMode === 'both' ? { notificationMode: item.notificationMode } : {}),
    ...(Number.isInteger(item.postponeMinutes) && Number(item.postponeMinutes) >= 1 && Number(item.postponeMinutes) <= 60 ? { postponeMinutes: Number(item.postponeMinutes) } : {}),
    ...(item.sound === 'classic' || item.sound === 'digital' || item.sound === 'gentle' || item.sound === 'none' ? { sound: item.sound } : {}),
    ...(scheduledAt === undefined ? {} : { scheduledAt }),
    ...(isValidDate(item.scheduledDate) ? { scheduledDate: item.scheduledDate as string } : {}),
    ...(typeof item.dateExplicit === 'boolean'
      ? { dateExplicit: item.dateExplicit }
      : (isValidDate(item.scheduledDate) ? { dateExplicit: true } : {})),
    ...(typeof item.message === 'string' ? { message: item.message.slice(0, 500) } : {}),
    ...(item.completed === true ? { completed: true } : {}),
  };
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseAlarms(raw: unknown): Alarm[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  return raw.map(parseAlarm).filter((alarm): alarm is Alarm => {
    if (!alarm) return false;
    if (ids.has(alarm.id)) alarm.id = `alarm-${randomUUID()}`;
    ids.add(alarm.id);
    return true;
  });
}

export function normalizeTimeZone(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const timeZone = value.trim();
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return timeZone;
  } catch {
    return null;
  }
}

export function isValidAlarmPayload(value: unknown): value is Alarm {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const alarm = value as Record<string, unknown>;
  return typeof alarm.id === 'string'
    && ALARM_ID_PATTERN.test(alarm.id)
    && Number.isInteger(alarm.hour) && (alarm.hour as number) >= 0 && (alarm.hour as number) <= 23
    && Number.isInteger(alarm.minute) && (alarm.minute as number) >= 0 && (alarm.minute as number) <= 59
    && Number.isInteger(alarm.second) && (alarm.second as number) >= 0 && (alarm.second as number) <= 59
    && typeof alarm.enabled === 'boolean'
    && typeof alarm.recurring === 'boolean'
    && (alarm.frequency === undefined || alarm.frequency === 'once' || alarm.frequency === 'daily' || alarm.frequency === 'hourly')
    && (alarm.notificationMode === undefined || alarm.notificationMode === 'system' || alarm.notificationMode === 'window' || alarm.notificationMode === 'both')
    && (alarm.postponeMinutes === undefined || (Number.isInteger(alarm.postponeMinutes) && (alarm.postponeMinutes as number) >= 1 && (alarm.postponeMinutes as number) <= 60))
    && (alarm.sound === undefined || alarm.sound === 'classic' || alarm.sound === 'digital' || alarm.sound === 'gentle' || alarm.sound === 'none')
    && (alarm.scheduledAt === undefined || (typeof alarm.scheduledAt === 'number' && Number.isFinite(alarm.scheduledAt) && Math.abs(alarm.scheduledAt) <= 8.64e15))
    && (alarm.scheduledDate === undefined || isValidDate(alarm.scheduledDate))
    && (alarm.dateExplicit === undefined || typeof alarm.dateExplicit === 'boolean')
    && (alarm.message === undefined || (typeof alarm.message === 'string' && alarm.message.length <= 500))
    && (alarm.completed === undefined || typeof alarm.completed === 'boolean');
}

export function parseSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaultSettings();
  const value = raw as Record<string, unknown>;
  const rawPosition = value.countdownWindowPosition;
  const countdownWindowPosition = rawPosition && typeof rawPosition === 'object' && !Array.isArray(rawPosition)
    ? rawPosition as Record<string, unknown>
    : undefined;
  const validCountdownPosition = countdownWindowPosition
    && ((typeof countdownWindowPosition.displayId === 'number' && Number.isFinite(countdownWindowPosition.displayId))
      || (typeof countdownWindowPosition.displayId === 'string' && countdownWindowPosition.displayId.length <= 64))
    && Number.isSafeInteger(countdownWindowPosition.x)
    && Number.isSafeInteger(countdownWindowPosition.y)
    ? {
      displayId: String(countdownWindowPosition.displayId),
      ...(typeof countdownWindowPosition.displayLabel === 'string' && countdownWindowPosition.displayLabel.length <= 256
        ? { displayLabel: countdownWindowPosition.displayLabel }
        : {}),
      ...(isDisplayBounds(countdownWindowPosition.displayBounds)
        ? { displayBounds: countdownWindowPosition.displayBounds }
        : {}),
      x: countdownWindowPosition.x as number,
      y: countdownWindowPosition.y as number,
    }
    : undefined;
  return {
    alarms: parseAlarms(value.alarms),
    countdownWindowVisible: value.countdownWindowVisible !== false,
    ...(validCountdownPosition ? { countdownWindowPosition: validCountdownPosition } : {}),
    timezone: normalizeTimeZone(value.timezone) ?? undefined,
    ...(typeof value.confirmQuit === 'boolean' ? { confirmQuit: value.confirmQuit } : {}),
    ...(value.countdownFormat === 'compact' || value.countdownFormat === 'clock' || value.countdownFormat === 'seconds'
      ? { countdownFormat: value.countdownFormat }
      : {}),
    ...(typeof value.countdownMenuButtonVisible === 'boolean'
      ? { countdownMenuButtonVisible: value.countdownMenuButtonVisible }
      : {}),
    ...(Number.isInteger(value.countdownFontSize) && Number(value.countdownFontSize) >= 8 && Number(value.countdownFontSize) <= 32
      ? { countdownFontSize: Number(value.countdownFontSize) }
      : value.countdownFontSize === 'small'
        ? { countdownFontSize: 12 }
        : value.countdownFontSize === 'large'
          ? { countdownFontSize: 20 }
          : value.countdownFontSize === 'medium'
            ? { countdownFontSize: 15 }
            : {}),
    ...(normalizeHexColor(value.trayIconColor) ? { trayIconColor: normalizeHexColor(value.trayIconColor)! } : {}),
    ...(normalizeHexColor(value.countdownBackgroundColor) ? { countdownBackgroundColor: normalizeHexColor(value.countdownBackgroundColor)! } : {}),
    ...(normalizeHexColor(value.mainWindowBackgroundColor) ? { mainWindowBackgroundColor: normalizeHexColor(value.mainWindowBackgroundColor)! } : {}),
    ...(normalizeHexColor(value.sectionHeaderBackgroundColor) ? { sectionHeaderBackgroundColor: normalizeHexColor(value.sectionHeaderBackgroundColor)! } : {}),
    ...(normalizeHexColor(value.sectionBackgroundColor) ? { sectionBackgroundColor: normalizeHexColor(value.sectionBackgroundColor)! } : {}),
  };
}

function isDisplayBounds(value: unknown): value is { x: number; y: number; width: number; height: number } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const bounds = value as Record<string, unknown>;
  return Number.isSafeInteger(bounds.x) && Number.isSafeInteger(bounds.y)
    && Number.isSafeInteger(bounds.width) && Number.isSafeInteger(bounds.height)
    && (bounds.width as number) > 0 && (bounds.height as number) > 0;
}

/** Resolve storage, migrate the former app-directory file, and fall back from read-only portable installs. */
export function createSettingsStore(paths: SettingsPaths) {
  let fallbackPath: string | null = null;
  let loadWarning: string | null = null;
  let unrecoveredCorruptFile: string | null = null;
  const userDataFile = path.join(paths.userDataPath, 'settings.json');
  const getPath = (): string => {
    if (paths.overridePath) return paths.overridePath;
    if (fallbackPath) return fallbackPath;
    const marker = [path.join(paths.resourcesPath, 'portable-mode'), path.join(paths.appPath, 'portable-mode')]
      .find(candidate => fs.existsSync(candidate));
    if (marker) {
      const portableDirectory = path.dirname(marker);
      try {
        fs.accessSync(portableDirectory, fs.constants.W_OK);
        const portable = path.join(portableDirectory, 'settings.json');
        if (!fs.existsSync(portable) && fs.existsSync(userDataFile)) fs.copyFileSync(userDataFile, portable);
        return portable;
      } catch {
        return userDataFile;
      }
    }
    return userDataFile;
  };
  const migrateLegacy = (destination: string): void => {
    if (paths.overridePath) return;
    const legacyPaths = [path.join(paths.appPath, 'settings.json'), path.join(paths.appPath, 'dist', 'settings.json')];
    if (!fs.existsSync(destination)) {
      for (const legacy of legacyPaths) {
        if (destination === legacy || !fs.existsSync(legacy)) continue;
        try {
          fs.mkdirSync(path.dirname(destination), { recursive: true });
          fs.copyFileSync(legacy, destination);
          console.info(`[settings] Migrated settings from ${legacy} to ${destination}`);
          return;
        } catch (error) {
          console.warn(`[settings] Could not migrate legacy settings from ${legacy}`, error);
        }
      }
    }
  };
  const backupCorruptFile = (source: string): string => {
    const backupPath = `${source}.corrupt-${Date.now()}-${randomUUID()}`;
    fs.copyFileSync(source, backupPath, fs.constants.COPYFILE_EXCL);
    return backupPath;
  };
  return {
    getPath,
    getLoadWarning(): string | null { return loadWarning; },
    load(): AppSettings {
      let target = getPath();
      migrateLegacy(target);
      console.info(`[settings] Loading ${target} (exists: ${fs.existsSync(target)})`);
      if (!fs.existsSync(target)) {
        const defaults = defaultSettings();
        try {
          this.save(defaults);
        } catch (error) {
          loadWarning = 'Settings could not be initialized on disk. Changes may not persist until storage is writable.';
          console.error(`[settings] Could not initialize ${target}`, error);
        }
        return defaults;
      }
      try {
        const parsed = parseSettings(JSON.parse(fs.readFileSync(target, 'utf8')));
        console.info(`[settings] Loaded ${target}`);
        return parsed;
      } catch (error) {
        console.error(`[settings] Could not load ${target}`, error);
        unrecoveredCorruptFile = target;
        try {
          const backupPath = backupCorruptFile(target);
          unrecoveredCorruptFile = null;
          loadWarning = `Settings could not be read. A backup was saved as ${path.basename(backupPath)}; default settings were loaded.`;
        } catch (backupError) {
          loadWarning = 'Settings could not be read or backed up. The original file will be preserved until a backup can be created.';
          console.error(`[settings] Could not back up ${target}`, backupError);
        }
        return defaultSettings();
      }
    },
    save(settings: AppSettings): void {
      let target = getPath();
      migrateLegacy(target);
      if (unrecoveredCorruptFile) {
        try {
          const backupPath = backupCorruptFile(unrecoveredCorruptFile);
          loadWarning = `Settings could not be read. A backup was saved as ${path.basename(backupPath)}; default settings were loaded.`;
          unrecoveredCorruptFile = null;
        } catch (error) {
          console.error(`[settings] Could not back up ${unrecoveredCorruptFile}`, error);
          throw new Error('Could not back up the unreadable settings file; the original was preserved.');
        }
      }
      const contents = JSON.stringify(settings, null, 2);
      const writeAtomically = (destination: string): void => {
        const temporary = `${destination}.${process.pid}.${randomUUID()}.tmp`;
        try {
          fs.mkdirSync(path.dirname(destination), { recursive: true });
          fs.writeFileSync(temporary, contents, { encoding: 'utf8', flag: 'wx' });
          fs.renameSync(temporary, destination);
        } catch (error) {
          try { fs.unlinkSync(temporary); } catch { /* The temporary file may not have been created. */ }
          throw error;
        }
      };
      try {
        writeAtomically(target);
        console.info(`[settings] Saved ${target}`);
      } catch (error) {
        const portable = !paths.overridePath && target !== userDataFile
          && (fs.existsSync(path.join(paths.resourcesPath, 'portable-mode'))
            || fs.existsSync(path.join(paths.appPath, 'portable-mode')));
        if (portable) {
          console.warn(`[settings] Could not save portable settings at ${target}; using ${userDataFile}`, error);
          fallbackPath = userDataFile;
          target = userDataFile;
          try {
            writeAtomically(target);
            console.info(`[settings] Saved ${target}`);
            return;
          } catch (fallbackError) {
            console.error(`[settings] Could not save ${target}`, fallbackError);
            throw fallbackError;
          }
        }
        console.error(`[settings] Could not save ${target}`, error);
        throw error;
      }
    },
  };
}
