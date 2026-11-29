import { describe, expect, it } from 'vitest';
import {
  LIVE_PROGRAM_SCHEMA_VERSION,
  parseProgramEvent,
  reconcileProgramEvent,
  reconcileProgramSnapshot,
  resolveProgramEndpoint,
  type ProgramState, parseProgramSnapshot } from './program-contract.js';

const snapshot = (version: number): ProgramState => ({
  id: 1,
  programId: 'fifthbell',
  activeSceneId: null,
  activeScene: null,
  stagedSceneId: null,
  stagedScene: null,
  updatedAt: `2026-08-29T17:00:${String(version).padStart(2, '0')}.000Z`,
  version,
});

describe('live-program Alcantara contract', () => {
  it('builds program-scoped endpoints while preserving a configured full endpoint', () => {
    expect(resolveProgramEndpoint('https://api.example.test', 'fifth bell')).toBe('https://api.example.test/program/fifth%20bell');
    expect(resolveProgramEndpoint('https://api.example.test/program', 'fifthbell')).toBe('https://api.example.test/program/fifthbell');
    expect(resolveProgramEndpoint('https://api.example.test/program/fifthbell/', 'ignored')).toBe('https://api.example.test/program/fifthbell');

    // Test browser window hostname fallback (including IPv6)
    const originalWindow = (globalThis as any).window;
    try {
      (globalThis as any).window = { location: { hostname: 'brokaw.local' } };
      expect(resolveProgramEndpoint(undefined, 'fifthbell')).toBe('http://brokaw.local:3000/program/fifthbell');

      (globalThis as any).window = { location: { hostname: '::1' } };
      expect(resolveProgramEndpoint(undefined, 'fifthbell')).toBe('http://[::1]:3000/program/fifthbell');
    } finally {
      if (originalWindow === undefined) {
        delete (globalThis as any).window;
      } else {
        (globalThis as any).window = originalWindow;
      }
    }
  });

  it('accepts an initial snapshot and reconciles a newer snapshot after a dropped stream', () => {
    const initial = reconcileProgramSnapshot(null, snapshot(2), 'fifthbell');
    expect(initial).toMatchObject({ accepted: true, state: { version: 2 } });

    const reconnected = reconcileProgramSnapshot(initial.state, snapshot(5), 'fifthbell');
    expect(reconnected).toMatchObject({ accepted: true, state: { version: 5 } });
  });

  it('accepts a non-older snapshot when Alcantara restarts its in-memory version counter', () => {
    const beforeRestart = snapshot(12);
    const afterRestart = { ...snapshot(0), updatedAt: beforeRestart.updatedAt };
    expect(reconcileProgramSnapshot(beforeRestart, afterRestart, 'fifthbell')).toMatchObject({
      accepted: true,
      state: { version: 0 },
    });
  });

  it('applies a newer program-scoped SSE state event', () => {
    const parsed = parseProgramEvent({
      type: 'scene_cleared',
      programId: 'fifthbell',
      schemaVersion: LIVE_PROGRAM_SCHEMA_VERSION,
      version: 3,
    }, 'fifthbell');
    expect(parsed.diagnostic).toBeUndefined();
    const result = reconcileProgramEvent({ ...snapshot(2), activeSceneId: 7 }, parsed.event!);
    expect(result).toMatchObject({ accepted: true, state: { activeSceneId: null, version: 3 } });
  });

  it('rejects stale and out-of-order SSE updates without corrupting the last good state', () => {
    const current = snapshot(4);
    for (const version of [4, 3]) {
      const parsed = parseProgramEvent({ type: 'scene_cleared', programId: 'fifthbell', version }, 'fifthbell');
      const result = reconcileProgramEvent(current, parsed.event!);
      expect(result.state).toBe(current);
      expect(result).toMatchObject({ accepted: false, diagnostic: { code: 'stale-update' } });
    }
  });

  it('rejects malformed, incompatible, and cross-program payloads diagnostically', () => {
    expect(parseProgramEvent({ programId: 'fifthbell' }, 'fifthbell')).toMatchObject({ event: null, diagnostic: { code: 'malformed-event' } });
    expect(parseProgramEvent({ type: 'scene_cleared', version: 1, schemaVersion: 3 }, 'fifthbell')).toMatchObject({ event: null, diagnostic: { code: 'incompatible-schema' } });
    expect(parseProgramEvent({ type: 'scene_cleared', version: 1, programId: 'other' }, 'fifthbell')).toMatchObject({ event: null, diagnostic: { code: 'program-mismatch' } });

    // Test snapshot fallback when event and current programId are absent
    const stateResult = reconcileProgramEvent(null, {
      type: 'scene_change',
      version: 1,
      state: snapshot(1),
    } as any);
    expect(stateResult.accepted).toBe(true);

    const emptyProgResult = reconcileProgramEvent(null, {
      type: 'scene_change',
      version: 1,
      state: { ...snapshot(1), programId: undefined },
    } as any);
    expect(emptyProgResult.accepted).toBe(true);
  });
});

