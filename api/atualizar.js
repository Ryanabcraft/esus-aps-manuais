const REPO = 'Ryanabcraft/esus-aps-manuais';
const WORKFLOW = 'update.yml';

function headers(token) {
  const h = { 'Accept': 'application/vnd.github+json', 'User-Agent': 'esus-aps-manuais' };
  if (token) h.Authorization = 'Bearer ' + token;
  return h;
}

async function latestRun(token) {
  const res = await fetch('https://api.github.com/repos/' + REPO + '/actions/workflows/' + WORKFLOW + '/runs?per_page=1', { headers: headers(token) });
  if (!res.ok) throw new Error('GitHub respondeu ' + res.status);
  const data = await res.json();
  const run = (data.workflow_runs || [])[0];
  if (!run) return null;
  return {
    status: run.status,
    conclusion: run.conclusion,
    startedAt: run.run_attempt ? run.created_at : run.created_at,
    updatedAt: run.updated_at,
    url: run.html_url,
    number: run.run_number
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const token = process.env.GITHUB_TOKEN;

  try {
    if (req.method === 'GET') {
      const run = await latestRun(token);
      return res.status(200).json({ ok: true, run, canTrigger: Boolean(token) });
    }

    if (req.method === 'POST') {
      if (!token) return res.status(501).json({ ok: false, error: 'sem_token', message: 'Atualização automática não configurada.' });
      const run = await latestRun(token);
      if (run && (run.status === 'queued' || run.status === 'in_progress')) {
        return res.status(200).json({ ok: true, alreadyRunning: true, run });
      }
      const r = await fetch('https://api.github.com/repos/' + REPO + '/actions/workflows/' + WORKFLOW + '/dispatches', {
        method: 'POST',
        headers: Object.assign(headers(token), { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ ref: 'main' })
      });
      if (!r.ok) throw new Error('Falha ao disparar (HTTP ' + r.status + ')');
      return res.status(202).json({ ok: true, started: true });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  } catch (e) {
    return res.status(502).json({ ok: false, error: 'github', message: e.message });
  }
}
