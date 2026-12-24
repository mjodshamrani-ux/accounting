import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sectionAgreement,
  verifySections,
  verifyMovements,
  verifyAssetSections,
  verifyBatches,
} from '../lib/reconciliation/verification/sections.ts';

import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { readFile } from '../lib/reconciliation/io.ts';
import {
  reconcileGlTbSections,
  type GlsInput,
} from '../lib/reconciliation/gl-tb-sections.ts';
import { replayGlTbSections } from '../lib/reconciliation/gl-tb-sections-io.ts';
import { replayAssetSections } from '../lib/reconciliation/fixed-assets-sections-io.ts';
import { replayMovementBridge } from '../lib/reconciliation/inventory-movement-bridge-io.ts';
import { replayIntercompanyBatches } from '../lib/reconciliation/intercompany-batch-io.ts';
import { readIntercompanyFile } from '../lib/reconciliation/intercompany-source.ts';
import {
  createWorkerClient,
  type WorkerPort,
} from '../lib/reconciliation/worker-client.ts';

// The sealed sources and pre-engine expectations stay read-only. Each plant
// changes a separate copy of the records or result, keeping the original bytes.
function snapshot(
  family: string,
  name: string,
  change?: (s: string) => string,
) {
  let original = Uint8Array.from(
    readFileSync(
      new URL(
        '../audit/' + family + '-foundation/frozen/' + name,
        import.meta.url,
      ),
    ),
  ).buffer;
  if (change)
    original = new TextEncoder().encode(
      change(new TextDecoder().decode(original)),
    ).buffer;
  return {
    name,
    original,
    sha256: createHash('sha256').update(new Uint8Array(original)).digest('hex'),
  };
}
function challenge<R>(
  result: R,
  proof: (r: R) => R,
  plants: Record<string, (r: R) => void>,
) {
  assert.equal(proof(result), result);
  for (const [label, plant] of Object.entries(plants)) {
    const clone = structuredClone(result);
    plant(clone);
    assert.throws(() => proof(clone), /QCI3_FAILED/, label);
  }
}

async function sections(
  fault = false,
  story = 'T01',
  edit?: { file: 'gl' | 'tb'; change: (text: string) => string },
) {
  const gl = snapshot(
    'gl-tb-sections',
    story + '-gl.csv',
    edit?.file === 'gl' ? edit.change : undefined,
  );
  // Leave the bridge exact but supply different turnover than the GL.
  const tb = snapshot(
    'gl-tb-sections',
    story + '-tb.csv',
    fault
      ? (text) => text.replace('1200.00,300.00', '1200.01,300.01')
      : edit?.file === 'tb'
        ? edit.change
        : undefined,
  );
  const input: GlsInput = {
    files: [
      await readFile(gl.name, gl.original),
      await readFile(tb.name, tb.original),
    ],
    readings: [
      {
        role: 'gl-sections',
        sheet: 0,
        family: 'gl-tb-sections-1',
        confirmed: true,
      },
      {
        role: 'tb-pages',
        sheet: 0,
        family: 'gl-tb-sections-1',
        confirmed: true,
      },
    ],
    scope: {
      entity: 'Synthetic Holding Co',
      ledger: 'Main GL',
      currency: 'SAR',
      currencyBasis: 'functional',
      postingStatus: 'posted',
      postingLayer: 'actual',
      start: '2026-09-01',
      end: '2026-09-30',
      confirmed: true,
    },
  };
  return replayGlTbSections(input);
}

