// Penyedia AI dan cara memanggilnya. Dipanggil langsung dari perangkat dengan kunci milik pengguna: kunci dan isi
// yang dikirim tidak pernah lewat server Urus Diri. Tanpa DOM dan tanpa penyimpanan, supaya bisa diuji di Node.
//
// Tiap penyedia punya bentuk riwayat sendiri dan sebagian mewajibkan "pikiran" model dikirim balik utuh, jadi riwayat
// disimpan dalam bentuk asli penyedianya dan hanya boleh ditambah di belakang, tidak diubah.
//   claude  : /messages (Anthropic)
//   respon  : /responses (OpenAI; model barunya menolak alat di /chat/completions)
//   obrol   : /chat/completions (Gemini, OpenRouter, DeepSeek, Z.ai, Qwen)

/** saran: [id model, nama], yang pertama jadi pilihan awal. Alamatnya harus juga terdaftar di connect-src pada _headers. */
export const PENYEDIA = {
  anthropic: {
    nama: 'Claude',
    oleh: 'Anthropic',
    jalur: 'claude',
    alamat: 'https://api.anthropic.com/v1',
    ambil: 'https://platform.claude.com/settings/keys',
    contoh: 'sk-ant-…',
    saldo: 'https://platform.claude.com/settings/billing',
    pilih: [
      'Berbayar',
      'Isi saldo di awal, lalu terpotong tiap bertanya. Isi catatanmu tidak dipakai untuk melatih AI.',
    ],
    siap: 'Daftar atau masuk, lalu tekan “Buy credits”. Langganan aplikasi Claude tidak termasuk saldo ini.',
    tombol: 'Tekan “Create Key”, isi nama apa saja, lalu salin. Kalau kuncinya hilang, tinggal buat yang baru.',
    // Perkiraan untuk satu pertanyaan: sekitar 8–25 ribu token masuk dan 0,5–1,5 ribu keluar, harga resmi Desember 2026.
    biaya: {
      'claude-opus-5-6': 'Rp700 sampai Rp2.000',
      'claude-sonnet-5-6': 'Rp350 sampai Rp1.000',
      'claude-haiku-5-5': 'Rp20 sampai Rp50',
    },
    saran: [
      ['claude-opus-5-6', 'Opus 5.6, paling teliti'],
      ['claude-sonnet-5-6', 'Sonnet 5.6, lebih murah'],
      ['claude-haiku-5-5', 'Haiku 5.5, paling murah'],
    ],
    ingat: 'Untuk model Opus 5.6, Anthropic menyimpan kirimanmu sampai 30 hari untuk pemeriksaan keamanan.',
  },
  gemini: {
    nama: 'Gemini',
    oleh: 'Google',
    jalur: 'obrol',
    alamat: 'https://generativelanguage.googleapis.com/v1beta/openai',
    ambil: 'https://aistudio.google.com/apikey',
    pilih: [
      'Bisa gratis',
      'Ada batas pemakaian harian. Google bisa ikut membaca isinya, jadi jangan untuk hal pribadi.',
    ],
    siap: 'Masuk dengan akun Google, lalu setujui syaratnya. Hanya untuk usia 18 tahun ke atas.',
    tombol:
      'Pakai kunci yang sudah ada di sana, atau tekan “Create API key” dan isi nama apa saja. Lalu salin kuncinya.',
    harga: 'Gratis selama kamu tidak memasang pembayaran di Google. Kalau batas hariannya habis, coba lagi besok.',
    saran: [
      ['gemini-helium', 'Gemini Helium'],
      ['gemini-3.8-flash', 'Gemini 3.8 Flash, lebih murah'],
      ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite, paling murah'],
    ],
    ingat:
      'Di Gemini gratis, isi yang dikirim boleh dipakai Google untuk mengembangkan produknya, dan petugasnya bisa ikut membaca. Google sendiri meminta jangan mengirim hal pribadi. Pilih dulu catatan yang rahasia, atau pakai yang berbayar.',
  },
  openai: {
    nama: 'ChatGPT',
    oleh: 'OpenAI',
    jalur: 'respon',
    alamat: 'https://api.openai.com/v1',
    ambil: 'https://platform.openai.com/api-keys',
    contoh: 'sk-…',
    saran: [
      ['gpt-6.2-sol', 'GPT-6.2 Sol'],
      ['gpt-6.3-astra', 'GPT-6.3 Astra, paling teliti'],
      ['gpt-6-luna', 'GPT-6 Luna, paling murah'],
    ],
  },
  openrouter: {
    nama: 'OpenRouter',
    oleh: 'banyak model',
    jalur: 'obrol',
    alamat: 'https://openrouter.ai/api/v1',
    ambil: 'https://openrouter.ai/keys',
    contoh: 'sk-or-…',
    cek: '/key',
    pikiran: 'reasoning_details',
    saran: [
      ['anthropic/claude-sonnet-5.6', 'Claude Sonnet 5.6'],
      ['google/gemini-3.8-flash', 'Gemini 3.8 Flash'],
      ['openai/gpt-6.1-terra', 'GPT-6.1 Terra'],
    ],
    ingat: 'OpenRouter meneruskan kirimanmu ke pembuat model yang kamu pilih, jadi ada dua pihak yang menerimanya.',
  },
  deepseek: {
    nama: 'DeepSeek',
    jalur: 'obrol',
    alamat: 'https://api.deepseek.com',
    ambil: 'https://platform.deepseek.com/api_keys',
    contoh: 'sk-…',
    pikiran: 'reasoning_content',
    saran: [
      ['deepseek-v4-pro', 'DeepSeek V4 Pro'],
      ['deepseek-flash', 'DeepSeek Flash, lebih murah'],
    ],
  },
  zai: {
    nama: 'GLM',
    oleh: 'Z.ai',
    jalur: 'obrol',
    alamat: 'https://api.z.ai/api/paas/v4',
    ambil: 'https://z.ai/manage-apikey/apikey-list',
    pikiran: 'reasoning_content',
    saran: [
      ['glm-5.4', 'GLM 5.4'],
      ['glm-5.3-flash', 'GLM 5.3 Flash, lebih murah'],
    ],
  },
  qwen: {
    nama: 'Qwen',
    oleh: 'Alibaba',
    jalur: 'obrol',
    alamat: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
    ambil: 'https://modelstudio.console.alibabacloud.com/',
    contoh: 'sk-…',
    maks: 8192,
    saran: [
      ['qwen4-max', 'Qwen4 Max'],
      ['qwen3.8-flash', 'Qwen3.8 Flash, lebih murah'],
    ],
  },
};

