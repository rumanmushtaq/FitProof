#!/usr/bin/env node
// Job hunt: collects remote developer jobs from public job boards (Himalayas, We Work Remotely, RemoteOK,
// Remotive, Jobicy, Arbeitnow, Working Nomads, Remote First Jobs, Jobspresso, NoDesk, Golang Projects,
// python.org, Landing.jobs, Hacker News "Who is hiring?"), company career pages and (optionally) your
// LinkedIn / Indeed / Glassdoor / Rozee job alert emails, and sends them all to Fitproof, which removes
// duplicates and scores each job against every profile. Runs on GitHub Actions (.github/workflows/job-hunt.yml).
//
// Never missing a job: every run sends each source's full current list (or, for alert emails, the last 7
// days), not just what is new since the last run. Fitproof keeps what it has already seen, so a run that
// GitHub starts late, or skips, loses nothing.
// Privacy: the repository is public, so this script prints only counts, never job or email text.
//
// Settings (environment):
//   HUNT_FITPROOF_URL     the site, e.g. https://fitproof.vercel.app
//   HELPER_SECRET         Fitproof's CLAUDE_HELPER_SECRET; or leave unset on GitHub Actions with
//                         `permissions: id-token: write` to sign in with GitHub's OIDC token
//   GMAIL_USER            optional: the Gmail address that receives your job alerts
//   GMAIL_APP_PASSWORD    optional: a Google app password for it (reads mail over IMAP, changes nothing)
//   HUNT_DRY_RUN=1        fetch and count only, send nothing

const SITE = (process.env.HUNT_FITPROOF_URL || '').replace(/\/$/, '');
const SECRET = process.env.HELPER_SECRET || '';
const OIDC_URL = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
const OIDC_REQUEST_TOKEN = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
const DRY = process.env.HUNT_DRY_RUN === '1';
const UA = 'Mozilla/5.0 (compatible; FitproofJobHunt/1.0; +https://github.com/rumanmushtaq/FitProof)';
const BATCH = 150;


const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

/* ---------------------------------------------------------------- helpers */

/** Developer roles: what the feed is for. Applied to boards that list every kind of job. */
const DEV_TITLE = /\b(engineer|developer|programmer|full[- ]?stack|fullstack|front[- ]?end|back[- ]?end|frontend|backend|software|web|node(\.?js)?|react|next\.?js|nest(js)?|typescript|javascript|devops|sre|mobile|mern|architect|tech lead)\b/i;
const NOT_DEV = /\b(sales|account executive|recruit|marketing|customer success|support specialist|designer|copywriter|accountant|legal|counsel|nurse|driver)\b/i;
const isDevRole = (title) => DEV_TITLE.test(title) && !NOT_DEV.test(title);
const REMOTE = /\b(remote|anywhere|worldwide|distributed|work from home|wfh)\b/i;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };
function decode(s) {
  return String(s ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z0-9#]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}
/** HTML (possibly escaped once more, as Greenhouse sends it) → plain text with line breaks and bullets. */
function htmlToText(html) {
  let s = String(html ?? '');
  if (/&lt;\/?[a-z]/i.test(s)) s = decode(s);
  return decode(
    s
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<li[^>]*>/gi, '\n• ')
      .replace(/<\/(p|div|li|h[1-6]|ul|ol|tr)>|<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t ]+/g, ' ')
    .replace(/\n\s*\n\s*/g, '\n\n')
    .trim()
    .slice(0, 20_000);
}
const iso = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const d = typeof v === 'number' ? new Date(v < 1e12 ? v * 1000 : v) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};
const money = (min, max, cur = '') => (min || max ? `${cur ? `${cur} ` : ''}${[min, max].filter(Boolean).map((n) => Number(n).toLocaleString('en-US')).join(' – ')}` : null);

async function getJson(url, init = {}) {
  const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...init.headers }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}`);
  return res.json();
}
async function getText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}`);
  return res.text();
}

/* ---------------------------------------------------------------- sources */
// Each returns listings in Fitproof's shape: { source, externalId, url, title, company, location, remote, salary, description, postedAt }.