void test('same net cannot certify gross turnover, or replace a held account', async () => {
  const { state, result } = await sections();
  assert.deepEqual(result.accounts[0], {
    key: '1100|cc=10',
    account: '1100',
    dimensions: 'cc=10',
    status: 'consistent',
    codes: [],
    gl: [500000, 0, 120000, 30000, 590000, 0],
    tb: [500000, 0, 120000, 30000, 590000, 0],
    sections: [{ id: 'S-1100', row: 1 }],
    rows: [{ page: 'P-1', row: 11 }],
  });
  challenge(result, (r) => verifySections(r, state), {
    'different gross turnover': (r) => {
      r.accounts[0].tb![2]++;
      r.accounts[0].tb![3]++;
    },
    'same fabricated turnover on both sides': (r) => {
      for (const six of [r.accounts[0].tb!, r.accounts[0].gl!]) {
        six[2]++;
        six[3]++;
      }
    },
    'wrong section': (r) => {
      r.accounts[0].sections = r.accounts[1].sections;
    },
    'dropped account': (r) => {
      r.accounts.pop();
    },
    'unresolved hold': (r) => {
      r.accounts[0].codes.push('TOTAL_MISMATCH');
    },
  });
  const mismatch = await sections(true);
  assert.equal(mismatch.result.accounts[0].status, 'difference');
  challenge(mismatch.result, (r) => verifySections(r, mismatch.state), {
    'silently mirror GL to override TB': (r) => {
      const a = r.accounts[0];
      a.status = 'consistent';
      a.codes = [];
      a.tb = a.gl;
    },
  });
});

void test('a held child with balanced rows still needs its parent control', async () => {
  const { state, result } = await sections(false, 'T09');
  assert.deepEqual(
    result.accounts.map((a) => [a.account, a.codes]),
    [
      ['9110', ['TOTAL_MISMATCH']],
      ['9120', ['TOTAL_MISMATCH']],
      ['9300', []],
    ],
  );
  assert.equal(result.accounts[2].status, 'consistent');
  // The two children have 100.00 period debit. Parent 9100 declares 1100.00.
  challenge(result, (r) => verifySections(r, state), {
    'cleared parent hold': (r) => {
      const a = r.accounts[0];
      a.codes = [];
      a.status = 'consistent';
      a.gl = a.tb = [40000, 0, 10000, 2000, 48000, 0];
    },
  });
});

void test('a forged GL section cache cannot erase a real gross difference in a Worker reply', async () => {
  const good = await sections(true);
  const reply = structuredClone(good);
  const submit = () => {
    const port: WorkerPort = {
      onmessage: null,
      onerror: null,
      onmessageerror: null,
      terminate() {},
      postMessage(m) {
        queueMicrotask(() =>
          this.onmessage?.call(
            this as unknown as Worker,
            {
              data: {
                ...(m as object),
                ok: true,
                value: structuredClone(reply),
              },
            } as MessageEvent,
          ),
        );
      },
    };
    return createWorkerClient(() => port).request(
      'gl-tb-sections-reconcile',
      good.state,
    );
  };
  assert.deepEqual(await submit(), good);
  reply.result.accounts[0].status = 'consistent';
  await assert.rejects(submit());
  reply.state.files[1].sheets[0].rows[10].splice(6, 2, '1200.00', '300.00');
  reply.result = reconcileGlTbSections(reply.state);
  assert.equal(reply.result.accounts[0].status, 'consistent');
  await assert.rejects(submit(), /تعارضت النتيجة|تعذّر التحقق/);
});
void test('quantity cannot change just because value still balances', async () => {
  const files = [
    snapshot('inventory-movement', 'M01-register.csv'),
    snapshot('inventory-movement', 'M01-gl.csv'),
  ] as const;
  const scope = {
    confirmed: true,
    fields: {
      Entity: 'Synthetic Building Supplies Co',
      Currency: 'SAR',
      'Period start': '2026-10-01',
      'Period end': '2026-10-31',
      'Negative balances': 'not allowed',
    },
  };
  const replay = (register: (typeof files)[0], gl: (typeof files)[1]) =>
    replayMovementBridge({
      files: [register, gl],
      scope,
      readings: [
        {
          role: 'movement-register',
          family: 'inventory-movement-bridge-1',
          confirmed: true,
        },
        {
          role: 'gl-summary',
          family: 'inventory-movement-bridge-1',
          confirmed: true,
        },
      ],
    });
  const { result } = await replay(...files);
  assert.deepEqual(result.positions[0].closing, {
    quantity: '350000',
    value: '647500',
  });
  assert.deepEqual(result.accounts[0].gl, {
    opening: '5907500',
    debit: '7380000',
    credit: '6955750',
    closing: '6331750',
  });
  // The two unquoted sealed CSVs have no embedded delimiters or line breaks.
  const [reg, gl] = files.map((f) =>
    new TextDecoder()
      .decode(f.original)
      .trimEnd()
      .split('\n')
      .map((r) => r.split(',')),
  );
  challenge(
    result,
    (r) => verifyMovements(r, { register: reg, gl, fields: scope.fields }),
    {
      'quantity changed': (r) => {
        r.positions[0].lines![1].quantity = '2';
      },
      'unit substituted': (r) => {
        r.positions[0].unit = 'ton';
      },
      'paired GL and register drift': (r) => {
        for (const side of [r.accounts[0].gl!, r.accounts[0].register!]) {
          side.debit = '7380001';
          side.credit = '6955751';
        }
      },
      'dropped position': (r) => {
        r.positions.pop();
      },
      'movement reclassified': (r) => {
        r.positions[0].lines![1].kind = 'adjustment-in';
      },
      'flow altered': (r) => {
        r.positions[0].flows!.receipt.quantity = '0';
      },
      'dropped account': (r) => {
        r.accounts.pop();
      },
    },
  );
  const isolated = await replay(
    snapshot(
      'inventory-movement',
      'M03-register.csv',
      (s) =>
        s +
        'X,A2,wh=XXX,transfer-in,250,bag,4625.00,2026-10-12,2026-10-12X,2000,TR-3001,\n',
    ),
    snapshot('inventory-movement', 'M03-gl.csv'),
  );
  assert.deepEqual(
    isolated.result.accounts.map((a) => [a.account, a.status]),
    [
      ['1311', 'consistent'],
      ['1314', 'consistent'],
      ['2000', 'held'],
    ],
  );
});