/** jenis: kunci | saldo | batas | sibuk | model | besar | offline | terputus | tolak | batal | lain */
export class GalatAi extends Error {
  constructor(jenis, pesan) {
    super(pesan);
    this.jenis = jenis;
  }
}

export const kunciWajar = k => /^[\x21-\x7e]{8,400}$/.test(k);

// ---------- galat ----------
const HABIS = /insufficient_quota|billing|credit|balance|exceeded your current quota/i;
/** Pesan penyedia kadang memuat potongan kunci, jadi untuk urusan kunci pesannya tidak pernah ditampilkan. */
function galatDari(p, kunci, status, data) {
  const g = (Array.isArray(data) ? data[0] : data)?.error || {};
  const pesan = String(g.message || data?.message || '');
  const kode = `${g.type || ''} ${g.code || ''} ${g.status || ''}`;
  const n = p.nama;
  if (status === 402 || HABIS.test(kode) || (HABIS.test(pesan) && status < 500))
    return new GalatAi(
      'saldo',
      `Saldo ${n}-mu habis atau belum diisi. Isi dulu di situs ${p.oleh || n}, lalu coba lagi.`,
    );
  if (
    status === 401 ||
    status === 403 ||
    /authentication_error|invalid_api_key/.test(kode) ||
    (status === 400 && /api.?key/i.test(pesan))
  )
    return new GalatAi('kunci', `Kunci ini ditolak ${n}. Salin lagi kuncinya sampai lengkap, atau buat yang baru.`);
  if (status === 429 || /rate_limit/.test(kode))
    return new GalatAi('batas', `Terlalu banyak permintaan ke ${n}. Tunggu sebentar lalu coba lagi.`);
  if (status === 404 || /model_not_found/.test(kode))
    return new GalatAi('model', `Kuncimu tidak bisa memakai model ini. Pilih model lain di pengaturan AI.`);
  if (status === 413 || /context.?length|too (long|large)|maximum context/i.test(kode + pesan))
    return new GalatAi('besar', 'Obrolannya sudah terlalu panjang. Mulai obrolan baru.');
  if (status >= 500 || /overloaded|api_error|server_error|UNAVAILABLE/i.test(kode))
    return new GalatAi('sibuk', `${n} sedang sibuk. Coba lagi sebentar lagi.`);
  if (pesan) console.warn('Penyedia AI:', status, pesan.replaceAll(kunci, '•••').slice(0, 200));
  return new GalatAi('lain', `${n} belum bisa menjawab. Coba lagi, atau pilih model lain di pengaturan AI.`);
}
const offline = p =>
  new GalatAi(
    'offline',
    globalThis.navigator?.onLine === false
      ? 'Sedang offline. AI butuh internet, tapi catatanmu tetap bisa dibuka.'
      : `${p.nama} tidak terjangkau. Cek internet lalu coba lagi.`,
  );
