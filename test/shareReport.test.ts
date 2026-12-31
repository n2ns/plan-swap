import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { setLocale } from '../src/i18n';
import { describeShareReport } from '../src/shareReport';

describe('describeShareReport', () => {
  before(() => setLocale('en'));

  for (const part of ['conflicts', 'backups'] as const) {
    test(`${part}: four names are all listed, five are cut to three and a count`, () => {
      const names = ['n1.md', 'n2.md', 'n3.md', 'n4.md', 'n5.md'];
      const line = (count: number): string => describeShareReport({ conflicts: [], refused: [], [part]: names.slice(0, count) });
      assert.ok(line(4).includes('n1.md, n2.md, n3.md, n4.md'), line(4));
      assert.doesNotMatch(line(4), /more/);
      assert.ok(line(5).includes('n1.md, n2.md, n3.md and 2 more'), line(5));
      assert.doesNotMatch(line(5), /n4\.md|n5\.md/);
    });
  }
});