async function remotive() {
  const d = await getJson('https://remotive.com/api/remote-jobs?category=software-dev');
  return d.jobs.map((j) => ({
    source: 'remotive', externalId: String(j.id), url: j.url, title: j.title, company: j.company_name,
    location: j.candidate_required_location || '', remote: true, salary: j.salary || null, description: htmlToText(j.description), postedAt: iso(j.publication_date),
  }));
}

async function remoteok() {
  const d = await getJson('https://remoteok.com/api');
  return d.filter((j) => j && j.id && j.position).map((j) => ({
    source: 'remoteok', externalId: String(j.id), url: j.url || `https://remoteok.com/remote-jobs/${j.id}`, title: decode(j.position), company: decode(j.company || ''),
    location: decode(j.location || ''), remote: true, salary: money(j.salary_min, j.salary_max, 'USD'), description: htmlToText(j.description), postedAt: iso(j.date),
  })).filter((l) => isDevRole(l.title));
}

const HIMALAYAS_QUERIES = ['full stack', 'fullstack', 'software engineer', 'web developer', 'backend', 'frontend', 'node', 'next.js', 'react', 'nestjs', 'typescript', 'javascript', 'mern'];
async function himalayas() {
  const byId = new Map();
  for (const q of HIMALAYAS_QUERIES) {
    for (let page = 1; page <= 25; page++) {
      const d = await getJson(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}&worldwide=true&page=${page}`);
      for (const j of d.jobs ?? []) {
        byId.set(j.guid, {
          source: 'himalayas', externalId: String(j.guid), url: j.applicationLink || j.guid, title: j.title, company: j.companyName || '',
          location: (j.locationRestrictions ?? []).length ? j.locationRestrictions.join(', ') : 'Worldwide', remote: true,
          salary: money(j.minSalary, j.maxSalary, j.currency), description: htmlToText(j.description || j.excerpt), postedAt: iso(j.pubDate),
        });
      }
      if (!d.jobs?.length || page * 20 >= (d.totalCount ?? 0)) break;
    }
  }
  return [...byId.values()].filter((l) => isDevRole(l.title));
}

const WWR_CATEGORIES = ['remote-full-stack-programming-jobs', 'remote-back-end-programming-jobs', 'remote-front-end-programming-jobs', 'remote-devops-sysadmin-jobs'];
async function weworkremotely() {
  const out = [];
  for (const c of WWR_CATEGORIES) {
    const xml = await getText(`https://weworkremotely.com/categories/${c}.rss`);
    for (const item of xml.split('<item>').slice(1)) {
      const tag = (n) => decode((item.match(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`)) ?? [])[1]?.replace(/^<!\[CDATA\[|\]\]>$/g, '') ?? '').trim();
      const full = tag('title');
      const [company, ...rest] = full.split(': ');
      const link = tag('link') || tag('guid');
      if (!link) continue;
      out.push({
        source: 'weworkremotely', externalId: link, url: link, title: rest.join(': ') || full, company: rest.length ? company : '',
        location: tag('region'), remote: true, salary: null, description: htmlToText(tag('description')), postedAt: iso(tag('pubDate')),
      });
    }
  }
  return out;
}

/** RSS <item>s with a getter for each tag (CDATA unwrapped, entities decoded). */
async function rssItems(url) {
  const xml = await getText(url);
  return xml.split(/<item[\s>]/).slice(1).map((item) => (n) => {
    const m = item.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`));
    return decode((m?.[1] ?? '').replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '')).trim();
  });
}

async function workingnomads() {
  const d = await getJson('https://www.workingnomads.com/api/exposed_jobs/');
  return d.filter((j) => j.category_name === 'Development' || isDevRole(j.title)).map((j) => ({
    source: 'workingnomads', externalId: j.url, url: j.url, title: decode(j.title), company: decode(j.company_name || ''),
    location: j.location || '', remote: true, salary: null, description: htmlToText(j.description), postedAt: iso(j.pub_date),
  }));
}

/** Titles look like "Senior DevOps Engineer | Hybrid, GDL at Tech Holding". */
export async function remotefirstjobs() {
  return (await rssItems('https://remotefirstjobs.com/rss/jobs.rss')).map((tag) => {
    const full = tag('title');
    const at = full.lastIndexOf(' at ');
    const [title, ...where] = (at > 0 ? full.slice(0, at) : full).split(' | ');
    const location = where.join(', ');
    return {
      source: 'remotefirstjobs', externalId: tag('guid') || tag('link'), url: tag('link'), title: title.trim(), company: at > 0 ? full.slice(at + 4).trim() : '',
      location, remote: !/\b(hybrid|on-?site|in office)\b/i.test(location), salary: null, description: htmlToText(tag('description')), postedAt: iso(tag('pubDate')),
    };
  });
}

/** Company and place are in <dc:creator>: "Armadin<br>⚲ United States". */
async function jobspresso() {
  return (await rssItems('https://jobspresso.co/feed/?post_type=job_listing')).map((tag) => {
    const [company, location = ''] = htmlToText(tag('dc:creator').replace(/<br\s*\/?>/gi, '\n')).split('\n').map((x) => x.replace(/^⚲\s*/, '').trim());
    return {
      source: 'jobspresso', externalId: tag('guid') || tag('link'), url: tag('link'), title: tag('title'), company: company ?? '',
      location, remote: true, salary: null, description: htmlToText(tag('content:encoded') || tag('description')), postedAt: iso(tag('pubDate')),
    };
  });
}

/** "Title at Company". */
async function nodesk() {
  return (await rssItems('https://nodesk.co/remote-jobs/index.xml')).map((tag) => {
    const full = tag('title');
    const at = full.lastIndexOf(' at ');
    return {
      source: 'nodesk', externalId: tag('guid') || tag('link'), url: tag('link'), title: at > 0 ? full.slice(0, at) : full, company: at > 0 ? full.slice(at + 4) : '',
      location: '', remote: true, salary: null, description: htmlToText(tag('description')), postedAt: iso(tag('pubDate')),
    };
  });
}

/** "Title @ Company"; remote jobs say Remote in the link. */
async function golangprojects() {
  return (await rssItems('https://www.golangprojects.com/rss.xml')).map((tag) => {
    const [title, company = ''] = tag('title').split(' @ ');
    const link = tag('link');
    return {
      source: 'golangprojects', externalId: tag('guid') || link, url: link, title, company,
      location: '', remote: /remote/i.test(link + tag('title')), salary: null, description: htmlToText(tag('description')), postedAt: null,
    };
  });
}

/** "Title, Company"; the description names the place, and remote jobs say so. */
async function pythonjobs() {
  return (await rssItems('https://www.python.org/jobs/feed/rss/')).map((tag) => {
    const full = tag('title');
    const comma = full.lastIndexOf(', ');
    const description = htmlToText(tag('description'));
    return {
      source: 'pythonjobs', externalId: tag('guid') || tag('link'), url: tag('link'), title: comma > 0 ? full.slice(0, comma) : full, company: comma > 0 ? full.slice(comma + 2) : '',
      location: '', remote: /\b(remote|telecommut|work from home|anywhere)\b/i.test(full + description), salary: null, description, postedAt: null,
    };
  });
}

/**
 * Hacker News "Who is hiring?" threads (this month and last): each top-level comment is one company's
 * post, starting "Company | Role | Location | REMOTE | ...". Only posts that say remote are kept.
 */
export async function hackernews() {
  const d = await getJson('https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=10');
  const threads = (d.hits ?? []).filter((h) => /who is hiring/i.test(h.title)).slice(0, 2);
  const out = [];
  for (const th of threads) {
    const tree = await getJson(`https://hn.algolia.com/api/v1/items/${th.objectID}`);
    for (const c of tree.children ?? []) {
      if (!c.text) continue;
      const text = htmlToText(c.text);
      // The header is the pipe-separated start; the last part often runs on into the post itself.
      const parts = text.split('\n')[0].split('|').map((x) => x.trim()).filter(Boolean);
      if (parts.length < 2) continue;
      const last = parts.length - 1;
      parts[last] = parts[last].split(/(?<=\))\s|\s(?=https?:\/\/)|\.\s|\s{2,}/)[0].slice(0, 80);
      const head = parts.join(' | ');
      if (!/\bremote\b/i.test(head) || /\b(no|not) remote\b/i.test(head)) continue;
      const role = parts.find((x, i) => i > 0 && isDevRole(x)) ?? parts[1];
      const location = parts.filter((x) => x !== role && x.length <= 80 && /remote|onsite|on-site|hybrid|europe|usa|\bus\b|\buk\b|worldwide|global|anywhere|timezone|\butc\b|\best\b|\bpst\b/i.test(x)).join(', ');
      out.push({
        source: 'hackernews', externalId: String(c.id), url: `https://news.ycombinator.com/item?id=${c.id}`, title: role.slice(0, 200), company: parts[0].slice(0, 120),
        location: location || 'Remote', remote: true, salary: parts.find((x) => /[$€£]\s?\d/.test(x)) ?? null, description: text, postedAt: iso(c.created_at),
      });
    }
  }
  return out;
}

