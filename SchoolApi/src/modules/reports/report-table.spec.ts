import { renderCsv } from './render/csv';
import {
  rowsWithTotal,
  totalRow,
  withCurrency,
  type ReportTable,
} from './report-table';
import { tallyTotal } from './queries/attendance-tally';

const BOM = String.fromCharCode(0xfeff);

describe('report totals', () => {
  const rows = [
    { name: 'Ali', count: 2, amount: 150n },
    { name: 'Sara', count: 3, amount: 50n },
  ];

  it('sums int and money columns under a "Total" label', () => {
    expect(totalRow(rows, 'name', ['count', 'amount'])).toEqual({
      name: 'Total',
      count: 5,
      amount: 200n,
    });
  });

  it('adds the total after the rows only when there are rows', () => {
    const table: ReportTable = {
      title: 'T',
      columns: [],
      rows,
      total: totalRow(rows, 'name', ['count']),
    };
    expect(rowsWithTotal(table)).toHaveLength(3);
    expect(rowsWithTotal({ ...table, rows: [] })).toEqual([]);
    expect(rowsWithTotal({ ...table, total: undefined })).toBe(rows);
  });

  it('recomputes the attendance percent of the total row', () => {
    const tally = [
      {
        name: 'A',
        present: 18,
        absent: 2,
        late: 0,
        leave: 0,
        halfDay: 0,
        marked: 20,
        percent: 90,
      },
      {
        name: 'B',
        present: 5,
        absent: 3,
        late: 1,
        leave: 1,
        halfDay: 0,
        marked: 10,
        percent: 66.7,
      },
    ];
    expect(tallyTotal(tally, 'name')).toEqual({
      name: 'Total',
      present: 23,
      absent: 5,
      late: 1,
      leave: 1,
      halfDay: 0,
      marked: 30,
      // (23 + 1) / (30 - 1) = 82.8 %, not the average of 90 and 66.7.
      percent: 82.8,
    });
  });

  it('names the currency in money headers and prints the total in CSV', () => {
    const table = withCurrency(
      {
        title: 'T',
        columns: [
          { key: 'name', header: 'Name' },
          { key: 'count', header: 'Count', kind: 'int' },
          { key: 'amount', header: 'Amount', kind: 'money' },
        ],
        rows,
        total: totalRow(rows, 'name', ['count', 'amount']),
      },
      'PKR',
    );
    expect(renderCsv(table).toString('utf8')).toBe(
      BOM +
        'Name,Count,Amount (PKR)\r\nAli,2,1.50\r\nSara,3,0.50\r\nTotal,5,2.00\r\n',
    );
  });
});
