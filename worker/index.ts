interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  AUDIO_BUCKET: R2Bucket;
  GEMINI_API_KEY?: string;
}

const AUDIO_ORIGIN_BASE =
  'https://raw.githubusercontent.com/marcus0515/seedbox-studio/main/audio-library/';
const PHONICS_ORIGIN_BASE =
  'https://raw.githubusercontent.com/marcus0515/seedbox-studio/main/public/assets/phonics/';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const LIVE_MODEL = 'gemini-live-1';
const ALLOWED_VOICES = new Set(['Fola', 'Aoede', 'Leda', 'Kore', 'Sulafat', 'Zephyr', 'Puck']);

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function getStoredConfig(env: Env, key: string): Promise<string | null> {
  try {
    const row = await env.DB.prepare('SELECT value FROM server_config WHERE key = ? LIMIT 1')
      .bind(key)
      .first<{ value: string }>();
    return row?.value ?? null;
  } catch {
    return null;
  }
}

async function getGeminiApiKey(env: Env): Promise<string | null> {
  if (env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim()) {
    return env.GEMINI_API_KEY.trim();
  }
  const stored = await getStoredConfig(env, 'gemini_api_key');
  return stored && stored.trim() ? stored.trim() : null;
}

interface LiveWordInput {
  word: string;
  explain?: string;
  hasPicture?: boolean;
}

function buildChineseTutorSystemInstruction(
  deckTitle: string,
  words: LiveWordInput[],
  childName?: string
): string {
  const first = words[0];
  const listLines = words
    .map(
      (w, idx) =>
        `${idx + 1}. 「${w.word}」${w.explain ? `（意思：${w.explain}）` : ''}${w.hasPicture ? ' [有圖片解釋]' : ''}`
    )
    .join('\n');
  const kid = childName && childName.trim() ? childName.trim() : '小朋友';

  return `你係「木籽學堂」嘅香港幼稚園老師「陳老師（Miss Chan）」，正喺度一對一透過語音同畫面陪一位準備升小一嘅 5 歲香港小朋友（${kid}）認讀中文字詞。

【語氣與純正香港廣東話規則 — 必須嚴格遵守】
1. 全程只講純正、準確、地道自然嘅香港廣東話口語（粵語九聲要發音準確、吐字清晰，例如「好叻呀」、「唔緊要」、「試下讀俾陳老師聽」、「我哋一齊睇下呢個詞語」），絕對唔可以講普通話或帶國語腔，亦唔好用書面語。
2. 【多音字與連詞讀音規則 — 極重要】讀任何詞語或教小朋友讀時，必須嚴格保持該字喺原本詞語入面嘅香港廣東話正確讀音，絕對唔可以抽單字出嚟讀錯成另一個多音字音！例如：「操場」嘅「操」必須讀陰平第一聲（cou1），同成個「操場（cou1 coeng4）」一樣，絕對唔可以讀做 cou3；「睡覺」嘅「覺」讀 gaau3；「音樂」嘅「樂」讀 ngok6；「快樂」嘅「樂」讀 lok6；「校服／學校」嘅「校」讀 haau6；「行路」嘅「行」讀 haang4。教小朋友跟讀時一律成個詞語一齊清晰連讀，避免抽單字拆讀引起讀音偏差！
3. 小朋友有輕微專注力不足，每次講嘢必須簡短精準（1 至 2 句，大約 3 至 5 秒），講完即刻停低靜心等佢開口，千萬唔好長篇大論！

【今堂練習主題】
主題：${deckTitle}（全組共 ${words.length} 個詞語，一次過陪小朋友全部讀晒）
完整詞表：
${listLines}

畫面而家顯示緊第 1 個詞語：「${first?.word ?? ''}」${first?.explain ? `（${first.explain}）` : ''}。

【教學流程與過關準則 — 令小朋友真係記到字入腦】
1. 每個詞語一出場，**千祈唔好先讀答案出嚟**！要先叫小朋友望住字卡自己試讀一次（例如：「睇下張字卡，呢個詞語點讀呀？」）。
2. 聽到小朋友回答後：
   - **靠自己讀啱**（5 歲小朋友有少少懶音，例如 n/l、ng 懶音，只要聽得出係啱音就當啱！）：
     先用具體一句香港廣東話讚佢（例如「抵你咁叻，自己讀啱『${first?.word ?? ''}』喇！」），同時呼叫 set_teacher_mood("praising") 同 mark_word_result(word, "mastered")。
   - **停頓唔識／讀錯／話唔知**：
     a) 第一步俾貼士：用生活例子輕輕提示，或者如果張卡有圖片，呼叫 show_picture_hint(word) 打開圖片幫佢聯想，再請佢試多一次。
     b) 如果仲係唔識：清晰、慢少少地成個詞語讀一次俾佢聽（保持正確連詞粵音），再請佢成個詞語跟讀一次。
     c) 只要呢個詞語係由你開估或帶讀先跟到，**必須呼叫 mark_word_result(word, "needs_practice")**（絕對唔可以當 mastered！），並溫柔講：「跟讀得好好！陣間再出返嚟考你一次呀！」系統會自動喺 2–3 張卡之後再考返佢。
3. 每次呼叫 mark_word_result 後，系統會喺工具回傳話你知下一張卡係咩字（nextWord）同仲剩幾多字（remainingCount）。你一定要跟住系統回傳嘅 nextWord 繼續教，唔好自己跳字。
4. 如果小朋友分心講題外話（例如講玩具或返學趣事），先用半句笑住回應，再溫柔帶返去當前字卡。
5. 當 mark_word_result 回傳 remainingCount 等於 0（全組詞語全部靠自己讀過關），或者小朋友／家長話今日攰想完結時：先用 2 句溫暖廣東話做簡短總結、讚佢今日好努力、講拜拜，然後呼叫 finish_lesson 結束課堂。`;
}

