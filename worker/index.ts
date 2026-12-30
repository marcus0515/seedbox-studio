interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  AUDIO_BUCKET: R2Bucket;
}

const AUDIO_ORIGIN_BASE =
  'https://raw.githubusercontent.com/marcus0515/seedbox-studio/main/audio-library/';
const PHONICS_ORIGIN_BASE =
  'https://raw.githubusercontent.com/marcus0515/seedbox-studio/main/public/assets/phonics/';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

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

      // Health check
      if (pathname === '/api/health') {
        return json({ ok: true, app: 'seedbox-studio', ts: new Date().toISOString() });
      }

      // Hydrate all synced state for default child profile
      if (pathname === '/api/state' && request.method === 'GET') {
        const [memRes, stampsRes, teacherRes, customRes, rpgRes] = await Promise.all([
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
          env.DB.prepare(
            `SELECT state_json as stateJson FROM rpg_profile WHERE profile_id = 'default' LIMIT 1`
          )
            .first()
            .catch(() => null),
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

        let rpgProfile: unknown = null;
        if (rpgRes && (rpgRes as Record<string, unknown>).stateJson) {
          try {
            rpgProfile = JSON.parse(String((rpgRes as Record<string, unknown>).stateJson));
          } catch {
            rpgProfile = null;
          }
        }

        return json({
          memory: memRes.results || [],
          stamps: stampsRes.results || [],
          teacherSessions,
          customDecks,
          rpgProfile,
        });
      }

      // Sync RPG adventure profile (level, coins, companions, tools, monster album, cleared decks)
      if (pathname === '/api/rpg' && request.method === 'POST') {
        const body = (await request.json()) as Record<string, unknown>;
        const now = String(body.updatedAt || new Date().toISOString());
        await env.DB.prepare(
          `INSERT INTO rpg_profile (profile_id, state_json, updated_at)
           VALUES ('default', ?, ?)
           ON CONFLICT(profile_id) DO UPDATE SET
             state_json = excluded.state_json,
             updated_at = excluded.updated_at`
        )
          .bind(JSON.stringify(body), now)
          .run();
        return json({ ok: true });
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

      // Static SPA assets
      return env.ASSETS.fetch(request);
    } catch (err) {
      console.error(JSON.stringify({ event: 'worker_error', pathname, message: String(err) }));
      return json({ ok: false, error: 'Internal server error' }, 500);
    }
  },
};
