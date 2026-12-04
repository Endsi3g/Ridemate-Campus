import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DICTIONARY,
  formatRideDate,
  formatRideTime24,
} from '@/lib/i18n';

function collectLeafPaths(
  obj: unknown,
  prefix = ''
): Array<{ path: string; type: string; value: unknown }> {
  const results: Array<{ path: string; type: string; value: unknown }> = [];
  if (obj === null || typeof obj !== 'object') {
    results.push({ path: prefix, type: typeof obj, value: obj });
    return results;
  }
  if (Array.isArray(obj)) {
    results.push({ path: prefix, type: `array(${obj.length})`, value: obj });
    return results;
  }
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const nextPath = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      results.push(...collectLeafPaths(v, nextPath));
    } else {
      results.push({
        path: nextPath,
        type: Array.isArray(v) ? `array(${v.length})` : typeof v,
        value: v,
      });
    }
  }
  return results;
}

test('i18n parity: FR and EN expose identical nested key trees and value types', () => {
  const fr = DICTIONARY.fr;
  const en = DICTIONARY.en;

  const frLeaves = collectLeafPaths(fr);
  const enLeaves = collectLeafPaths(en);

  const frMap = new Map(frLeaves.map((l) => [l.path, l]));
  const enMap = new Map(enLeaves.map((l) => [l.path, l]));

  const missingInEn = frLeaves
    .filter((l) => !enMap.has(l.path))
    .map((l) => l.path);
  const missingInFr = enLeaves
    .filter((l) => !frMap.has(l.path))
    .map((l) => l.path);

  assert.deepEqual(missingInEn, []);
  assert.deepEqual(missingInFr, []);

  for (const [path, frLeaf] of frMap.entries()) {
    const enLeaf = enMap.get(path);
    assert.ok(enLeaf, `Missing EN key: ${path}`);
    assert.equal(enLeaf.type, frLeaf.type, `Type mismatch at ${path}`);
  }
});

test('i18n parity: no translation leaf string is empty or whitespace-only', () => {
  for (const lang of ['fr', 'en'] as const) {
    const dict = DICTIONARY[lang];
    const leaves = collectLeafPaths(dict);
    for (const leaf of leaves) {
      if (typeof leaf.value === 'string') {
        assert.ok(
          leaf.value.trim().length > 0,
          `Empty string at ${lang}.${leaf.path}`
        );
      } else if (Array.isArray(leaf.value)) {
        for (const item of leaf.value) {
          if (typeof item === 'string') {
            assert.ok(
              item.trim().length > 0,
              `Empty array string at ${lang}.${leaf.path}`
            );
          }
        }
      }
    }
  }
});

test('i18n formatters: anchor cleanly on America/Toronto timezone', () => {
  const iso = '2026-07-15T12:30:00.000Z';
  const timeFr = formatRideTime24(iso, 'fr');
  const timeEn = formatRideTime24(iso, 'en');
  const dateFr = formatRideDate(iso, 'fr');
  const dateEn = formatRideDate(iso, 'en');

  assert.ok(timeFr.includes('8') && timeFr.includes('30'));
  assert.ok(timeEn.includes('8'));
  assert.ok(dateFr.length > 3);
  assert.ok(dateEn.length > 3);
});