function assets(
  story: string,
  change?: (s: string) => string,
  register?: (s: string) => string,
) {
  return replayAssetSections({
    files: ['register', 'map', 'gl'].map((f) =>
      snapshot(
        'fixed-assets-sections',
        story + '-' + f + '.csv',
        f === 'map' ? change : f === 'register' ? register : undefined,
      ),
    ),
    readings: ['register-sections', 'category-map', 'gl-balances'].map(
      (role) => ({
        role,
        sheet: 0,
        confirmed: true,
        family: 'fixed-assets-sections-1',
      }),
    ),
    scope: {
      entity: 'Synthetic Dunes Logistics Co',
      assetLedger: 'FA-MAIN',
      glLedger: 'GL-2027',
      asOf: '2027-12-31',
      currency: 'SAR',
      confirmed: true,
    },
  });
}
void test('asset section totals bind otherwise complete assets', async () => {
  const { state, result } = await assets('F21');
  assert.deepEqual(
    result.sections.map((s) => s[5]),
    ['held', 'held', 'read'],
  );
  assert.equal(
    result.accounts.find((a) => a.account === '1530')?.status,
    'consistent',
  );
  challenge(result, (r) => verifyAssetSections(r, state), {
    'cleared section control': (r) => {
      // 180,000 supplied cost plus a 275,000 control.
      r.sections[0][5] = 'read';
      r.sections[0][6] = [];
    },
  });
});
void test('a bad cost mapping cannot consume the independently mapped depreciation account', async () => {
  const { result } = await assets(
    'F01',
    (s) =>
      s.replace('Vehicles,cost,1510', 'Vehicles,cost,1519') +
      'Vehicles,cost,1510,BU-01,bad-class,2010-01-01,2011-01-01\n',
  );
  assert.deepEqual(
    result.accounts.slice(0, 3).map((a) => [a.account, a.status]),
    [
      ['1510', 'held'],
      ['1518', 'consistent'],
      ['1519', 'consistent'],
    ],
  );
});
void test('cost, depreciation and impairment must tie out on the same asset', async () => {
  const { state, result } = await assets('F01');
  const n = result.assets.findIndex((a) => a.assetId === 'VEH-0101');
  assert.deepEqual(result.assets[n].amounts, {
    cost: 18000000,
    depreciation: 7200000,
    impairment: 0,
    carrying: 10800000,
  });
  assert.equal(result.accounts[0].register, 27500000);
  challenge(result, (r) => verifyAssetSections(r, state), {
    'duplicate carrying row': (r) => {
      r.assets[n].rows.carrying = r.assets[n].rows.cost;
    },
    'cost and carrying changed together': (r) => {
      r.assets[n].amounts.cost!++;
      r.assets[n].amounts.carrying!++;
    },
    'zero component omitted': (r) => {
      r.accounts[1].members.shift();
    },
    'dropped asset': (r) => {
      r.assets.pop();
    },
    'mirrored GL increase': (r) => {
      r.accounts[0].register!++;
      r.accounts[0].gl!++;
    },
    'wrong category': (r) => {
      r.assets[n].category = 'Furniture';
    },
    'dropped account': (r) => {
      r.accounts.pop();
    },
  });
});