async function landingjobs() {
  const out = [];
  for (let offset = 0; offset < 1000; offset += 50) {
    const d = await getJson(`https://landing.jobs/api/v1/jobs?limit=50&offset=${offset}`);
    if (!Array.isArray(d) || !d.length) break;
    for (const j of d) {
      if (!j.remote) continue;
      out.push({
        source: 'landingjobs', externalId: String(j.id), url: j.url, title: j.title, company: '',
        location: (j.locations ?? []).map((l) => [l.city, l.country_code].filter(Boolean).join(', ')).join('; ') || 'Remote',
        remote: true, salary: money(j.gross_salary_low, j.gross_salary_high, j.currency_code),
        description: [htmlToText(j.role_description), htmlToText(j.main_requirements), htmlToText(j.nice_to_have)].filter(Boolean).join('\n\n'), postedAt: iso(j.published_at),
      });
    }
  }
  return out;
}

async function jobicy() {
  const d = await getJson('https://jobicy.com/api/v2/remote-jobs?count=100&industry=dev');
  return (d.jobs ?? []).map((j) => ({
    source: 'jobicy', externalId: String(j.id), url: j.url, title: decode(j.jobTitle), company: decode(j.companyName || ''),
    location: j.jobGeo || '', remote: true, salary: money(j.annualSalaryMin, j.annualSalaryMax, j.salaryCurrency), description: htmlToText(j.jobDescription || j.jobExcerpt), postedAt: iso(j.pubDate),
  }));
}

