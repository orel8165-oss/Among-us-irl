// The meeting, on every screen: players, manager and TV.
import { testing } from './testing.js';
import { t } from './i18n.js';
import { crew, esc, icon, until } from './ui.js';

export const replayBtn = () => `<button class="btn go" data-act="replay">${icon('map')} ${t('replay')}</button>`;
const by = (v, id) => v.players.find((p) => p.id === id);
export function meetingHtml(v, sel) {
  const m = v.meeting, me = v.me, canVote = me && !me.dead && !me.left && m.stage === 'vote' && !me.vote, res = m.stage === 'result', names = (ids) => ids.map((id) => by(v, id)).filter(Boolean);
  const votes = (id) => { if (!res || !m.votes) return ''; if (v.settings.anonymous) return '<i class="ballot anon"></i>'.repeat(m.votes[id] ?? 0); return Object.entries(m.votes).filter(([, x]) => x === id).map(([who]) => by(v, who)).filter(Boolean).map((p) => `<span class="ballot" title="${esc(p.name)}">${crew(p.color, 24)}<small>${esc(p.name)}</small></span>`).join(''); };
  const head = { body: t('m_body'), button: t('m_button'), host: t('m_host') }[m.why], who = m.by && by(v, m.by);
  let top = `<h1>${head}</h1>${who ? `<p>${t(m.why === 'body' ? 'reported_by' : 'called_by')} <b>${esc(who.name)}</b></p>` : ''}${m.where ? `<p class="where">📍 ${t('found_at')} <b>${esc(m.where)}</b></p>` : ''}`;
  const places = me && m.why === 'body' && m.by === me.id ? (v.map.areas ?? []).map((a, i) => (a.name && !a.bad ? `<button class="chip ${m.where === a.name ? 'on' : ''}" data-act="where" data-id="${i}">${esc(a.name)}</button>` : '')).join('') : ''; if (places && !res) top += `<div class="wherepick"><small>${t('where_q')}</small><div class="chips">${places}</div></div>`; // whoever found the body can say where
  if (m.stage === 'gather') return `<section class="meet gather"><div class="alarm">${m.body ? crew(by(v, m.body)?.color, 120, 'dead') : crew(who?.color ?? 0, 120)}</div>${top}<div class="timer">${until(m.until)}</div><p class="big">${t('gather')}</p>${m.dead.length ? `<p>${t('died')}</p><div class="chips">${names(m.dead).map((p) => `<span class="chip">${crew(p.color, 26, 'dead')}${esc(p.name)}</span>`).join('')}</div>` : ''}</section>`;
  if (res) {
    const out = by(v, m.result.out); top = out ? `<h1>${esc(out.name)} ${t('ejected')}</h1>${m.result.role ? `<p class="big">${esc(out.name)} ${t(m.result.role === 'impostor' ? 'was_imp' : 'was_not')}</p><p>${t('left_imp')} <b>${m.result.left}</b></p>` : ''}` : `<h1>${t('noone')}</h1><p>${t(m.result.tie ? 'tie' : 'skipped')}</p>`;
  }
  const row = (p) => `<button class="seat ${p.dead || p.left ? 'dead' : ''} ${sel === p.id ? 'sel' : ''} ${res && m.result.out === p.id ? 'out' : ''}" data-act="pick" data-id="${p.id}" ${canVote && !p.dead && !p.left ? '' : 'disabled'}>${crew(p.color, 40, p.dead ? 'dead' : '')}<span class="nm">${esc(p.name)}${v.full && p.role ? `<small class="r-${p.role}">${t(`r_${p.role}`)}</small>` : ''}</span>${!res && m.voted.includes(p.id) ? `<span class="did">${t('vote')} ✓</span>` : ''}<span class="votes">${votes(p.id)}</span></button>`;
  const sorted = [...v.players].sort((a, b) => (a.dead || a.left ? 1 : 0) - (b.dead || b.left ? 1 : 0)), foot = me?.dead ? t('dead_novote') : me?.vote ? t('voted') : m.stage === 'vote' ? t('vote_p') : '';
  return `<section class="meet ${m.stage}"><header>${top}<div class="stagebar"><span>${res ? '' : t(m.stage)}</span>${res ? '' : until(m.until)}</div></header><div class="seats">${sorted.map(row).join('')}</div><footer>${res ? `<div class="skipped"><b>${t('skip')}</b><span class="votes">${votes('skip')}</span></div>` : canVote ? `<button class="btn go" data-act="vote" ${sel ? '' : 'disabled'}>${sel && sel !== 'skip' ? `${t('vote_for')} ${esc(by(v, sel)?.name)}` : sel ? t('skip') : t('vote_p')}</button><button class="btn ${sel === 'skip' ? 'on' : ''}" data-act="pick" data-id="skip">${t('skip')}</button>` : `<p>${foot}</p>`}</footer></section>`;
}
/** The end of the game. extra: buttons. */
export function overHtml(v, up, extra = '') {
  const o = v.over, me = o.me, w = o.winner, won = me?.won, team = w === 'jester' ? v.players.filter((p) => p.id === o.who) : v.players.filter((p) => (w === 'impostor') === (p.role === 'impostor') && p.role !== 'jester' && !p.left);
  return `<section class="over ${me && w ? (won ? 'win' : 'lose') : w === 'impostor' ? 'lose' : 'win'}"><h1>${me && w ? t(won ? 'win' : 'lose') : t('ended')}</h1><p class="big">${t(`w_${w ?? 'none'}`)}</p><p>${t(`y_${o.why}`)}</p>${w ? `<div class="team">${team.map((p) => `<span>${crew(p.color, 58)}<small>${esc(p.name)}</small></span>`).join('')}</div>` : ''}
  ${me && testing ? `<p class="testnote">${t('test_xp')}</p>` : me ? `<div class="xp"><b dir="ltr">+${me.sum} XP</b>${Object.entries(me.parts).filter(([, n]) => n).map(([k, n]) => `<span>${t(`xp_${k}`)} <b>${n}</b></span>`).join('')}${up ? `<em>${t('level')} ${up.n}!</em>` : ''}</div>` : ''}
  <details><summary>${t('players')}</summary><ul class="roles">${v.players.map((p) => `<li>${crew(p.color, 28, p.dead ? 'dead' : '')}<span>${esc(p.name)}</span><b class="r-${p.role}">${p.role ? t(`r_${p.role}`) : ''}</b></li>`).join('')}</ul></details><div class="acts">${extra}</div></section>`;
}
export const barHtml = (v) => (v.bar ? `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${v.bar.total}" aria-valuenow="${v.bar.done}" aria-label="${t('bar')}"><i style="width:${v.bar.total ? v.bar.done / v.bar.total * 100 : 0}%"></i><span>${t('bar')}</span></div>` : '');
export const sabHtml = (v) => (v.sab ? `<div class="sabbar" role="alert">${t(`sab_${v.sab.type}`)} ${v.sab.until ? until(v.sab.until) : ''}</div>` : '');
