import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMatchScorecardPDF, buildPlayerStatsPDF, pdfFilename } from './pdf.js';
import { computeInningsState } from '../engine/engine.js';

function checkPages(doc) {
  for (let page = 1; page <= doc.getNumberOfPages(); page++) {
    doc.setPage(page);
    assert.ok(Math.abs(doc.internal.pageSize.getWidth() - 210) < 0.01);
    assert.ok(Math.abs(doc.internal.pageSize.getHeight() - 297) < 0.01);
    const content = doc.internal.pages[page].join('\n');
    assert.ok(content.includes(`Page ${page} of ${doc.getNumberOfPages()}`));
    assert.doesNotMatch(content, /undefined|NaN|Infinity/);
  }
  assert.match(doc.output(), /^%PDF-/);
}

test('match PDF includes both innings, recorded batting and bowling, and A4 page numbers', () => {
  const rules = { playersPerSide: 2, oversPerInnings: 2, lastManBatsAlone: true };
  const state = computeInningsState(rules, [
    { type: 'delivery', batsmanId: 'h', nonStrikerId: 'a', bowlerId: 'b', runsOffBat: 6 },
    { type: 'delivery', batsmanId: 'h', nonStrikerId: 'a', bowlerId: 'b', runsOffBat: 0, wicket: { type: 'bowled', playerOutId: 'h' } }
  ], ['a', 'h'], ['b', 'u']);
  const match = { team1: { name: 'Home', players: [{ _id: 'h', name: 'Hasan' }] }, team2: { name: 'Away' }, rules, battingFirstTeamKey: 'team1', status: 'completed' };
  const doc = buildMatchScorecardPDF(match, state, state, [{ _id: 'b', name: 'Bilal' }]);
  checkPages(doc);
  const content = doc.internal.pages.flat().join('\n');
  for (const text of ['Hasan', 'Bilal', 'Innings 1:', 'Innings 2:', 'Fall of wickets', '300.00']) assert.ok(content.includes(text), text);
  assert.ok(doc.getNumberOfPages() >= 2);
});

test('long names and 80 match records paginate with repeated table headings', () => {
  const longName = 'Long player and club name '.repeat(8);
  const doc = buildPlayerStatsPDF({ name: longName }, {
    totalMatches: 80,
    batting: { runs: 62, balls: 11, highestScore: 62 },
    matchLogs: Array.from({ length: 80 }, (_, i) => ({
      date: '2026-11-29', opponent: `${longName} ${i}`, result: 'Won by 12 runs after a closely contested match',
      batting: { batted: true, runs: 62, balls: 11 },
      bowling: { bowled: true, oversText: '2.0', maidens: 0, runs: 12, wickets: 2, economy: 6 }
    }))
  });
  checkPages(doc);
  assert.ok(doc.getNumberOfPages() > 3);
  for (const page of doc.internal.pages.slice(2)) {
    const text = page.join('\n');
    if (text.includes('Opponent')) assert.ok(text.includes('Match history'));
  }
});

test('empty career exports readable zero statistics; unavailable data fails explicitly', () => {
  const doc = buildPlayerStatsPDF({ name: 'New Player' }, {});
  checkPages(doc);
  assert.ok(doc.internal.pages.flat().join('\n').includes('No records available.'));
  assert.throws(() => buildPlayerStatsPDF({}, null), /Load player/);
  assert.throws(() => buildMatchScorecardPDF({}, null), /Load the match/);
});

test('PDF filenames remove unsafe characters and limit excessively long names', () => {
  assert.equal(pdfFilename('Home / Away: score?'), 'Home_Away_score.pdf');
  assert.equal(pdfFilename(''), 'MyScore_Report.pdf');
  assert.ok(pdfFilename('a'.repeat(300)).length <= 124);
});