describe("Alcantara's public program contract (contractVersion 1)", () => {
  // The shape production serves: no row id, no updatedAt, scenes cut to what a page reads.
  const publicScene = { id: 34, layout: { componentType: 'fifthbell-content,toni-clock' }, chyronText: '', metadata: '{}' };
  const publicSnapshot = (version: number, activeSceneId = 34) => ({
    activeSceneId,
    version,
    fadeToBlack: false,
    stingers: [],
    activeScene: { ...publicScene, id: activeSceneId },
    stagedScene: publicScene,
  });

  it('accepts the snapshot at version 0', () => {
    const payload = publicSnapshot(0);
    expect(parseProgramSnapshot(payload, 'fifthbell')).toEqual({ accepted: true, state: payload });
  });

  it.each([
    ['activeScene', { id: 34 }],
    ['activeScene', { ...publicScene, layout: {} }],
    ['activeScene', { ...publicScene, metadata: 4 }],
    ['activeScene', { ...publicScene, chyronText: 4 }],
    ['version', -1],
  ])('still rejects a malformed %s', (field, value) => {
    expect(parseProgramSnapshot({ ...publicSnapshot(0), [field]: value }, 'fifthbell').accepted).toBe(false);
  });

  it('takes a differing snapshot whatever its version, and ignores an identical one', () => {
    const current = parseProgramSnapshot(publicSnapshot(7), 'fifthbell').state!;
    expect(reconcileProgramSnapshot(current, publicSnapshot(0, 16), 'fifthbell')).toMatchObject({ accepted: true, state: { activeSceneId: 16 } });
    expect(reconcileProgramSnapshot(current, publicSnapshot(7), 'fifthbell')).toMatchObject({ accepted: false, diagnostic: { code: 'stale-update' } });
  });

  it('applies a scene change and cut scene events', () => {
    const current = parseProgramSnapshot(publicSnapshot(0), 'fifthbell').state!;
    const changed = reconcileProgramEvent(current, { type: 'scene_change', version: 1, state: publicSnapshot(1, 16) });
    expect(changed).toMatchObject({ accepted: true, state: { activeSceneId: 16, version: 1 } });
    const staged = reconcileProgramEvent(changed.state, { type: 'scene_staged', version: 2, scene: publicScene, stagedSceneId: 34 });
    expect(staged).toMatchObject({ accepted: true, state: { stagedSceneId: 34 } });
    const updated = reconcileProgramEvent(staged.state, { type: 'scene_update', version: 3, scene: { ...publicScene, chyronText: 'Now' } });
    expect(updated).toMatchObject({ accepted: true, state: { stagedScene: { chyronText: 'Now' }, activeScene: { chyronText: '' } } });
    const other = reconcileProgramEvent(updated.state, { type: 'scene_update', version: 4, scene: { ...publicScene, id: 99 } });
    expect(other).toMatchObject({ accepted: true, state: { version: 4, activeSceneId: 16 } });
    expect(other.state?.activeScene?.id).toBe(16);
  });

  it('takes a templated snapshot over a public one when the show gains a template', () => {
    const current = parseProgramSnapshot(publicSnapshot(7), 'fifthbell').state!;
    const templated = { ...publicSnapshot(0), id: 7, updatedAt: '2026-11-29T04:52:58.743Z', activeScene: null, stagedScene: null };
    expect(reconcileProgramSnapshot(current, templated, 'fifthbell')).toMatchObject({ accepted: true, state: { version: 0 } });
  });
});