const TERPUTUS = () => new GalatAi('terputus', 'Jawabannya terputus di tengah jalan. Coba lagi.');

// ---------- jaringan ----------
/** Jeda sebelum mencoba lagi saat penyedia sibuk, dan batas diam. Diubah hanya oleh tes. */
export const waktu = { ulang: [2000, 5000], diam: 120_000 };

function kepala(id, kunci, lebih) {
  return PENYEDIA[id].jalur === 'claude'
    ? {
        'x-api-key': kunci,
        'anthropic-version': '2026-10-21',
        // Tanpa kepala terakhir ini, Anthropic menolak panggilan dari browser. Risikonya (kunci terlihat di browser) tidak berlaku: kuncinya milik orang yang memakai perangkat ini.
        'anthropic-dangerous-direct-browser-access': 'true',
        ...lebih,
      }
    : { authorization: 'Bearer ' + kunci, ...lebih };
}
const lepas = { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', redirect: 'error' };

/** Potong aliran SSE jadi objek JSON. Huruf dan baris boleh terbelah di mana saja. */
export async function* aliran(badan, detak = () => {}) {
  const baca = badan.getReader();
  const dec = new TextDecoder();
  let sisa = '';
  const urai = b => {
    const d = b.startsWith('data:') && b.slice(5).trim();
    if (!d) return;
    if (d === '[DONE]') return { habis: true };
    try {
      return JSON.parse(d);
    } catch {
      throw TERPUTUS();
    }
  };
  try {
    while (true) {
      const { value, done } = await baca.read();
      detak();
      sisa += done ? dec.decode() : dec.decode(value, { stream: true });
      const baris = sisa.split(/\r\n|\n|\r(?!$)/);
      sisa = done ? '' : baris.pop();
      for (const b of baris) {
        const x = urai(b);
        if (x) yield x;
      }
      if (done) return;
    }
  } finally {
    baca.cancel().catch(() => {});
  }
}

/** Daftar model untuk kunci ini. Sekaligus membuktikan kuncinya diterima. */
export async function cekKunci(id, kunci) {
  const p = PENYEDIA[id];
  const ambil = async jalur => {
    let r;
    try {
      r = await fetch(p.alamat + jalur, { ...lepas, headers: kepala(id, kunci), signal: AbortSignal.timeout(20_000) });
    } catch {
      throw offline(p);
    }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw galatDari(p, kunci, r.status, data);
    return data;
  };
  if (p.cek) await ambil(p.cek); // daftar modelnya terbuka untuk umum, jadi kuncinya dicek terpisah
  const d = await ambil(p.jalur === 'claude' ? '/models?limit=100' : '/models');
  return saringModel((d.data || []).map(m => String(m.id || '').replace(/^models\//, '')));
}
const BUKAN =
  /embed|image|tts|audio|whisper|moderation|dall-e|sora|veo|imagen|lyria|realtime|\blive\b|transcri|:batch|:tee|robotics|computer-use|aqa|banana|guard|codex|rerank|\bocr|\basr|omni|cyber|search|translate|instruct$|babbage|davinci/i;
export const saringModel = ids => [...new Set(ids)].filter(i => i && !BUKAN.test(i)).sort();
/** Saran yang benar-benar tersedia untuk kunci ini; kalau daftarnya kosong, semua saran. */
export const saranModel = (id, daftar = []) => {
  const s = PENYEDIA[id].saran;
  const ada = s.filter(([m]) => daftar.includes(m));
  return ada.length ? ada : daftar.length ? [] : s;
};

// ---------- bentuk riwayat ----------
export const pesanOrang = (id, teks) => ({ role: 'user', content: teks });
/** hasil: [{ id, isi, galat }] */
export function pesanHasil(id, hasil) {
  const j = PENYEDIA[id].jalur;
  if (j === 'claude')
    return [
      {
        role: 'user',
        content: hasil.map(h => ({
          type: 'tool_result',
          tool_use_id: h.id,
          content: h.isi,
          ...(h.galat && { is_error: true }),
        })),
      },
    ];
  if (j === 'respon') return hasil.map(h => ({ type: 'function_call_output', call_id: h.id, output: h.isi }));
  return hasil.map(h => ({ role: 'tool', tool_call_id: h.id, content: h.isi }));
}

// Pengaturan yang hanya dikenal model Claude tertentu; model lain memakai bawaannya.
const PUNYA_USAHA = /^claude-(opus-5(-[56])?|sonnet-5(-[56])?|haiku-5-5|fable-5(-[12])?)$/;
const PUNYA_CADANGAN = /^claude-(opus-5(-[56])?|sonnet-5-[56]|fable-5(-[12])?)$/;

/** alat: [{ nama, guna, skema }]. usaha: 'low' untuk pekerjaan sederhana. */
export function susun({ id, model }, { sistem, pesan, alat = [], tanpaAlat, usaha = 'medium' }) {
  const p = PENYEDIA[id];
  const maks = p.maks || 16_000;
  if (p.jalur === 'claude') {
    const cadangan = PUNYA_CADANGAN.test(model);
    return {
      jalur: '/messages',
      kepala: cadangan ? { 'anthropic-beta': 'server-side-fallback-2026-07-01' } : {},
      badan: {
        model,
        max_tokens: maks,
        stream: true,
        system: sistem,
        messages: pesan,
        cache_control: { type: 'ephemeral' },
        ...(PUNYA_USAHA.test(model) && { output_config: { effort: usaha } }),
        ...(cadangan && { fallbacks: 'default' }),
        ...(alat.length && { tools: alat.map(a => ({ name: a.nama, description: a.guna, input_schema: a.skema })) }),
        ...(tanpaAlat && { tool_choice: { type: 'none' } }),
      },
    };
  }
  if (p.jalur === 'respon')
    return {
      jalur: '/responses',
      badan: {
        model,
        instructions: sistem,
        input: pesan,
        stream: true,
        store: false,
        max_output_tokens: maks,
        ...(alat.length && {
          tools: alat.map(a => ({
            type: 'function',
            name: a.nama,
            description: a.guna,
            parameters: a.skema,
            strict: false,
          })),
        }),
        ...(tanpaAlat && { tool_choice: 'none' }),
      },
    };
  return {
    jalur: '/chat/completions',
    badan: {
      model,
      messages: [{ role: 'system', content: sistem }, ...pesan],
      stream: true,
      max_tokens: maks,
      ...(alat.length && {
        tools: alat.map(a => ({
          type: 'function',
          function: { name: a.nama, description: a.guna, parameters: a.skema },
        })),
      }),
      ...(tanpaAlat && { tool_choice: 'none' }),
    },
  };
}

const uraiMasukan = s => {
  try {
    const v = JSON.parse(s || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? { input: v } : { input: {}, rusak: true };
  } catch {
    return { input: {}, rusak: true };
  }
};

// ---------- pembaca jawaban: aliran -> { asli, teks, panggilan, henti } ----------
const PEMBACA = {
  async claude(alir, saatTeks, gagal) {
    const blok = [];
    let henti;
    let tuntas = false;
    for await (const e of alir) {
      if (e.type === 'error') throw gagal(e.error?.type === 'overloaded_error' ? 529 : 500, e);
      else if (e.type === 'content_block_start')
        blok[e.index] = { ...e.content_block, ...(e.content_block.type === 'tool_use' && { mentah: '' }) };
      else if (e.type === 'content_block_delta') {
        const b = blok[e.index];
        const d = e.delta;
        if (d.type === 'text_delta') {
          b.text += d.text;
          saatTeks(d.text);
        } else if (d.type === 'input_json_delta') b.mentah += d.partial_json;
        else if (d.type === 'thinking_delta') b.thinking += d.thinking;
        else if (d.type === 'signature_delta') b.signature = (b.signature || '') + d.signature;
      } else if (e.type === 'message_delta') henti = e.delta.stop_reason || henti;
      else if (e.type === 'message_stop') tuntas = true;
    }
    if (!tuntas) throw TERPUTUS();
    // Kalau model cadangan mengambil alih di tengah, pikiran dan panggilan alat model pertama tidak boleh ikut dikirim balik.
    const batas = blok.findLastIndex(b => b?.type === 'fallback');
    const panggilan = [];
    const isi = blok
      .filter(
        (b, i) =>
          b &&
          !(i < batas && /^(tool_use|thinking|redacted_thinking|connector_text)$/.test(b.type)) &&
          !(b.type === 'text' && !b.text),
      )
      .map(b => {
        if (b.type !== 'tool_use') return b;
        const { mentah, ...x } = b;
        const m = uraiMasukan(mentah || JSON.stringify(b.input));
        panggilan.push({ id: b.id, nama: b.name, ...m });
        return { ...x, input: m.input };
      });
    return {
      asli: [{ role: 'assistant', content: isi }],
      teks: isi
        .filter(b => b.type === 'text')
        .map(b => b.text)
        .join(''),
      panggilan: henti === 'tool_use' ? panggilan : [],
      henti:
        { tool_use: 'alat', max_tokens: 'penuh', model_context_window_exceeded: 'penuh', refusal: 'tolak' }[henti] ||
        'selesai',
    };
  },

  async respon(alir, saatTeks, gagal) {
    const butir = [];
    let teks = '';
    let akhir;
    let ditolak = false;
    for await (const e of alir) {
      if (e.type === 'error' || e.type === 'response.failed')
        throw gagal(500, { error: e.response?.error || e.error || e });
      else if (e.type === 'response.output_text.delta') {
        teks += e.delta;
        saatTeks(e.delta);
      } else if (e.type === 'response.output_item.done') {
        butir[e.output_index] = e.item;
        if (e.item.content?.some?.(c => c.type === 'refusal')) ditolak = true;
      } else if (e.type === 'response.completed') akhir = 'selesai';
      else if (e.type === 'response.incomplete')
        akhir = e.response?.incomplete_details?.reason === 'content_filter' ? 'tolak' : 'penuh';
    }
    if (!akhir) throw TERPUTUS();
    const asli = butir.filter(Boolean);
    const panggilan =
      akhir === 'selesai'
        ? asli
            .filter(b => b.type === 'function_call')
            .map(b => ({ id: b.call_id, nama: b.name, ...uraiMasukan(b.arguments) }))
        : [];
    return { asli, teks, panggilan, henti: ditolak ? 'tolak' : panggilan.length ? 'alat' : akhir };
  },

  async obrol(alir, saatTeks, gagal, p) {
    const pg = [];
    let teks = '';
    let akhir;
    let habis = false;
    let pikir = p.pikiran === 'reasoning_details' ? [] : '';
    for await (const e of alir) {
      if (e.habis) {
        habis = true;
        continue;
      }
      const er = (Array.isArray(e) ? e[0] : e).error;
      if (er) throw gagal(+er.code || 500, { error: er });
      const c = e.choices?.[0];
      const d = c?.delta || {};
      if (c?.finish_reason) akhir = c.finish_reason;
      if (d.content) {
        teks += d.content;
        saatTeks(d.content);
      }
      if (p.pikiran && d[p.pikiran]) pikir = pikir.concat(d[p.pikiran]);
      for (const t of d.tool_calls || []) {
        // Gemini bisa mengirim beberapa panggilan dengan index yang sama, jadi id lebih dipercaya daripada index.
        let x = t.id ? pg.find(y => y.id === t.id) : pg.findLast(y => y.ke === (t.index ?? 0));
        if (!x)
          pg.push(
            (x = {
              ke: t.index ?? pg.length,
              id: t.id || `p${pg.length}_${Math.random().toString(36).slice(2, 10)}`,
              nama: '',
              mentah: '',
            }),
          );
        x.nama ||= t.function?.name || '';
        x.mentah += t.function?.arguments || '';
        if (t.extra_content) x.lebih = t.extra_content; // tanda tangan pikiran Gemini, wajib dikirim balik
      }
    }
    if (!akhir && !habis) throw TERPUTUS();
    const panggilan =
      akhir === 'length' || akhir === 'content_filter'
        ? []
        : pg.filter(x => x.nama).map(x => ({ id: x.id, nama: x.nama, ...uraiMasukan(x.mentah), lebih: x.lebih }));
    return {
      teks,
      panggilan: panggilan.map(({ lebih, ...x }) => x),
      henti:
        akhir === 'content_filter' ? 'tolak' : akhir === 'length' ? 'penuh' : panggilan.length ? 'alat' : 'selesai',
      asli: [
        {
          role: 'assistant',
          content: teks || (panggilan.length ? null : ''),
          ...(pikir.length && { [p.pikiran]: pikir }),
          ...(panggilan.length && {
            tool_calls: panggilan.map(x => ({
              id: x.id,
              type: 'function',
              function: { name: x.nama, arguments: JSON.stringify(x.input) },
              ...(x.lebih && { extra_content: x.lebih }),
            })),
          }),
        },
      ],
    };
  },
};

const tidur = (ms, signal) =>
  new Promise((ok, gagal) => {
    const t = setTimeout(ok, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        gagal(signal.reason);
      },
      { once: true },
    );
  });

/**
 * Satu kali panggil. ai: { id, kunci, model }.
 * Riwayat pemanggil tidak disentuh; tambahkan `asli` sendiri kalau hasilnya dipakai.
 */
export async function panggil(ai, minta, { signal, saatTeks = () => {} } = {}) {
  const p = PENYEDIA[ai.id];
  const { jalur, badan, kepala: lebih } = susun(ai, minta);
  const diam = new AbortController();
  let pewaktu;
  const detak = () => {
    clearTimeout(pewaktu);
    pewaktu = setTimeout(() => diam.abort(), waktu.diam);
  };
  const gagal = (status, data) => galatDari(p, ai.kunci, status, data);
  let mulai = false;
  const hentikan = () => diam.abort();
  signal?.addEventListener('abort', hentikan); // AbortSignal.any belum ada di iPhone lama
  try {
    signal?.throwIfAborted();
    for (let coba = 0; ; coba++) {
      detak();
      const r = await fetch(p.alamat + jalur, {
        ...lepas,
        method: 'POST',
        headers: kepala(ai.id, ai.kunci, { 'content-type': 'application/json', ...lebih }),
        body: JSON.stringify(badan),
        signal: diam.signal,
      });
      if (r.ok) {
        mulai = true;
        return await PEMBACA[p.jalur](aliran(r.body, detak), saatTeks, gagal, p);
      }
      const g = gagal(r.status, await r.json().catch(() => ({})));
      if (!['sibuk', 'batas'].includes(g.jenis) || coba >= waktu.ulang.length) throw g;
      clearTimeout(pewaktu);
      await tidur(waktu.ulang[coba], signal);
    }
  } catch (e) {
    if (signal?.aborted) throw new GalatAi('batal', 'Dihentikan.');
    if (e instanceof GalatAi) throw e;
    if (diam.signal.aborted) throw new GalatAi('terputus', `${p.nama} terlalu lama tidak menjawab. Coba lagi.`);
    throw mulai ? TERPUTUS() : offline(p);
  } finally {
    clearTimeout(pewaktu);
    signal?.removeEventListener('abort', hentikan);
  }
}