void test('equal reciprocal balances cannot mask an unsupported cross-batch link', async () => {
  const files = await Promise.all(
    ['batches', 'ledger-1', 'ledger-2', 'ledger-3', 'relations'].map((f) => {
      const { name, original } = snapshot(
        'intercompany-batch',
        'I01-' + f + '.csv',
      );
      return readIntercompanyFile(name, original);
    }),
  );
  const { state, result } = await replayIntercompanyBatches({
    files,
    readings: files.map((_, i) => ({
      sheet: 0,
      confirmed: true,
      family: 'intercompany-batch-1',
      role:
        i === 0
          ? 'batch-declaration'
          : i === 4
            ? 'relation-members'
            : 'entity-ledger',
    })),
  });
  const ab = result.batches[0];
  assert.equal(ab.id, 'AB');
  assert.equal(ab.status, 'ready');
  assert.deepEqual(ab.relations[0].net, { A: 1500000, B: -1500000 });
  assert.deepEqual(ab.relations[0].members, { A: ['A-0901'], B: ['B-0901'] });
  challenge(result, (r) => verifyBatches(r, state), {
    'wrong member': (r) => {
      r.batches[0].relations[0].members.B = ['b2'];
    },
    'wrong reciprocal pair': (r) => {
      const b = r.batches[0];
      b.entries.B[0].transactionId = 'G-0903';
      b.relations[0].members.B = ['G-0903'];
    },
    'wrong relation': (r) => {
      r.batches[0].relations[0].relationId = 'R-BG-01';
    },
    'emptied ready batch': (r) => {
      const b = r.batches[0];
      b.entries = { A: [], B: [] };
      b.sides = { A: [], B: [] };
      b.relations = [];
    },
    'dropped declaration': (r) => {
      r.batches.pop();
    },
    'changed gross turnover': (r) => {
      const e = r.batches[0].entries.A[0];
      e.debit++;
      e.credit++;
    },
  });
});

void test('account agreement is scoped, never a default success for missing evidence', () => {
  const six = [19, 0, 9, 7, 21, 0];
  const state = (v: unknown) =>
    sectionAgreement(v as Parameters<typeof sectionAgreement>[0]);
  const line = {
    status: 'consistent',
    sections: [1],
    rows: [5],
    gl: six,
    tb: six,
  };
  assert.equal(state(line), 'verified');
  assert.equal(state({ ...line, status: 'held' }), 'not_applicable');
  assert.equal(state({ ...line, status: 'unrecognized' }), 'unknown');
  assert.equal(state({ ...line, tb: [19, 0, 10, 8, 21, 0] }), 'failed');
});

void test('G8 requires physical stray rows even when all six columns still agree', async () => {
  const append = (file: 'gl' | 'tb', line: string) =>
    sections(false, 'T01', {
      file,
      change: (s) => s.trimEnd() + '\n' + line + '\n',
    });
  const clean = await append('gl', ' ,  , ');
  assert.deepEqual(
    clean.result.accounts.map((a) => a.status),
    Array(3).fill('consistent'),
  );
  for (const [file, row, text] of [
    ['gl', 52, 'G-LOST,movement,2026-09-20,9000.00,0.00'],
    ['tb', 15, '3100,cc=99,account,,0.00,0.00,9000.00,0.00,9000.00,0.00'],
    ['gl', 52, '\t'],
    ['tb', 15, 'End page,P-1'],
  ] as const) {
    const { state, result } = await append(file, text);
    assert.deepEqual(result.run, ['STRAY_ROW']);
    assert.deepEqual(result.unplaced, [{ file, row, code: 'STRAY_ROW' }]);
    assert.equal(result.accounts.length, 3);
    assert.ok(
      result.accounts.every(
        (a) => a.status === 'held' && a.codes.includes('STRAY_ROW'),
      ),
    );
    challenge(result, (r) => verifySections(r, state), {
      'both parsers drop the same record': (r) => {
        r.accounts = structuredClone(clean.result.accounts);
        r.run = [];
        r.unplaced = [];
      },
      'wrong physical record': (r) => {
        r.unplaced[0].row--;
      },
      'duplicated evidence': (r) => {
        r.unplaced.push({ ...r.unplaced[0] });
      },
      'missing global hold': (r) => {
        r.run = [];
      },
      'missing account reason': (r) => {
        r.accounts[0].codes = [];
      },
    });
  }
});