async function arbeitnow() {
  const out = [];
  let url = 'https://www.arbeitnow.com/api/job-board-api';
  for (let page = 1; url && page <= 15; page++) {
    if (page > 1) await new Promise((r) => setTimeout(r, 1500)); // it answers 429 to fast paging
    let d;
    try {
      d = await getJson(url);
    } catch (e) {
      if (page > 1 && /429/.test(e.message)) break; // keep the pages already read; the next run reads again
      throw e;
    }
    for (const j of d.data ?? []) {
      if (!j.remote || !isDevRole(j.title)) continue;
      out.push({
        source: 'arbeitnow', externalId: j.slug, url: j.url, title: j.title, company: j.company_name || '',
        location: j.location || '', remote: true, salary: null, description: htmlToText(j.description), postedAt: iso(j.created_at),
      });
    }
    url = d.links?.next || null;
  }
  return out;
}

/* Company career pages (list comes from Fitproof, so users can add companies). */
async function greenhouse(c) {
  const d = await getJson(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(c.token)}/jobs?content=true`);
  return (d.jobs ?? []).map((j) => ({
    source: 'greenhouse', externalId: `${c.token}:${j.id}`, url: j.absolute_url, title: j.title, company: c.name,
    location: j.location?.name || '', remote: REMOTE.test(j.location?.name || ''), salary: null, description: htmlToText(j.content), postedAt: iso(j.first_published || j.updated_at),
  }));
}
async function ashby(c) {
  const d = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(c.token)}?includeCompensation=true`);
  return (d.jobs ?? []).filter((j) => j.isListed !== false).map((j) => ({
    source: 'ashby', externalId: `${c.token}:${j.id}`, url: j.jobUrl || j.applyUrl, title: j.title, company: c.name,
    location: [j.location, ...(j.secondaryLocations ?? []).map((s) => s.location)].filter(Boolean).join(', '),
    remote: !!j.isRemote || REMOTE.test(j.location || ''), salary: j.compensation?.compensationTierSummary || null,
    description: (j.descriptionPlain || htmlToText(j.descriptionHtml)).slice(0, 20_000), postedAt: iso(j.publishedAt),
  }));
}
async function lever(c) {
  const d = await getJson(`https://api.lever.co/v0/postings/${encodeURIComponent(c.token)}?mode=json`);
  return (Array.isArray(d) ? d : []).map((j) => ({
    source: 'lever', externalId: `${c.token}:${j.id}`, url: j.hostedUrl, title: j.text, company: c.name,
    location: j.categories?.allLocations?.join(', ') || j.categories?.location || '', remote: j.workplaceType === 'remote' || REMOTE.test(j.categories?.location || ''),
    salary: j.salaryRange ? money(j.salaryRange.min, j.salaryRange.max, j.salaryRange.currency) : null,
    description: [j.descriptionPlain, ...(j.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content)}`), j.additionalPlain].filter(Boolean).join('\n\n').slice(0, 20_000),
    postedAt: iso(j.createdAt),
  }));
}
const ATS = { greenhouse, ashby, lever };

/* Job alert emails (LinkedIn has no public jobs API; its alert emails are the allowed way in). */
const ALERT_SENDERS = [
  { source: 'linkedin', from: 'linkedin.com', id: /linkedin\.com\/(?:comm\/)?jobs\/view\/(\d+)/i, url: (id) => `https://www.linkedin.com/jobs/view/${id}/` },
  { source: 'indeed', from: 'indeed.com', id: /[?&](?:jk|vjk)=([0-9a-f]{16})/i, url: (id) => `https://www.indeed.com/viewjob?jk=${id}` },
  { source: 'glassdoor', from: 'glassdoor.com', id: /[?&]jobListingId=(\d+)/i, url: (id) => `https://www.glassdoor.com/job-listing/?jl=${id}` },
  { source: 'rozee', from: 'rozee.pk', id: /rozee\.pk\/[^"'\s>]*?-(\d{5,})(?:[/?"'#]|$)/i, url: null },
];
const NOT_A_TITLE = /^(view( job)?|apply( now)?|see (all|more)( jobs)?|easy apply|save|unsubscribe|manage alerts?|view all jobs|search|jobs? alert|\d+ (new )?jobs?)$/i;

/**
 * Jobs in one alert email: every link to a job, its link text as the title and the text right after it
 * ("Company · Location") as company and location. Several links to the same job are merged.
 */
export function jobsFromAlert(html, sender) {
  const jobs = new Map();
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const href = decode(m[1]);
    const idMatch = href.match(sender.id);
    if (!idMatch) continue;
    const id = idMatch[1];
    const text = htmlToText(m[2]).replace(/\s+/g, ' ').trim();
    const after = htmlToText(html.slice(re.lastIndex, re.lastIndex + 1500)).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const job = jobs.get(id) ?? { source: sender.source, externalId: id, url: sender.url ? sender.url(id) : href.split('?')[0], title: '', company: '', location: '', remote: true, salary: null, description: '', postedAt: null };
    if (!job.title && text && text.length > 2 && text.length < 200 && !NOT_A_TITLE.test(text)) {
      job.title = text;
      const meta = after.find((l) => l !== text && !NOT_A_TITLE.test(l) && l.length < 200) ?? '';
      const [company, ...loc] = meta.split(/\s+[·•|–-]\s+/);
      job.company = company ?? '';
      job.location = loc.join(', ');
      job.remote = REMOTE.test(meta) || !loc.length;
      job.description = [text, meta].filter(Boolean).join('\n');
    }
    jobs.set(id, job);
  }
  return [...jobs.values()].filter((j) => j.title);
}

async function alertEmails() {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) return null; // not set up: skipped, not an error
  const { ImapFlow } = await import('imapflow');
  const client = new ImapFlow({ host: 'imap.gmail.com', port: 993, secure: true, auth: { user, pass: pass.replace(/\s+/g, '') }, logger: false });
  await client.connect();
  const out = [];
  try {
    // "[Gmail]/All Mail" also has alerts that a filter archived. Read-only: nothing is marked read or moved.
    const box = (await client.list()).find((b) => b.specialUse === '\\All') ?? { path: 'INBOX' };
    const lock = await client.getMailboxLock(box.path, { readOnly: true });
    try {
      const since = new Date(Date.now() - 7 * 24 * 60 * 60_000);
      for (const sender of ALERT_SENDERS) {
        const uids = (await client.search({ since, from: sender.from }, { uid: true })) || [];
        for (const uid of uids.slice(-300)) {
          const msg = await client.fetchOne(String(uid), { source: true }, { uid: true });
          const raw = msg?.source?.toString('utf8') ?? '';
          const { simpleParser } = await import('mailparser');
          const mail = await simpleParser(raw);
          const html = mail.html || (mail.textAsHtml ?? '');
          for (const j of jobsFromAlert(html, sender)) out.push({ ...j, postedAt: iso(mail.date) });
        }
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }
  return out;
}

/* ------------------------------------------------------------------- send */

async function credential() {
  if (SECRET) return SECRET;
  const res = await fetch(`${OIDC_URL}&audience=fitproof-claude-helper`, { headers: { Authorization: `bearer ${OIDC_REQUEST_TOKEN}` } });
  if (!res.ok) throw new Error(`GitHub did not give an OIDC token (${res.status}). The workflow needs permissions: id-token: write.`);
  return (await res.json()).value;
}
async function site(pathname, init = {}) {
  const res = await fetch(`${SITE}${pathname}`, { ...init, headers: { Authorization: `Bearer ${await credential()}`, 'Content-Type': 'application/json', ...init.headers } });
  if (res.status === 401) throw new Error('Fitproof refused this run. On Fitproof set CLAUDE_HELPER_GITHUB_OWNER to the owner of this repository.');
  if (!res.ok) throw new Error(`Fitproof answered ${res.status} for ${pathname}`);
  return res.json();
}

async function main() {
  if (!DRY && (!SITE || (!SECRET && !OIDC_URL))) throw new Error('Set HUNT_FITPROOF_URL, and HELPER_SECRET or run on GitHub Actions with id-token: write.');
  const companies = DRY ? JSON.parse(process.env.HUNT_COMPANIES || '[]') : (await site('/api/job-hunt/companies')).companies;
  const tasks = [
    ['remotive', remotive], ['remoteok', remoteok], ['himalayas', himalayas], ['weworkremotely', weworkremotely], ['jobicy', jobicy], ['arbeitnow', arbeitnow],
    ['workingnomads', workingnomads], ['remotefirstjobs', remotefirstjobs], ['jobspresso', jobspresso], ['nodesk', nodesk], ['golangprojects', golangprojects],
    ['pythonjobs', pythonjobs], ['hackernews', hackernews], ['landingjobs', landingjobs],
    ...companies.filter((c) => ATS[c.ats]).map((c) => [`${c.ats}:${c.token}`, () => ATS[c.ats](c)]),
    ['alert-emails', alertEmails],
  ];
  const sources = {};
  const all = [];
  // A few at a time, so no site is hammered and one slow site does not hold up the rest.
  for (let i = 0; i < tasks.length; i += 6) {
    await Promise.all(tasks.slice(i, i + 6).map(async ([name, fn]) => {
      try {
        const found = await fn();
        if (found === null) { sources[name] = 'not set up'; return; }
        const kept = found.filter((l) => l.remote && l.title && l.url && isDevRole(l.title));
        sources[name] = kept.length;
        all.push(...kept);
      } catch (e) {
        sources[name] = `error: ${String(e.message || e).slice(0, 200)}`;
      }
    }));
  }
  for (const [name, v] of Object.entries(sources)) log(`${name}: ${typeof v === 'number' ? `${v} jobs` : v}`);
  // A board can list one job in several categories: send it once.
  const unique = [...new Map(all.map((l) => [`${l.source}\u0000${l.externalId}`, l])).values()];
  all.length = 0;
  all.push(...unique);
  if (DRY) return log(`Dry run: ${all.length} jobs, nothing sent.`);

  let added = 0;
  let seen = 0;
  for (let i = 0; i < all.length; i += BATCH) {
    const r = await site('/api/job-hunt/listings', { method: 'POST', body: JSON.stringify({ listings: all.slice(i, i + BATCH) }) });
    added += r.added;
    seen += r.seen;
  }
  await site('/api/job-hunt/runs', { method: 'POST', body: JSON.stringify({ sources, added, seen }) });
  log(`Sent ${all.length} jobs: ${added} new, ${seen} already known.`);
  // A red run on GitHub when a source failed, so it gets noticed.
  if (Object.values(sources).some((v) => typeof v === 'string' && v.startsWith('error'))) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    log(e.message || e);
    process.exit(1);
  });
}