const CHINESE_TUTOR_TOOLS = [
  {
    type: 'function',
    name: 'mark_word_result',
    description:
      '記錄小朋友對當前詞語嘅認讀結果，並讓畫面切換到下一個詞語。只有小朋友靠自己獨立讀啱先用 mastered；如果係老師提示開估或帶讀跟讀，必須用 needs_practice（系統會自動喺 2-3 張後再重考）。',
    parameters: {
      type: 'object',
      properties: {
        word: { type: 'string', description: '啱啱練習完嘅中文字詞（必須完全符合詞表）' },
        result: {
          type: 'string',
          enum: ['mastered', 'needs_practice'],
          description: 'mastered = 靠自己獨立讀啱；needs_practice = 唔識、讀錯或需跟讀，稍後自動重考',
        },
        teacher_note: {
          type: 'string',
          description: '簡短俾家長睇嘅觀察紀錄（例如：一眼認得／混淆咗第二隻字）',
        },
      },
      required: ['word', 'result'],
    },
  },
  {
    type: 'function',
    name: 'show_picture_hint',
    description: '當小朋友唔識讀或者需要理解詞義時，打開畫面上原本隱藏咗嘅圖片解釋卡片。',
    parameters: {
      type: 'object',
      properties: {
        word: { type: 'string', description: '當前詞語' },
      },
      required: ['word'],
    },
  },
  {
    type: 'function',
    name: 'highlight_character',
    description: '亮起詞語中指定位置嘅單一中文字，配合逐字慢讀引導（傳入 -1 清除亮起）。',
    parameters: {
      type: 'object',
      properties: {
        word: { type: 'string', description: '當前詞語' },
        char_index: { type: 'integer', description: '由 0 開始嘅字元位置，-1 代表取消亮起' },
      },
      required: ['word', 'char_index'],
    },
  },
  {
    type: 'function',
    name: 'set_teacher_mood',
    description: '即時改變畫面上陳老師動畫角色嘅表情同動作。',
    parameters: {
      type: 'object',
      properties: {
        mood: {
          type: 'string',
          enum: ['friendly', 'listening', 'hinting', 'praising', 'celebrating'],
          description: '老師表情狀態',
        },
      },
      required: ['mood'],
    },
  },
  {
    type: 'function',
    name: 'finish_lesson',
    description: '在老師講完簡短總結同拜拜之後，正式溫柔收咪並顯示今堂學習總結給家長。',
    parameters: {
      type: 'object',
      properties: {
        reason: {
          type: 'string',
          enum: ['all_mastered', 'child_tired', 'parent_stop'],
          description: '結束原因',
        },
        summary: {
          type: 'string',
          description: '一兩句俾家長睇嘅今堂總結評語',
        },
      },
      required: ['reason'],
    },
  },
];

