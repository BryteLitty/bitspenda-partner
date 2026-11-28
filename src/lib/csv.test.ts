import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOM, CsvNumber, csvFilename, decimal, escapeCell, guardFormula, integer, isoTimestamp, quoteField, toCsv, type CsvColumn } from './csv.ts';

test('guardFormula prefixes every formula-start character with a quote', () => {
  for (const s of ['=1+1', '+1', '-1', '@SUM(A1)', '\tx', '\rx', '=HYPERLINK("http://example.test")']) {
    assert.equal(guardFormula(s), `'${s}`, JSON.stringify(s));
  }
  for (const s of ['ORD-20400', 'a=b', '', "'already", ' plain', '\nplain', '1-2']) {
    assert.equal(guardFormula(s), s, JSON.stringify(s));
  }
});

test('guardFormula looks past leading whitespace, NBSP, BOM and LF', () => {
  // Importers that trim cells would otherwise evaluate these.
  for (const s of [' =1', '  +1', '\u00A0=1', '\uFEFF=1', '\n=1', '\r\n=1', ' \t@SUM(A1)', '\u00A0\n -1']) {
    assert.equal(guardFormula(s), `'${s}`, JSON.stringify(s));
  }
});

test('guardFormula treats full-width = + - @ as formula starts', () => {
  for (const s of ['\uFF1D1+1', '\uFF0B1', '\uFF0D1', '\uFF20SUM(A1)', ' \uFF1D1']) {
    assert.equal(guardFormula(s), `'${s}`, JSON.stringify(s));
  }
});

test('CsvNumber only holds plain decimals, and escapeCell re-checks forged instances', () => {
  for (const s of ['=1+1', '-1+2', '1e3', '', ' 1', '@1', '1,0']) {
    assert.throws(() => new CsvNumber(s), RangeError, JSON.stringify(s));
  }
  assert.equal(new CsvNumber('-0.5').text, '-0.5');
  const forged = Object.assign(Object.create(CsvNumber.prototype) as CsvNumber, { text: '=HYPERLINK("http://x.test")' });
  assert.ok(forged instanceof CsvNumber);
  assert.equal(escapeCell(forged), '');
});

test('quoteField follows RFC 4180', () => {
  assert.equal(quoteField('plain'), 'plain');
  assert.equal(quoteField('a,b'), '"a,b"');
  assert.equal(quoteField('say "hi"'), '"say ""hi"""');
  assert.equal(quoteField('line1\nline2'), '"line1\nline2"');
  assert.equal(quoteField('line1\r\nline2'), '"line1\r\nline2"');
  assert.equal(quoteField(''), '');
});

test('escapeCell guards first, then quotes', () => {
  assert.equal(escapeCell('=1,2'), `"'=1,2"`);
  assert.equal(escapeCell('=HYPERLINK("http://x.test","y")'), `"'=HYPERLINK(""http://x.test"",""y"")"`);
  assert.equal(escapeCell('\r\n=1'), `"'\r\n=1"`);
  assert.equal(escapeCell(null), '');
  assert.equal(escapeCell(undefined), '');
});

test('numeric cells are emitted verbatim and are not formula-guarded', () => {
  assert.equal(escapeCell(new CsvNumber('-42.50')), '-42.50');
  assert.equal(escapeCell(decimal('-42.50')), '-42.50');
  // The same text as a string is guarded.
  assert.equal(escapeCell('-42.50'), "'-42.50");
});

test('decimal and integer validate and never emit display formatting', () => {
  assert.equal(decimal('1845.99')?.text, '1845.99');
  assert.equal(decimal(' 12.00 ')?.text, '12.00');
  assert.equal(decimal(20527)?.text, '20527');
  assert.equal(decimal(0.5)?.text, '0.5');
  assert.equal(decimal('1,845.99'), null);
  assert.equal(decimal('$12'), null);
  assert.equal(decimal('=1+1'), null);
  assert.equal(decimal('1e3'), null);
  assert.equal(decimal(1e21), null);
  assert.equal(decimal(Number.NaN), null);
  assert.equal(decimal(Infinity), null);
  assert.equal(decimal(''), null);
  assert.equal(decimal(undefined), null);
  assert.equal(integer(4823117)?.text, '4823117');
  assert.equal(integer('120000')?.text, '120000');
  assert.equal(integer(1.5), null);
  assert.equal(integer(undefined), null);
});

test('isoTimestamp gives ISO 8601 UTC or nothing', () => {
  assert.equal(isoTimestamp('2026-11-28T15:04:59+01:00'), '2026-11-28T14:04:59.000Z');
  assert.equal(isoTimestamp('2026-11-28T14:04:59Z'), '2026-11-28T14:04:59.000Z');
  assert.equal(isoTimestamp(new Date(Date.UTC(2026, 0, 2, 3, 4, 5))), '2026-01-02T03:04:05.000Z');
  assert.equal(isoTimestamp('not a date'), null);
  assert.equal(isoTimestamp(''), null);
  assert.equal(isoTimestamp(undefined), null);
});

test('toCsv writes BOM, header, CRLF rows and a trailing CRLF', () => {
  type Row = { id: string; note?: string; n?: number };
  const columns: CsvColumn<Row>[] = [
    { header: 'id', value: (r) => r.id },
    { header: 'note', value: (r) => r.note },
    { header: 'amount', value: (r) => decimal(r.n) },
  ];
  const csv = toCsv([{ id: 'a', note: 'x, "y"', n: 1.25 }, { id: '@b', note: 'two\nlines' }], columns);
  assert.equal(BOM.length, 1);
  assert.equal(BOM.charCodeAt(0), 0xfeff);
  assert.deepEqual([...Buffer.from(csv, 'utf8').subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.equal(csv, `${BOM}id,note,amount\r\na,"x, ""y""",1.25\r\n'@b,"two\nlines",\r\n`);
  assert.equal(toCsv([], columns, { bom: false }), 'id,note,amount\r\n');
});

test('headers are escaped like any other cell', () => {
  assert.equal(toCsv([], [{ header: '=evil,h', value: () => '' }], { bom: false }), `"'=evil,h"\r\n`);
});

test('csvFilename uses the local date and a safe slug', () => {
  assert.equal(csvFilename('transactions', new Date(2026, 10, 28, 23, 59)), 'bitspenda-transactions-2026-11-28.csv');
  assert.equal(csvFilename('Wallet Deposits', new Date(2026, 0, 5)), 'bitspenda-wallet-deposits-2026-01-05.csv');
  assert.equal(csvFilename('../x', new Date(2026, 0, 5)), 'bitspenda-x-2026-01-05.csv');
});
