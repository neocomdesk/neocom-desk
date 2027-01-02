import { DISCORD_DEVICE_PREFIX, DISCORD_TOKEN_PREFIX } from './discordPersonalLink.js';
import { verifyEveAccessToken, type VerifyOptions } from './verifyEveToken.js';
import {
  MAX_ROWS_PER_CHARACTER,
  PROJECTION_HORIZON_MS,
  type DeviceDigest,
  type ProjectionRowInput,
} from './projectionRow.js';
import { parseQuietHours, type QuietHours } from './quietHours.js';
import { parseServerEvents, parseServerInputs, type ServerEventInputs } from './serverEvents.js';
import type { NearbyRouteRules } from './nearbyAlerts.js';
import { isPlainRecord, isRecord } from './guards.js';
import { HOUR_MS } from './timeConstants.js';
import { boundedString } from './communities.js';

export type { ProjectionRowInput };

export interface DeviceCharacterInput {
  characterId: number;
  accessToken: string;
  projectionRows: ProjectionRowInput[];
  eveTypes?: string[];
  serverEvents?: string[];
  serverInputs?: ServerEventInputs;
  digestEvents?: string[];
}

export const MAX_EVE_TYPES = 200;
const MAX_EVE_TYPE_LENGTH = 100;
export const MAX_CHARACTERS = 100;
const MAX_EVENT_ID_LENGTH = 256;
const MAX_TEXT_LENGTH = 1024;
const MAX_FCM_TOKEN_LENGTH = 4096;
const MAX_ACCESS_TOKEN_LENGTH = 16_384;
const OCCURRENCE_KEY_PATTERN = /^[A-Za-z0-9_:.-]{1,200}$/;
const CLOCK_SKEW_MS = 6 * HOUR_MS;
const MAX_DIGEST_DEFERRAL_MS = 49 * HOUR_MS;
const DIGEST_EVENTS = ['industryJobComplete', 'planetaryExtractionDone'];

export interface RegisterDeviceInput {
  deviceId: string;
  fcmToken: string;
  characters: DeviceCharacterInput[];
  quietHours?: QuietHours | null;
  routeRules?: NearbyRouteRules;
  digest?: DeviceDigest;
}

export interface DeviceRegistrationDoc {
  fcmToken: string;
  characterIds: number[];
}

export interface CharacterProjection {
  characterId: number;
  rows: ProjectionRowInput[];
  digestEvents?: string[];
}

export interface RegisterDeviceResult {
  registration: DeviceRegistrationDoc;
  rejected: number[];
  projections: CharacterProjection[];
  eveTypesByCharacter: Record<number, string[]>;
  serverEventsByCharacter: Record<number, string[]>;
  serverInputsByCharacter: Record<number, ServerEventInputs>;
}

function parseProjectionRow(raw: unknown, path: string, nowMs: number): ProjectionRowInput {
  if (!isRecord(raw)) throw new Error(`${path} must be an object`);
  const { occurrenceKey, fireAt, body, eveType, digestAt } = raw;
  const eventId = boundedString(raw.eventId, `${path}.eventId`, MAX_EVENT_ID_LENGTH);
  if (typeof occurrenceKey !== 'string' || !OCCURRENCE_KEY_PATTERN.test(occurrenceKey)) {
    throw new Error(
      `${path}.occurrenceKey must be 1-200 characters of A-Z, a-z, 0-9, _, :, . or -`
    );
  }
  if (typeof fireAt !== 'number' || !Number.isFinite(fireAt)) {
    throw new Error(`${path}.fireAt (number) is required`);
  }
  if (fireAt < nowMs - CLOCK_SKEW_MS || fireAt > nowMs + PROJECTION_HORIZON_MS + CLOCK_SKEW_MS) {
    throw new Error(`${path}.fireAt is outside the 72 h projection window`);
  }
  const title = boundedString(raw.title, `${path}.title`, MAX_TEXT_LENGTH);
  if (typeof body !== 'string' || body.length > MAX_TEXT_LENGTH) {
    throw new Error(`${path}.body (string of up to ${MAX_TEXT_LENGTH} characters) is required`);
  }
  if (
    eveType !== undefined &&
    (typeof eveType !== 'string' || eveType.length > MAX_EVE_TYPE_LENGTH)
  ) {
    throw new Error(
      `${path}.eveType, if present, must be a string of up to ${MAX_EVE_TYPE_LENGTH} characters`
    );
  }
  if (
    digestAt !== undefined &&
    (typeof digestAt !== 'number' ||
      !DIGEST_EVENTS.includes(eventId) ||
      !(digestAt >= fireAt && digestAt <= fireAt + MAX_DIGEST_DEFERRAL_MS))
  ) {
    throw new Error(`${path}.digestAt, if present, must follow fireAt on a summary event`);
  }
  return {
    eventId,
    occurrenceKey,
    fireAt,
    title,
    body,
    ...(eveType !== undefined ? { eveType } : {}),
    ...(digestAt !== undefined ? { digestAt } : {}),
  };
}