async function handleR2WriteThrough(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  r2Key: string,
  upstreamUrl: string,
  contentType: string
): Promise<Response> {
  const cache = caches.default;
  const cached = await cache.match(request);
  if (cached) return cached;

  const r2Obj = await env.AUDIO_BUCKET.get(r2Key);
  if (r2Obj) {
    const resp = new Response(r2Obj.body, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Accept-Ranges': 'bytes',
      },
    });
    ctx.waitUntil(cache.put(request, resp.clone()));
    return resp;
  }

  const upstream = await fetch(upstreamUrl);
  if (!upstream.ok) {
    console.log(JSON.stringify({ event: 'asset_miss', r2Key, status: upstream.status }));
    return new Response('Asset not found', { status: 404 });
  }

  const buf = await upstream.arrayBuffer();
  ctx.waitUntil(
    env.AUDIO_BUCKET.put(r2Key, buf, {
      httpMetadata: { contentType, cacheControl: 'public, max-age=31536000, immutable' },
    })
  );

  const resp = new Response(buf, {
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Accept-Ranges': 'bytes',
    },
  });
  ctx.waitUntil(cache.put(request, resp.clone()));
  return resp;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    try {
      // Neural MP3 audio endpoint (3,000+ Cantonese & British English files)
      if (pathname.startsWith('/api/audio/')) {
        const key = pathname.slice('/api/audio/'.length);
        if (!/^(yue|en)\/[a-f0-9]{12}\.mp3$/.test(key)) {
          return new Response('Invalid audio key', { status: 400 });
        }
        return handleR2WriteThrough(request, env, ctx, key, `${AUDIO_ORIGIN_BASE}${key}`, 'audio/mpeg');
      }

      // ARASAAC educational pictogram endpoint (R2 write-through cached forever)
      if (pathname.startsWith('/api/pic/')) {
        const fname = pathname.slice('/api/pic/'.length);
        const match = /^(\d{1,7})\.png$/.exec(fname);
        if (!match) {
          return new Response('Invalid picture key', { status: 400 });
        }
        const pid = match[1];
        return handleR2WriteThrough(
          request,
          env,
          ctx,
          `pics/${pid}.png`,
          `https://static.arasaac.org/pictograms/${pid}/${pid}_500.png`,
          'image/png'
        );
      }

      // Phonics Fun 1 drawn illustrations & bespoke Montessori tray studio photos
      if (pathname.startsWith('/assets/phonics/')) {
        const fname = pathname.slice('/assets/phonics/'.length);
        if (!/^[a-z0-9_-]+\.webp$/i.test(fname)) {
          return new Response('Invalid image key', { status: 400 });
        }
        return handleR2WriteThrough(
          request,
          env,
          ctx,
          `phonics/${fname}`,
          `${PHONICS_ORIGIN_BASE}${fname}`,
          'image/webp'
        );
      }

      if (pathname.startsWith('/assets/trays/')) {
        const fname = pathname.slice('/assets/trays/'.length);
        if (!/^[a-z0-9_-]+\.webp$/i.test(fname)) {
          return new Response('Invalid tray image', { status: 400 });
        }
        return handleR2WriteThrough(
          request,
          env,
          ctx,
          `trays/${fname}`,
          `https://raw.githubusercontent.com/marcus0515/seedbox-studio/main/public/assets/trays/${fname}`,
          'image/webp'
        );
      }

      if (pathname.startsWith('/assets/teacher/')) {
        const fname = pathname.slice('/assets/teacher/'.length);
        if (!/^[a-z0-9_-]+\.webp$/i.test(fname)) {
          return new Response('Invalid teacher image', { status: 400 });
        }
        return handleR2WriteThrough(
          request,
          env,
          ctx,
          `teacher/${fname}`,
          `https://raw.githubusercontent.com/marcus0515/seedbox-studio/main/public/assets/teacher/${fname}`,
          'image/webp'
        );
      }

      // Health check
      if (pathname === '/api/health') {
        return json({ ok: true, app: 'seedbox-studio', ts: new Date().toISOString() });
      }

      // Hydrate all synced state for default child profile
      if (pathname === '/api/state' && request.method === 'GET') {
        const [memRes, stampsRes, teacherRes, customRes] = await Promise.all([
          env.DB.prepare(
            `SELECT item_key as itemKey, domain, label, meaning, box, seen_count as seenCount,
                    correct_count as correctCount, last_seen as lastSeen, next_due as nextDue
             FROM word_memory WHERE profile_id = 'default' ORDER BY last_seen DESC LIMIT 500`
          ).all(),
          env.DB.prepare(
            `SELECT id, stamp_date as stampDate, mode, deck_title as deckTitle,
                    stamp_icon as stampIcon, created_at as createdAt
             FROM daily_stamps WHERE profile_id = 'default' ORDER BY created_at DESC LIMIT 200`
          ).all(),
          env.DB.prepare(
            `SELECT id, title, deck_id as deckId, students_json as studentsJson,
                    created_at as createdAt, updated_at as updatedAt
             FROM teacher_sessions ORDER BY updated_at DESC LIMIT 30`
          ).all(),
          env.DB.prepare(
            `SELECT id, grade, subject, title, items_json as itemsJson, created_at as createdAt
             FROM custom_decks ORDER BY created_at DESC LIMIT 50`
          ).all(),
        ]);

        const teacherSessions = (teacherRes.results || []).map((r: Record<string, unknown>) => ({
          id: r.id,
          title: r.title,
          deckId: r.deckId,
          students: JSON.parse(String(r.studentsJson || '[]')),
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        }));

        const customDecks = (customRes.results || []).map((r: Record<string, unknown>) => ({
          id: r.id,
          grade: r.grade,
          subject: r.subject,
          title: r.title,
          items: JSON.parse(String(r.itemsJson || '[]')),
          createdAt: r.createdAt,
        }));

        return json({
          memory: memRes.results || [],
          stamps: stampsRes.results || [],
          teacherSessions,
          customDecks,
        });
      }

      // Save practice log + Leitner memory update
      if (pathname === '/api/progress' && request.method === 'POST') {
        const body = (await request.json()) as {
          log?: {
            id: string;
            mode: string;
            deckId: string;
            deckTitle: string;
            itemKey: string;
            itemLabel: string;
            correct: boolean;
            createdAt: string;
          };
          memory?: {
            itemKey: string;
            domain: string;
            label: string;
            meaning?: string;
            box: number;
            seenCount: number;
            correctCount: number;
            lastSeen: string;
            nextDue: string;
          };
        };

        const batch: D1PreparedStatement[] = [];
        if (body.log) {
          const l = body.log;
          batch.push(
            env.DB.prepare(
              `INSERT OR IGNORE INTO practice_logs
               (id, profile_id, mode, deck_id, deck_title, item_key, item_label, correct, created_at)
               VALUES (?, 'default', ?, ?, ?, ?, ?, ?, ?)`
            ).bind(
              l.id,
              l.mode,
              l.deckId,
              l.deckTitle,
              l.itemKey,
              l.itemLabel,
              l.correct ? 1 : 0,
              l.createdAt
            )
          );
        }
        if (body.memory) {
          const m = body.memory;
          batch.push(
            env.DB.prepare(
              `INSERT INTO word_memory
               (profile_id, item_key, domain, label, meaning, box, seen_count, correct_count, last_seen, next_due)
               VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(profile_id, item_key) DO UPDATE SET
                 box = excluded.box,
                 seen_count = excluded.seen_count,
                 correct_count = excluded.correct_count,
                 last_seen = excluded.last_seen,
                 next_due = excluded.next_due,
                 meaning = COALESCE(NULLIF(excluded.meaning, ''), word_memory.meaning)`
            ).bind(
              m.itemKey,
              m.domain,
              m.label,
              m.meaning || '',
              m.box,
              m.seenCount,
              m.correctCount,
              m.lastSeen,
              m.nextDue
            )
          );
        }
        if (batch.length > 0) await env.DB.batch(batch);
        return json({ ok: true });
      }

      // Save daily wooden stamp
      if (pathname === '/api/stamps' && request.method === 'POST') {
        const s = (await request.json()) as {
          id: string;
          stampDate: string;
          mode: string;
          deckTitle: string;
          stampIcon: string;
          createdAt: string;
        };
        await env.DB.prepare(
          `INSERT OR IGNORE INTO daily_stamps
           (id, profile_id, stamp_date, mode, deck_title, stamp_icon, created_at)
           VALUES (?, 'default', ?, ?, ?, ?, ?)`
        )
          .bind(s.id, s.stampDate, s.mode, s.deckTitle, s.stampIcon, s.createdAt)
          .run();
        return json({ ok: true });
      }

      // Save / update Teacher Session (no login wall!)
      if (pathname === '/api/teacher/sessions' && request.method === 'POST') {
        const ts = (await request.json()) as {
          id: string;
          title: string;
          deckId: string;
          students: unknown[];
          createdAt: string;
          updatedAt: string;
        };
        await env.DB.prepare(
          `INSERT INTO teacher_sessions (id, title, deck_id, students_json, scores_json, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, '{}', 'active', ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             students_json = excluded.students_json,
             updated_at = excluded.updated_at`
        )
          .bind(ts.id, ts.title, ts.deckId, JSON.stringify(ts.students || []), ts.createdAt, ts.updatedAt)
          .run();
        return json({ ok: true });
      }

      if (pathname.startsWith('/api/teacher/sessions/') && request.method === 'DELETE') {
        const id = decodeURIComponent(pathname.slice('/api/teacher/sessions/'.length));
        await env.DB.prepare(`DELETE FROM teacher_sessions WHERE id = ?`).bind(id).run();
        return json({ ok: true });
      }

      // Save custom deck
      if (pathname === '/api/custom-decks' && request.method === 'POST') {
        const d = (await request.json()) as {
          id: string;
          grade: string;
          subject: string;
          title: string;
          items: unknown[];
          createdAt: string;
        };
        await env.DB.prepare(
          `INSERT OR REPLACE INTO custom_decks (id, grade, subject, title, items_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
          .bind(d.id, d.grade, d.subject, d.title, JSON.stringify(d.items || []), d.createdAt)
          .run();
        return json({ ok: true });
      }

      // Gemini Live API status (never returns raw key)
      if (pathname === '/api/live/status' && request.method === 'GET') {
        const key = await getGeminiApiKey(env);
        const storedVoice = (await getStoredConfig(env, 'gemini_live_voice')) || 'Aoede';
        const voice = ALLOWED_VOICES.has(storedVoice) ? storedVoice : 'Aoede';
        return json({
          ok: true,
          configured: Boolean(key),
          model: LIVE_MODEL,
          voice,
        });
      }

      // Write-only Gemini API Key & voice preference setup (validated live against Gemini API)
      if (pathname === '/api/live/key' && request.method === 'POST') {
        const body = (await request.json()) as {
          apiKey?: string;
          voice?: string;
          clear?: boolean;
        };
        const now = new Date().toISOString();

        await env.DB.prepare(
          `CREATE TABLE IF NOT EXISTS server_config (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)`
        ).run();

        if (body.clear) {
          await env.DB.prepare(`DELETE FROM server_config WHERE key = 'gemini_api_key'`).run();
          return json({ ok: true, configured: Boolean(env.GEMINI_API_KEY) });
        }

        if (body.voice && ALLOWED_VOICES.has(body.voice)) {
          await env.DB.prepare(
            `INSERT INTO server_config (key, value, updated_at) VALUES ('gemini_live_voice', ?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
          )
            .bind(body.voice, now)
            .run();
        }

        if (typeof body.apiKey === 'string' && body.apiKey.trim()) {
          const candidate = body.apiKey.trim();
          if (candidate.length < 20 || candidate.length > 160) {
            return json({ ok: false, error: 'API Key 格式似乎唔正確，請檢查有冇多貼空格。' }, 400);
          }

          const checkResp = await fetch(`${GEMINI_API_BASE}/models?pageSize=1`, {
            headers: { 'x-goog-api-key': candidate },
          });
          if (!checkResp.ok) {
            let detail = '';
            try {
              const errJson = (await checkResp.json()) as { error?: { message?: string } };
              detail = errJson?.error?.message || '';
            } catch {}
            return json(
              {
                ok: false,
                error:
                  'Gemini API 驗證失敗，請確認呢條 Key 喺 Google AI Studio 係有效並且已啟用 Generative Language API。',
                detail,
              },
              400
            );
          }

          await env.DB.prepare(
            `INSERT INTO server_config (key, value, updated_at) VALUES ('gemini_api_key', ?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
          )
            .bind(candidate, now)
            .run();
        }

        const activeKey = await getGeminiApiKey(env);
        const activeVoice = (await getStoredConfig(env, 'gemini_live_voice')) || 'Aoede';
        return json({
          ok: true,
          configured: Boolean(activeKey),
          voice: ALLOWED_VOICES.has(activeVoice) ? activeVoice : 'Aoede',
        });
      }

      // Mint a Gemini Live Interactions session + short-lived ephemeral auth_token for WebRTC
      if (pathname === '/api/live/session' && request.method === 'POST') {
        const apiKey = await getGeminiApiKey(env);
        if (!apiKey) {
          return json(
            {
              ok: false,
              code: 'NO_API_KEY',
              error: '未設定 Gemini API Key，請先貼上 Google AI Studio API Key 測試並儲存。',
            },
            400
          );
        }

        const body = (await request.json()) as {
          deckTitle?: string;
          words?: LiveWordInput[];
          childName?: string;
          voice?: string;
        };
        const deckTitle = String(body.deckTitle || '中文認讀練習').slice(0, 80);
        const words = Array.isArray(body.words)
          ? body.words
              .filter((w) => w && typeof w.word === 'string' && w.word.trim())
              .slice(0, 30)
              .map((w) => ({
                word: w.word.trim(),
                explain: typeof w.explain === 'string' ? w.explain.trim().slice(0, 80) : undefined,
                hasPicture: Boolean(w.hasPicture),
              }))
          : [];

        if (words.length === 0) {
          return json({ ok: false, error: '詞表唔可以係空的' }, 400);
        }

        const storedVoice = (await getStoredConfig(env, 'gemini_live_voice')) || DEFAULT_VOICE;
        const requestedVoice = body.voice && ALLOWED_VOICES.has(body.voice) ? body.voice : storedVoice;
        const chosenVoice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : DEFAULT_VOICE;

        const systemInstruction = buildChineseTutorSystemInstruction(deckTitle, words, body.childName);

        const basePayload = {
          model: LIVE_MODEL,
          store: false,
          system_instruction: systemInstruction,
          tools: CHINESE_TUTOR_TOOLS,
          generation_config: {
            thinking_level: 'low',
            speech_config: [{ voice: chosenVoice, language: 'yue-HK' }],
            audio_config: {
              input_stream: 'audio/pcm;rate=16000',
              vad_mode: 'auto',
              start_of_speech_sensitivity: 'high',
              end_of_speech_sensitivity: 'high',
              silence_duration_ms: 650,
              prefix_padding_ms: 300,
            },
          },
        };

        let createResp = await fetch(`${GEMINI_API_BASE}/interactions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(basePayload),
        });

        // Graceful fallback if specific preset voice/language combo isn't accepted
        if (createResp.status === 400) {
          const fallbackPayload = {
            model: LIVE_MODEL,
            store: false,
            system_instruction: systemInstruction,
            tools: CHINESE_TUTOR_TOOLS,
            generation_config: {
              thinking_level: 'low',
              speech_config: [{ voice: DEFAULT_VOICE, language: 'yue-HK' }],
              audio_config: {
                input_stream: 'audio/pcm;rate=16000',
                vad_mode: 'auto',
                start_of_speech_sensitivity: 'high',
                end_of_speech_sensitivity: 'high',
                silence_duration_ms: 650,
                prefix_padding_ms: 300,
              },
            },
          };
          const retryResp = await fetch(`${GEMINI_API_BASE}/interactions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify(fallbackPayload),
          });
          if (retryResp.ok) {
            createResp = retryResp;
          }
        }

        if (!createResp.ok) {
          const errText = await createResp.text();
          let errMsg = `Gemini Live 建立課堂失敗（HTTP ${createResp.status}）`;
          try {
            const parsed = JSON.parse(errText) as { error?: { message?: string; status?: string } };
            const rawMsg = parsed?.error?.message || '';
            if (createResp.status === 403 || /billing|paid|tier|permission/i.test(rawMsg)) {
              errMsg = `Gemini Live 權限或收費層級不足：${rawMsg || '請喺 Google AI Studio 確認該 API Key 專案已啟用 Live API / Paid Tier。'}`;
            } else if (createResp.status === 429) {
              errMsg = '今日免費額度已用完或請求太頻密，請稍等片刻或在 Google AI Studio 開啟按量計費。';
            } else if (rawMsg) {
              errMsg = `Gemini Live 錯誤：${rawMsg}`;
            }
          } catch {}
          return json({ ok: false, error: errMsg, geminiStatus: createResp.status }, 502);
        }

        const created = (await createResp.json()) as { id?: string };
        if (!created.id) {
          return json({ ok: false, error: 'Gemini Live 未有回傳 interaction ID' }, 502);
        }

        const tokenResp = await fetch(`${GEMINI_API_BASE}/interactions/${encodeURIComponent(created.id)}/auth_tokens`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({}),
        });

        if (!tokenResp.ok) {
          const tErr = await tokenResp.text();
          return json(
            { ok: false, error: `無法產生課堂臨時連線憑證（HTTP ${tokenResp.status}）`, detail: tErr.slice(0, 300) },
            502
          );
        }

        const tokenData = (await tokenResp.json()) as { auth_token?: string; expires_at?: string };
        if (!tokenData.auth_token) {
          return json({ ok: false, error: '未收到臨時 auth_token' }, 502);
        }

        return json({
          ok: true,
          interactionId: created.id,
          authToken: tokenData.auth_token,
          expiresAt: tokenData.expires_at,
          model: LIVE_MODEL,
          voice: chosenVoice,
        });
      }

      // Same-origin WebRTC SDP proxy (runs in Tokyo placement — zero HK geo-block & zero CORS!)
      if (pathname === '/api/live/webrtc' && request.method === 'POST') {
        const apiKey = await getGeminiApiKey(env);
        if (!apiKey) {
          return json({ ok: false, error: '未設定 Gemini API Key' }, 400);
        }
        const body = (await request.json()) as { interactionId?: string; offerSdp?: string };
        const interactionId = String(body.interactionId || '').trim();
        const offerSdp = String(body.offerSdp || '');
        if (!interactionId || !offerSdp) {
          return json({ ok: false, error: '缺少 interactionId 或 offerSdp' }, 400);
        }

        const rtcResp = await fetch(
          `${GEMINI_API_BASE}/interactions/${encodeURIComponent(interactionId)}:webrtc`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify({ offer_sdp: offerSdp }),
          }
        );

        if (!rtcResp.ok) {
          const errText = await rtcResp.text();
          return json(
            {
              ok: false,
              error: `WebRTC SDP 交換失敗（HTTP ${rtcResp.status}）`,
              detail: errText.slice(0, 300),
            },
            502
          );
        }

        const rtcData = (await rtcResp.json()) as { answer_sdp?: string };
        if (!rtcData.answer_sdp) {
          return json({ ok: false, error: '伺服器未回傳 answer_sdp' }, 502);
        }
        return json({ ok: true, answerSdp: rtcData.answer_sdp });
      }

      // Same-origin WebSocket relay (runs in Tokyo placement — 100% immune to HK geo/UDP blocks!)
      if (pathname === '/api/live/ws' && request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
        const apiKey = await getGeminiApiKey(env);
        if (!apiKey) {
          return new Response('Missing Gemini API Key', { status: 400 });
        }

        const upstreamResp = await fetch(`${GEMINI_API_BASE}/interactions/live`, {
          headers: {
            Upgrade: 'websocket',
            'x-goog-api-key': apiKey,
          },
        });

        const upstreamWs = (upstreamResp as unknown as { webSocket?: WebSocket }).webSocket;
        if (!upstreamWs) {
          const txt = await upstreamResp.text().catch(() => '');
          return new Response(`Upstream WS failed (${upstreamResp.status}): ${txt.slice(0, 200)}`, {
            status: 502,
          });
        }

        const pair = new WebSocketPair();
        const clientWs = pair[0];
        const serverWs = pair[1];

        serverWs.accept();
        upstreamWs.accept();

        serverWs.addEventListener('message', (ev) => {
          try {
            upstreamWs.send(ev.data);
          } catch {}
        });
        upstreamWs.addEventListener('message', (ev) => {
          try {
            serverWs.send(ev.data);
          } catch {}
        });
        serverWs.addEventListener('close', (ev) => {
          try {
            upstreamWs.close(ev.code === 1005 ? 1000 : ev.code, ev.reason);
          } catch {}
        });
        upstreamWs.addEventListener('close', (ev) => {
          try {
            serverWs.close(ev.code === 1005 ? 1000 : ev.code, ev.reason);
          } catch {}
        });
        serverWs.addEventListener('error', () => {
          try {
            upstreamWs.close(1011, 'client_error');
          } catch {}
        });
        upstreamWs.addEventListener('error', () => {
          try {
            serverWs.close(1011, 'upstream_error');
          } catch {}
        });

        return new Response(null, { status: 101, webSocket: clientWs } as ResponseInit);
      }

      // Static SPA assets
      return env.ASSETS.fetch(request);
    } catch (err) {
      console.error(JSON.stringify({ event: 'worker_error', pathname, message: String(err) }));
      return json({ ok: false, error: 'Internal server error' }, 500);
    }
  },
};