void test('fixed assets distinguish an empty register record from an unplaced cost or space', async () => {
  const append = (line: string) =>
    assets('F01', undefined, (s) => s.trimEnd() + '\n' + line + '\n');
  const clean = await append(',,,,');
  assert.equal(clean.result.accounts.length, 9);
  assert.ok(clean.result.accounts.every((a) => a.status === 'consistent'));
  for (const line of [
    'VEH-9000,CC-110,cost,9000.00,VAL-2027-VEH',
    'End section,S-FALSE',
    ' ',
  ]) {
    const { state, result } = await append(line);
    assert.deepEqual(result.unplaced, [['register-sections', 52, 'STRAY_ROW']]);
    assert.equal(result.inventory.register.stray, 1);
    assert.equal(result.accounts.length, 9);
    assert.ok(
      result.accounts.every(
        (a) => a.status === 'held' && a.codes.includes('STRAY_ROW'),
      ),
    );
    challenge(result, (r) => verifyAssetSections(r, state), {
      'both parsers call the stray blank': (r) => {
        r.accounts = structuredClone(clean.result.accounts);
        r.inventory = structuredClone(clean.result.inventory);
        r.run = [];
        r.unplaced = [];
      },
      'inflated stray count': (r) => {
        r.inventory.register.stray++;
      },
      'wrong source': (r) => {
        r.unplaced[0][0] = 'gl-balances';
      },
      'missing account hold': (r) => {
        r.accounts[0].status = 'missing';
      },
    });
  }
});

function addMarkerCell(prefix: string, cell: string) {
  return (source: string) => {
    const marker = new RegExp('^' + prefix + ',[^\\r\\n]+', 'm');
    assert.match(source, marker);
    return source.replace(marker, (line) => line + ',,' + cell);
  };
}

void test('GL and TB agreement needs two-field opening and closing records', async () => {
  const clean = await sections();
  for (const [file, prefix] of [
    ['gl', 'Section'],
    ['gl', 'End section'],
    ['tb', 'Page'],
    ['tb', 'End page'],
  ] as const) {
    const run = (cell: string) =>
      sections(false, 'T01', { file, change: addMarkerCell(prefix, cell) });
    const padded = await run(' ');
    assert.ok(padded.result.accounts.every((a) => a.status === 'consistent'));
    const { state, result } = await run('9000.00');
    assert.equal(
      result.accounts.filter((a) => a.status === 'held').length,
      file === 'gl' ? 1 : 3,
    );
    assert.throws(
      () => verifySections({ ...clean.result, sources: result.sources }, state),
      /QCI3_FAILED/,
      prefix,
    );
  }
});

void test('asset register markers allow only empty cells after their identifier', async () => {
  const clean = await assets('F01');
  for (const prefix of ['Section', 'End section']) {
    const run = (cell: string) =>
      assets('F01', undefined, addMarkerCell(prefix, cell));
    const padded = await run('');
    assert.ok(padded.result.accounts.every((a) => a.status === 'consistent'));
    for (const cell of [' ', '9000.00']) {
      const { state, result } = await run(cell);
      assert.equal(
        result.accounts.filter((a) => a.status === 'held').length,
        3,
      );
      assert.equal(
        result.accounts.filter((a) => a.status === 'consistent').length,
        6,
      );
      assert.throws(
        () =>
          verifyAssetSections(
            { ...clean.result, hashes: result.hashes },
            state,
          ),
        /QCI3_FAILED/,
        prefix,
      );
    }
  }
});