function parseDigestEvents(raw: unknown, path: string): string[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) throw new Error(`${path}, if present, must be an array`);
  return DIGEST_EVENTS.filter((event) => raw.includes(event));
}

function parseDigest(raw: unknown, nowMs: number): DeviceDigest | undefined {
  if (!isRecord(raw)) return undefined;
  const { nextSlot } = raw;
  if (typeof nextSlot !== 'number' || !(Math.abs(nextSlot - nowMs) <= MAX_DIGEST_DEFERRAL_MS)) {
    return undefined;
  }
  return { nextSlot };
}

function parseEveTypes(raw: unknown, path: string): string[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) throw new Error(`${path}, if present, must be an array`);
  if (raw.length > MAX_EVE_TYPES) throw new Error(`${path} has more than ${MAX_EVE_TYPES} entries`);
  for (const type of raw) {
    if (typeof type !== 'string' || type.length === 0 || type.length > MAX_EVE_TYPE_LENGTH) {
      throw new Error(`${path} must contain only non-empty strings`);
    }
  }
  return [...new Set(raw as string[])].sort();
}

export const MAX_AVOIDED_SYSTEMS = 10_000;
const ROUTE_PREFERENCES = ['shortest', 'prefer-highsec', 'avoid-highsec'] as const;

function parseRouteRules(raw: unknown): NearbyRouteRules | undefined {
  if (!isPlainRecord(raw)) return undefined;
  const { preference, securityPenalty, avoid } = raw;
  if (!(ROUTE_PREFERENCES as readonly unknown[]).includes(preference)) return undefined;
  if (
    typeof securityPenalty !== 'number' ||
    !Number.isInteger(securityPenalty) ||
    securityPenalty < 0 ||
    securityPenalty > 100
  ) {
    return undefined;
  }
  if (!Array.isArray(avoid) || avoid.length > MAX_AVOIDED_SYSTEMS) return undefined;
  if (!avoid.every((id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)) {
    return undefined;
  }
  return {
    preference: preference as NearbyRouteRules['preference'],
    securityPenalty,
    avoid: [...new Set(avoid as number[])].sort((a, b) => a - b),
  };
}

export const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export function parseRegisterDeviceInput(
  data: unknown,
  nowMs: number = Date.now()
): RegisterDeviceInput {
  if (!isRecord(data)) throw new Error('Request body must be an object');

  const { deviceId, characters, quietHours, routeRules } = data;
  if (typeof deviceId !== 'string' || deviceId.length === 0) {
    throw new Error('deviceId (non-empty string) is required');
  }
  if (!DEVICE_ID_PATTERN.test(deviceId)) {
    throw new Error('deviceId must be 1-128 characters of A-Z, a-z, 0-9, _ or -');
  }
  const fcmToken = boundedString(data.fcmToken, 'fcmToken', MAX_FCM_TOKEN_LENGTH);
  if (deviceId.startsWith(DISCORD_DEVICE_PREFIX) || fcmToken.startsWith(DISCORD_TOKEN_PREFIX)) {
    throw new Error('deviceId and fcmToken must not use a reserved prefix');
  }
  if (!Array.isArray(characters) || characters.length === 0) {
    throw new Error('characters (non-empty array) is required');
  }
  if (characters.length > MAX_CHARACTERS) {
    throw new Error(`characters has more than ${MAX_CHARACTERS} entries`);
  }

  const seenCharacterIds = new Set<number>();
  const parsedCharacters = characters.map((entry, i) => {
    if (!isRecord(entry)) throw new Error(`characters[${i}] must be an object`);
    const { characterId, projectionRows, eveTypes, serverEvents, serverInputs, digestEvents } =
      entry;
    if (typeof characterId !== 'number' || !Number.isFinite(characterId)) {
      throw new Error(`characters[${i}].characterId must be a number`);
    }
    if (seenCharacterIds.has(characterId)) {
      throw new Error(`characters[${i}].characterId ${characterId} is listed twice`);
    }
    seenCharacterIds.add(characterId);
    const accessToken = boundedString(
      entry.accessToken,
      `characters[${i}].accessToken`,
      MAX_ACCESS_TOKEN_LENGTH
    );
    if (!Array.isArray(projectionRows)) {
      throw new Error(`characters[${i}].projectionRows (array) is required`);
    }
    if (projectionRows.length > MAX_ROWS_PER_CHARACTER) {
      throw new Error(
        `characters[${i}].projectionRows has more than ${MAX_ROWS_PER_CHARACTER} entries`
      );
    }
    const rows = projectionRows.map((row, j) =>
      parseProjectionRow(row, `characters[${i}].projectionRows[${j}]`, nowMs)
    );
    const parsedServerEvents = parseServerEvents(serverEvents, `characters[${i}].serverEvents`);
    const parsedServerInputs = parseServerInputs(serverInputs, `characters[${i}].serverInputs`);
    const parsedDigestEvents = parseDigestEvents(digestEvents, `characters[${i}].digestEvents`);
    return {
      characterId,
      accessToken,
      projectionRows: rows,
      eveTypes: parseEveTypes(eveTypes, `characters[${i}].eveTypes`),
      ...(parsedServerEvents !== undefined ? { serverEvents: parsedServerEvents } : {}),
      ...(parsedServerInputs !== undefined ? { serverInputs: parsedServerInputs } : {}),
      ...(parsedDigestEvents !== undefined ? { digestEvents: parsedDigestEvents } : {}),
    };
  });

  const parsedRouteRules = parseRouteRules(routeRules);
  const digest = parseDigest(data.digest, nowMs);
  return {
    deviceId,
    fcmToken,
    characters: parsedCharacters,
    ...(quietHours !== undefined ? { quietHours: parseQuietHours(quietHours) } : {}),
    ...(parsedRouteRules !== undefined ? { routeRules: parsedRouteRules } : {}),
    ...(digest !== undefined ? { digest } : {}),
  };
}

export async function buildDeviceRegistration(
  input: RegisterDeviceInput,
  verifyOptions: VerifyOptions,
  logError: (message: string, meta: unknown) => void = () => {}
): Promise<RegisterDeviceResult> {
  const characterIds: number[] = [];
  const rejected: number[] = [];
  const projections: CharacterProjection[] = [];
  const eveTypesByCharacter: Record<number, string[]> = {};
  const serverEventsByCharacter: Record<number, string[]> = {};
  const serverInputsByCharacter: Record<number, ServerEventInputs> = {};

  for (const character of input.characters) {
    try {
      const claims = await verifyEveAccessToken(character.accessToken, verifyOptions);
      if (claims.characterId !== character.characterId) {
        throw new Error('Access token verified to a different characterId than claimed');
      }
      characterIds.push(character.characterId);
      projections.push({
        characterId: character.characterId,
        rows: character.projectionRows,
        ...(character.digestEvents !== undefined ? { digestEvents: character.digestEvents } : {}),
      });
      if (character.eveTypes !== undefined) {
        eveTypesByCharacter[character.characterId] = character.eveTypes;
      }
      if (character.serverEvents !== undefined) {
        serverEventsByCharacter[character.characterId] = character.serverEvents;
      }
      if (character.serverInputs !== undefined) {
        serverInputsByCharacter[character.characterId] = character.serverInputs;
      }
    } catch (err) {
      logError('Device registration: character access token rejected', {
        characterId: character.characterId,
        error: err instanceof Error ? err.message : String(err),
      });
      rejected.push(character.characterId);
    }
  }

  return {
    registration: { fcmToken: input.fcmToken, characterIds },
    rejected,
    projections,
    eveTypesByCharacter,
    serverEventsByCharacter,
    serverInputsByCharacter,
  };
}
