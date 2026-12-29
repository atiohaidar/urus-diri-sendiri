import test from 'node:test';
import assert from 'node:assert/strict';
import { PENYEDIA, panggil, aliran, waktu, cekKunci, saringModel, saranModel, pesanHasil } from '../public/js/ai.js';
import { cocokDitandai, lihat, boleh, Pembaca, daftarAlat, contohTanya } from '../public/js/ai-data.js';
import { Obrolan, lepasFoto, pasangFoto } from '../public/js/ai-kerja.js';
import { tgl, geser } from '../public/js/tanggal.js';
import { readFileSync } from 'node:fs';

waktu.ulang = [1, 1];
const enc = new TextEncoder();
/** Aliran yang dipotong di sembarang byte, termasuk di tengah huruf beraksen. */
const badan = (teks, n = 7) =>
  new ReadableStream({
    start(c) {
      const b = enc.encode(teks);
      for (let i = 0; i < b.length; i += n) c.enqueue(b.slice(i, i + n));
      c.close();
    },
  });
const sse = (...x) => x.map(e => `event: x\ndata: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join('');
let kiriman = [];
/** Pasang jawaban berurutan. Tiap jawaban: teks SSE, atau [status, isi]. */
function jawab(...daftar) {
  kiriman = [];
  globalThis.fetch = async (alamat, o) => {
    kiriman.push({ alamat, ...o, isi: o.body && JSON.parse(o.body) });
    const j = daftar.shift();
    if (j instanceof Error) throw j;
    return Array.isArray(j) ? new Response(JSON.stringify(j[1]), { status: j[0] }) : new Response(badan(j));
  };
}
const alat = [{ nama: 'cari', guna: 'g', skema: { type: 'object', properties: {} } }];
const claude = { id: 'anthropic', kunci: 'sk-ant-rahasia-123', model: 'claude-opus-5-6' };
const gemini = { id: 'gemini', kunci: 'AIza-rahasia-1', model: 'gemini-helium' };
const gpt = { id: 'openai', kunci: 'sk-rahasia-1', model: 'gpt-6.2-sol' };
const blok = (i, b, ...d) => [
  { type: 'content_block_start', index: i, content_block: b },
  ...d.map(x => ({ type: 'content_block_delta', index: i, delta: x })),
  { type: 'content_block_stop', index: i },
];
const tutup = alasan => [{ type: 'message_delta', delta: { stop_reason: alasan } }, { type: 'message_stop' }];

test('SSE: potongan byte, CRLF, komentar, dan DONE', async () => {
  const h = [];
  for await (const x of aliran(badan(': hai\r\n\r\ndata: {"a":"é☕"}\r\n\r\ndata: [DONE]\n\n', 1))) h.push(x);
  assert.deepEqual(h, [{ a: 'é☕' }, { habis: true }]);
});

test('Claude: teks, alat, dan pikiran dikirim balik utuh', async () => {
  jawab(
    sse(
      { type: 'message_start' },
      { type: 'ping' },
      ...blok(0, { type: 'thinking', thinking: '', signature: '' }, { type: 'signature_delta', signature: 'ttd' }),
      ...blok(
        1,
        { type: 'text', text: '' },
        { type: 'text_delta', text: 'Sebentar ' },
        { type: 'text_delta', text: 'ya' },
      ),
      ...blok(
        2,
        { type: 'tool_use', id: 't1', name: 'cari', input: {} },
        { type: 'input_json_delta', partial_json: '{"kata":' },
        { type: 'input_json_delta', partial_json: '"laut"}' },
      ),
      ...tutup('tool_use'),
    ),
  );
  let t = '';
  const r = await panggil(
    claude,
    { sistem: 's', pesan: [{ role: 'user', content: 'x' }], alat },
    {
      saatTeks: x => {
        t += x;
      },
    },
  );
  assert.equal(t, 'Sebentar ya');
  assert.equal(r.henti, 'alat');
  assert.deepEqual(r.panggilan, [{ id: 't1', nama: 'cari', input: { kata: 'laut' } }]);
  assert.deepEqual(r.asli, [
    {
      role: 'assistant',
      content: [
        { type: 'thinking', thinking: '', signature: 'ttd' },
        { type: 'text', text: 'Sebentar ya' },
        { type: 'tool_use', id: 't1', name: 'cari', input: { kata: 'laut' } },
      ],
    },
  ]);
  const k = kiriman[0];
  assert.equal(k.headers['x-api-key'], claude.kunci);
  assert.equal(k.headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(k.headers['anthropic-beta'], 'server-side-fallback-2026-07-01');
  assert.equal(k.isi.fallbacks, 'default');
  assert.equal(k.isi.output_config.effort, 'medium');
  assert.ok(!('thinking' in k.isi) && !('temperature' in k.isi));
  assert.ok(!k.alamat.includes(claude.kunci) && !k.body.includes(claude.kunci));
});
test('Claude: Haiku tanpa cadangan, model tak dikenal tanpa setelan khusus', async () => {
  const selesai = () => sse(...blok(0, { type: 'text', text: 'ok' }), ...tutup('end_turn'));
  jawab(selesai(), selesai());
  await panggil({ ...claude, model: 'claude-haiku-5-5' }, { sistem: '', pesan: [] });
  await panggil({ ...claude, model: 'claude-lain-9' }, { sistem: '', pesan: [] });
  assert.ok(!('fallbacks' in kiriman[0].isi) && kiriman[0].isi.output_config);
  assert.ok(!('output_config' in kiriman[1].isi) && !kiriman[1].headers['anthropic-beta']);
});
test('Claude: model cadangan mengambil alih, sisa model pertama dibuang', async () => {
  jawab(
    sse(
      ...blok(0, { type: 'thinking', thinking: '', signature: 'a' }),
      ...blok(1, { type: 'tool_use', id: 't0', name: 'cari', input: {} }),
      ...blok(2, { type: 'fallback', from: 'x', to: 'y' }),
      ...blok(3, { type: 'text', text: '' }, { type: 'text_delta', text: 'Ini.' }),
      ...tutup('end_turn'),
    ),
  );
  assert.deepEqual(
    (await panggil(claude, { sistem: '', pesan: [] })).asli[0].content.map(b => b.type),
    ['fallback', 'text'],
  );
});
test('Claude: ditolak, terpotong, dan putus di tengah', async () => {
  jawab(
    sse(...tutup('refusal')),
    sse(...blok(0, { type: 'text', text: 'a' }), ...tutup('max_tokens')),
    sse(...blok(0, { type: 'text', text: '' }, { type: 'text_delta', text: 'setengah' })),
    sse({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }),
  );
  assert.equal((await panggil(claude, { sistem: '', pesan: [] })).henti, 'tolak');
  assert.equal((await panggil(claude, { sistem: '', pesan: [] })).henti, 'penuh');
  await assert.rejects(panggil(claude, { sistem: '', pesan: [] }), { jenis: 'terputus' });
  await assert.rejects(panggil(claude, { sistem: '', pesan: [] }), { jenis: 'sibuk' });
});

test('OpenAI: jalur respon, tidak disimpan, semua butir dikirim balik', async () => {
  const pikir = { type: 'reasoning', id: 'r', encrypted_content: 'zzz' };
  const fn = { type: 'function_call', call_id: 'c1', name: 'cari', arguments: '{"kata":"laut"}' };
  jawab(
    sse(
      { type: 'response.output_text.delta', delta: 'Hai' },
      { type: 'response.output_item.done', output_index: 0, item: pikir },
      { type: 'response.output_item.done', output_index: 1, item: fn },
      { type: 'response.completed', response: {} },
    ),
  );
  const r = await panggil(gpt, { sistem: 's', pesan: [], alat });
  assert.deepEqual(r.asli, [pikir, fn]);
  assert.deepEqual(r.panggilan, [{ id: 'c1', nama: 'cari', input: { kata: 'laut' } }]);
  assert.equal(kiriman[0].isi.store, false);
  assert.match(kiriman[0].alamat, /\/v1\/responses$/);
  assert.deepEqual(pesanHasil('openai', [{ id: 'c1', isi: 'x' }]), [
    { type: 'function_call_output', call_id: 'c1', output: 'x' },
  ]);
  jawab(sse({ type: 'response.output_text.delta', delta: 'Hai' }));
  await assert.rejects(panggil(gpt, { sistem: '', pesan: [] }), { jenis: 'terputus' });
});
test('Gemini: tanda tangan pikiran ikut, dua alat dengan index sama tidak tercampur', async () => {
  const lebih = { google: { thought_signature: 'ttd' } };
  jawab(
    sse(
      { choices: [{ delta: { content: 'a' } }] },
      {
        choices: [
          {
            delta: {
              tool_calls: [
                { index: 0, id: 'x1', function: { name: 'cari', arguments: '{"kata":"a"}' }, extra_content: lebih },
              ],
            },
          },
        ],
      },
      {
        choices: [
          {
            delta: { tool_calls: [{ index: 0, id: 'x2', function: { name: 'cari', arguments: '{"kata":"b"}' } }] },
            finish_reason: 'tool_calls',
          },
        ],
      },
      '[DONE]',
    ),
  );
  const r = await panggil(gemini, { sistem: 's', pesan: [], alat });
  assert.deepEqual(
    r.panggilan.map(p => p.input.kata),
    ['a', 'b'],
  );
  assert.deepEqual(r.asli[0].tool_calls[0].extra_content, lebih);
  assert.ok(!('extra_content' in r.asli[0].tool_calls[1]));
  assert.equal(kiriman[0].headers.authorization, 'Bearer ' + gemini.kunci);
});
test('DeepSeek dan OpenRouter: pikiran digabung lalu dikirim balik; potongan alat disambung', async () => {
  jawab(
    sse(
      { choices: [{ delta: { reasoning_content: 'hm' } }] },
      {
        choices: [
          {
            delta: {
              reasoning_content: 'm',
              tool_calls: [{ index: 0, id: 'a', function: { name: 'cari', arguments: '{"ka' } }],
            },
          },
        ],
      },
      {
        choices: [
          { delta: { tool_calls: [{ index: 0, function: { arguments: 'ta":"z"}' } }] }, finish_reason: 'tool_calls' },
        ],
      },
    ),
    sse(
      { choices: [{ delta: { reasoning_details: [{ n: 1 }] } }] },
      { choices: [{ delta: { content: 'ya', reasoning_details: [{ n: 2 }] }, finish_reason: 'stop' }] },
      '[DONE]',
    ),
  );
  const a = await panggil({ id: 'deepseek', kunci: 'k', model: 'm' }, { sistem: '', pesan: [], alat });
  const b = await panggil({ id: 'openrouter', kunci: 'k', model: 'm' }, { sistem: '', pesan: [] });
  assert.equal(a.asli[0].reasoning_content, 'hmm');
  assert.deepEqual(a.panggilan[0].input, { kata: 'z' });
  assert.deepEqual(b.asli[0].reasoning_details, [{ n: 1 }, { n: 2 }]);
});

test('galat: jenisnya tepat dan kunci tidak pernah ikut tampil', async () => {
  const kasus = [
    [claude, 401, { error: { type: 'authentication_error', message: 'invalid x-api-key' } }, 'kunci'],
    [
      gemini,
      400,
      [{ error: { code: 400, message: 'Please pass a valid API key.', status: 'INVALID_ARGUMENT' } }],
      'kunci',
    ],
    [gpt, 401, { error: { code: 'invalid_api_key', message: `Incorrect API key provided: ${gpt.kunci}` } }, 'kunci'],
    [gpt, 429, { error: { code: 'insufficient_quota', message: 'You exceeded your current quota' } }, 'saldo'],
    [claude, 400, { error: { type: 'invalid_request_error', message: 'Your credit balance is too low' } }, 'saldo'],
    [claude, 429, { error: { type: 'rate_limit_error', message: 'x' } }, 'batas'],
    [claude, 529, { error: { type: 'overloaded_error' } }, 'sibuk'],
    [gemini, 404, [{ error: { message: 'models/x is not found' } }], 'model'],
    [gpt, 400, { error: { code: 'context_length_exceeded', message: 'x' } }, 'besar'],
    [gpt, 400, { error: { message: `aneh ${gpt.kunci}` } }, 'lain'],
  ];
  for (const [ai, status, isi, jenis] of kasus) {
    jawab([status, isi], [status, isi], [status, isi]);
    await assert.rejects(panggil(ai, { sistem: '', pesan: [] }), e => {
      assert.equal(e.jenis, jenis, JSON.stringify(isi));
      assert.ok(!e.message.includes(ai.kunci));
      return true;
    });
    assert.equal(kiriman.length, ['sibuk', 'batas'].includes(jenis) ? 3 : 1, jenis);
  }
  jawab(new TypeError('Failed to fetch'));
  await assert.rejects(panggil(claude, { sistem: '', pesan: [] }), { jenis: 'offline' });
  const h = new AbortController();
  h.abort();
  jawab(new DOMException('x', 'AbortError'));
  await assert.rejects(panggil(claude, { sistem: '', pesan: [] }, { signal: h.signal }), { jenis: 'batal' });
});
test('cek kunci dan daftar model', async () => {
  jawab([200, { data: [{ id: 'models/gemini-helium' }, { id: 'models/gemini-embedding-9' }] }]);
  assert.deepEqual(await cekKunci('gemini', 'k'), ['gemini-helium']);
  jawab([401, { error: {} }]);
  await assert.rejects(cekKunci('openrouter', 'k'), { jenis: 'kunci' });
  assert.match(kiriman[0].alamat, /\/key$/);
  assert.deepEqual(saringModel(['b', 'a', 'a', 'x-tts']), ['a', 'b']);
  assert.deepEqual(saranModel('gemini', ['lain']), []);
  assert.equal(saranModel('gemini').length, 3);
});
test('semua alamat penyedia diizinkan CSP, dan tidak ada yang berlebih', () => {
  const izin = /connect-src ([^;]*)/
    .exec(readFileSync(new URL('../public/_headers', import.meta.url), 'utf8'))[1]
    .split(' ')
    .filter(x => x.startsWith('https:') && !x.includes('fonts.'));
  assert.deepEqual(izin.sort(), [...new Set(Object.values(PENYEDIA).map(p => new URL(p.alamat).origin))].sort());
});

// ---------- apa yang boleh dibaca ----------
const peta = (...r) => new Map(r.map(([id, jenis, isi]) => [id, { id, jenis, isi }]));
const c = (teks, lebih) => ({ teks, dibuat: 1, diubah: 1, ...lebih });
test('yang rahasia tidak pernah lewat', () => {
  const s = peta(
    ['f1', 'folder', { nama: 'Rumah' }],
    ['f2', 'folder', { nama: 'Pribadi', tanpaAi: 1 }],
    ['a', 'catatan', c('mawar biasa')],
    ['b', 'catatan', c('mawar terkunci', { kunci: { x: 1 } })],
    ['c', 'catatan', c('mawar sampah', { buang: 5 })],
    ['d', 'catatan', c('mawar ditandai', { tanpaAi: 1 })],
    ['e', 'catatan', c('mawar rumah', { folder: 'f1' })],
    ['g', 'catatan', c('mawar pribadi', { folder: 'f2' })],
    ['h', 'catatan', c('mawar folder hilang', { folder: 'f9' })],
    ['i', 'catatan', c('mawar sisa', { kunciLain: [1] })],
    ['t', 'tugas', { teks: 'mawar tugas', tanggal: '2026-01-02', dibuat: 1 }],
    ['hari-2026-01-02', 'hari', { berhasil: 'mawar mekar' }],
  );
  assert.deepEqual(
    [...s.values()].filter(r => boleh(r, s)).map(r => r.id),
    ['a', 'e', 't', 'hari-2026-01-02'],
  );
  assert.deepEqual(
    [...s.values()].filter(r => boleh(r, s, false)).map(r => r.id),
    ['a', 'e'],
  );
  const p = new Pembaca(s);
  const t = p.cari({ kata: 'mawar' }) + p.cari({});
  assert.ok(!/terkunci|sampah|ditandai|pribadi|hilang|sisa/i.test(t), t);
  assert.match(t, /^4 hasil/);
  assert.match(new Pembaca(s, false).cari({ kata: 'mawar' }), /^2 hasil/);
  assert.ok(!daftarAlat(false).some(a => a.nama === 'lihat_hari'));
  assert.ok(!new Pembaca(s, false).lihat_hari({ dari: '2026-01-01', sampai: '2026-01-05' }).includes('mekar'));
  const no = p.nomor.get('a');
  assert.match(p.baca({ nomor: [no] }), /mawar biasa/);
  s.get('a').isi = c('mawar biasa', { kunci: {} });
  assert.ok(!p.masihBoleh);
  assert.equal(p.sumber(no), null);
  assert.match(p.baca({ nomor: [no] }), /tidak ada/);
  assert.match(p.baca({ nomor: [99, 'x'] }), /tidak ada/);
});
test('pencarian: urutan, tanggal, aksen, lanjutan, dan catatan panjang', () => {
  const s = peta(
    ...Array.from({ length: 30 }, (_, i) => ['n' + i, 'catatan', c(`Biasa ${i}\nhari biasa`)]),
    [
      'z',
      'catatan',
      c('Resep kopi\nkopi café susu', { dibuat: Date.UTC(2025, 4, 5, 9), diubah: Date.UTC(2025, 4, 6, 9) }),
    ],
    ['y', 'catatan', c('Lain\nsekali minum kopi hari itu')],
    ['p', 'catatan', c('Panjang\n' + 'kata '.repeat(6000) + '\n![](foto:abc)')],
  );
  const p = new Pembaca(s);
  assert.match(p.cari({ kata: 'kopi hari' }).split('\n')[1], /Resep kopi/);
  assert.match(p.cari({ kata: 'cafe' }), /^1 hasil/);
  assert.match(p.cari({ kata: 'biasa', lewati: 24 }), /urutan 25 sampai 30/);
  assert.match(p.cari({ dari: '2025-05-01', sampai: '2025-05-31' }), /^1 hasil/);
  assert.match(p.cari({ kata: 'zzz' }), /Tidak ketemu/);
  p.cari({ kata: 'panjang' });
  const no = p.nomor.get('p');
  const a = p.baca({ nomor: [no] });
  const mulai = +/mulai=(\d+)/.exec(a)[1];
  let t = p.baca({ nomor: [no], mulai });
  assert.match(t, /mulai=/);
  t = p.baca({ nomor: [no], mulai: mulai * 2 });
  assert.ok(t.includes('[foto]') && !t.includes('foto:abc'));
});
test('lihat_hari: rutin dihitung sesuai jadwal, tanggal ngawur ditolak', () => {
  const k = tgl();
  const s = peta(
    ['r', 'rutin', { nama: 'Lari', mulai: geser(k, -3), hari: [] }],
    ['hari-' + geser(k, -1), 'hari', { berhasil: 'sampai garis', cek: { r: 1 } }],
    ['t', 'tugas', { teks: 'bayar listrik', tanggal: geser(k, -1), selesai: null, dibuat: 1 }],
  );
  const t = new Pembaca(s).lihat_hari({ dari: geser(k, -6), sampai: k });
  assert.match(t, /Lari: 1 dari 4 kali/);
  assert.match(t, /sampai garis/);
  assert.match(t, /belum selesai: bayar listrik/);
  assert.match(new Pembaca(s).lihat_hari({ dari: 'kemarin', sampai: k }), /YYYY/);
});

test('catatan bertanda yang cocok disebut di layar, yang terkunci dan dibuang tidak', () => {
  const s = peta(
    ['a', 'catatan', c('Kesal sama kakak\npinjam uang dua kali', { tanpaAi: 1 })],
    ['b', 'catatan', c('kakak pinjam uang', { kunci: { a: 1 } })],
    ['d', 'catatan', c('kakak pinjam uang', { tanpaAi: 1, buang: 1 })],
    ['e', 'catatan', c('kakak pinjam uang biasa')],
  );
  assert.deepEqual(cocokDitandai(s, 'kakak pinjam uang berapa kali?'), [
    { judul: 'Kesal sama kakak', ke: '#/catatan/a' },
  ]);
  assert.deepEqual(cocokDitandai(s, 'resep rendang kakak ibu'), []);
  assert.deepEqual(cocokDitandai(s, 'apa itu?'), []);
});

test('isian hari yang baru (overall, momen) ikut terbaca, yang lama tetap', () => {
  const h = 'hari-' + tgl();
  const isi = lihat({
    id: h,
    jenis: 'hari',
    isi: { overall: 'Capek', momen: 'Makan bareng ibu', berhasil: 'Lari' },
  }).isi;
  assert.equal(isi, 'Overall: Capek\nMomen: Makan bareng ibu\nKemenangan: Lari');
});

test('contoh pertanyaan hanya yang ada jawabannya', () => {
  const k = tgl();
  const h = (n, x) => ['hari-' + geser(k, -n), 'hari', x];
  assert.deepEqual(
    contohTanya(peta(['c-selamat-datang', 'catatan', c('Contoh catatan yang cukup panjang untuk dihitung ya')])),
    [],
  );
  assert.deepEqual(
    contohTanya(peta(['r', 'catatan', c('Rahasia negara\nyang panjang sekali isinya sampai lewat', { tanpaAi: 1 })])),
    [],
  );
  const s = peta(
    ['a', 'catatan', c('Resep rendang ibu\ndaging dua kilo, santan, dan bumbu')],
    h(1, { hambatan: 'ngantuk' }),
    h(2, { hambatan: 'macet' }),
  );
  assert.deepEqual(contohTanya(s), [
    'Apa yang paling sering menghambatku sebulan ini?',
    'Apa inti catatan “Resep rendang ibu”?',
    'Minggu ini aku sudah ngapain saja?',
  ]);
  assert.equal(contohTanya(s, false).length, 1);
});

// ---------- obrolan ----------
const teksC = (t, a = 'end_turn') =>
  sse(...blok(0, { type: 'text', text: '' }, { type: 'text_delta', text: t }), ...tutup(a));
const alatC = (n, i) =>
  sse(
    ...blok(
      0,
      { type: 'tool_use', id: 'q' + Math.random(), name: n, input: {} },
      { type: 'input_json_delta', partial_json: JSON.stringify(i) },
    ),
    ...tutup('tool_use'),
  );
test('obrolan: mencari, menjawab, dan riwayat hanya bertambah', async () => {
  const s = peta(['a', 'catatan', c('Liburan\nke laut')]);
  const o = new Obrolan(claude, s, true);
  const kerja = [];
  jawab(alatC('cari', { kata: 'laut' }), teksC('Ke laut [1].'), teksC('Sama-sama.'));
  assert.equal(await o.tanya('ke mana?', { saat: { kerja: n => kerja.push(n) } }), 'Ke laut [1].');
  assert.deepEqual(kerja, ['cari']);
  assert.equal(o.pembaca.sumber(1).ke, '#/catatan/a');
  await o.tanya('makasih');
  const [x, y, z] = kiriman.map(k => k.isi.messages);
  assert.deepEqual(y.slice(0, x.length), x);
  assert.deepEqual(z.slice(0, y.length), y);
  assert.match(JSON.stringify(y), /ke laut/);
});
test('obrolan: gagal di tengah mengembalikan riwayat; catatan yang baru dikunci menghentikannya', async () => {
  const s = peta(['a', 'catatan', c('Liburan\nke laut')]);
  const o = new Obrolan(claude, s, true);
  jawab(alatC('cari', { kata: 'laut' }), sse(...blok(0, { type: 'text', text: 'set' })));
  await assert.rejects(o.tanya('x'), { jenis: 'terputus' });
  assert.deepEqual([o.riwayat, o.huruf], [[], 0]);
  s.get('a').isi = c('Liburan', { kunci: {} });
  jawab(teksC('x'));
  await assert.rejects(o.tanya('lagi'), { jenis: 'berubah' });
  assert.equal(kiriman.length, 0);
});
test('obrolan: alat ngawur tidak merusak apa pun, putarannya dibatasi, usulan tidak menyimpan', async () => {
  const s = peta(['a', 'catatan', c('Liburan\nke laut')]);
  const o = new Obrolan(claude, s, true);
  const usul = [];
  jawab(
    alatC('constructor', {}),
    alatC('hapus', { id: 'a' }),
    alatC('usulkan_catatan', { judul: 'J', isi: '- a' }),
    teksC('Siap.'),
  );
  assert.equal(await o.tanya('x', { saat: { usul: u => usul.push(u) } }), 'Siap.');
  assert.deepEqual(usul, [{ judul: 'J', isi: '- a' }]);
  assert.equal(s.size, 1);
  assert.equal(JSON.stringify(o.riwayat).match(/Alat ini tidak ada/g).length, 2);
  jawab(...Array.from({ length: 8 }, () => alatC('cari', { kata: 'laut' })), teksC('Cukup.'));
  assert.equal(await o.tanya('y'), 'Cukup.');
  assert.deepEqual(
    kiriman.map(k => k.isi.tool_choice?.type),
    [...Array(8).fill(undefined), 'none'],
  );
});
test('rapikan: foto tidak hilang, tidak ganda, dan alamatnya tidak terkirim', () => {
  const asli = 'judul\n![](foto:a1)\nisi\n![](foto:b2)';
  const { teks, foto } = lepasFoto(asli);
  assert.equal(teks, 'judul\n[[foto 1]]\nisi\n[[foto 2]]');
  assert.equal(
    pasangFoto(
      '```markdown\n# Judul\n\n\n\n* Isi\n## Bab\n[[foto 2]]\n[[foto 2]]\n[[foto 7]]\n![x](https://jahat.id/a.png)\n```',
      foto,
      asli,
    ),
    'Judul\n\n- Isi\n# Bab\n![](foto:b2)\n![](foto:a1)',
  );
});
