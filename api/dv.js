// 온라인 방 저장소(Neon). 방 코드를 아는 사람은 그 방을 읽고 쓸 수 있다(진행자 기기가 판정하는 구조).
const { neon } = require('@neondatabase/serverless');

const DOC = /^dv8\/[A-Z0-9]{4,6}(\/actions\/[a-z0-9]{1,30})?$/;
const COL = /^dv8\/[A-Z0-9]{4,6}\/actions$/;
let ready;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { path, col } = req.query;
  if (col ? !(req.method === 'GET' && COL.test(col)) : !DOC.test(path || '')) return res.status(400).json({ error: 'bad path' });
  try {
    const sql = neon(process.env.DATABASE_URL);
    ready = ready || sql`create table if not exists dv_docs (path text primary key, data jsonb not null, updated timestamptz not null default now())`;
    await ready;
    if (col) {
      const rows = await sql`select path, data from dv_docs where path like ${col + '/%'} order by (data->>'t')::bigint limit 100`;
      return res.json({ docs: rows.map(r => ({ id: r.path.slice(col.length + 1), data: r.data })) });
    }
    if (req.method === 'GET') {
      const rows = await sql`select data from dv_docs where path = ${path}`;
      return res.json({ data: rows.length ? rows[0].data : null });
    }
    if (req.method === 'DELETE') {
      await sql`delete from dv_docs where path = ${path}`;
      return res.json({});
    }
    if (req.method !== 'PUT') return res.status(405).end();
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) || JSON.stringify(body).length > 200000) return res.status(400).json({ error: 'bad body' });
    if (path.includes('/actions/') && !Number.isSafeInteger(body.t)) return res.status(400).json({ error: 'bad body' });
    await sql`insert into dv_docs (path, data) values (${path}, ${JSON.stringify(body)}::jsonb) on conflict (path) do update set data = excluded.data, updated = now()`;
    // 새 방이 저장될 때 가끔, 하루 넘게 쓰지 않은 방을 지운다
    if (Math.random() < 0.02) await sql`delete from dv_docs where updated < now() - interval '1 day'`;
    res.json({});
  } catch (e) {
    console.error(e);
    ready = null;
    res.status(500).json({ error: 'db' });
  }
};
