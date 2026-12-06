import { paidShareLine, stepSubtitles } from './home';

const base = {
  importedAccounts: 1,
  totalAccounts: 3,
  partnerImported: false,
  needYou: 6,
  sortedCount: 35,
  suggestionPaise: 2245000,
  fundCount: 6,
  allocationPaise: null,
  agendaDone: false,
  statuses: ['current', 'todo', 'todo', 'todo'] as const,
};

describe('stepSubtitles (screens §2)', () => {
  it('uses the spec copy for open steps', () => {
    expect(stepSubtitles(base)).toEqual([
      'You: 1 of 3 accounts · Partner: not yet',
      '6 need you · 35 sorted automatically',
      'Suggested ₹22,450 across 6 funds',
      '4 short steps, one decision',
    ]);
  });
  it('turns done steps into results', () => {
    const s = stepSubtitles({ ...base, importedAccounts: 3, needYou: 0, allocationPaise: 2245000, agendaDone: true, statuses: ['done', 'done', 'done', 'done'] });
    expect(s[0]).toBe('Done · 3 of 3 accounts');
    expect(s[1]).toBe('Done · 35 sorted automatically');
    expect(s[2]).toBe('Done · ₹22,450 split');
    expect(s[3]).toBe('Done · decision saved');
  });
  it('says partner done once they import', () => {
    expect(stepSubtitles({ ...base, partnerImported: true })[0]).toBe('You: 1 of 3 accounts · Partner: done');
  });
});

describe('paidShareLine', () => {
  it('rounds to 100', () => {
    expect(paidShareLine(6093000, 7430000)).toBe('You paid 45% · Partner paid 55%');
  });
  it('handles no spends', () => {
    expect(paidShareLine(0, 0)).toBe('No household spends yet');
  });
});
