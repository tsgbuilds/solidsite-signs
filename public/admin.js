const $ = id => document.getElementById(id);
let leads = [], statuses = [], selected = '', dirty = false;
const label = value => value.charAt(0).toUpperCase() + value.slice(1);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const date = value => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value));
const open = lead => !['completed', 'lost', 'spam', 'test'].includes(lead.status);
const due = lead => open(lead) && lead.follow_up && lead.follow_up <= today();
function el(tag, text, cls) { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (cls) node.className = cls; return node; }
function signIn() { $('login').hidden = false; $('dashboard').hidden = true; $('logout').hidden = true; $('loading').hidden = true; leads = []; selected = ''; dirty = false; $('lead-list').replaceChildren(); $('detail').replaceChildren(); $('metrics').replaceChildren(); }
async function api(path, method = 'GET', body) {
  const response = await fetch(path, { method, credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-Signs-Admin': '1' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const data = await response.json();
  if (!response.ok) { if (response.status === 401 && !path.endsWith('/login')) signIn(); throw new Error(data.error || 'Request failed. Please try again.'); }
  return data;
}
function mayDiscard() { return !dirty || window.confirm('Discard your unsaved changes?'); }
async function load() {
  $('refresh').disabled = true;
  try {
    const data = await api('/api/admin/leads'); leads = data.leads; statuses = data.statuses;
    const previous = $('filter').value;
    $('filter').replaceChildren(new Option('All statuses', ''), ...statuses.map(s => new Option(label(s), s))); $('filter').value = previous;
    $('login').hidden = true; $('dashboard').hidden = false; $('logout').hidden = false;
    $('message').textContent = '';
    if (selected) showDetail(selected); else if (visible().length) showDetail(visible()[0].reference);
    else { $('detail').replaceChildren(el('div', 'Select an inquiry to view its brief and manage follow-up.', 'detail-empty')); }
    render();
  } catch (error) { if (!$('login').hidden) $('login-message').textContent = ''; else $('message').textContent = error.message; }
  finally { $('loading').hidden = true; $('refresh').disabled = false; }
}
function visible() {
  const search = $('search').value.toLowerCase().trim();
  return leads.filter(l => ($('include-closed').checked || !['spam', 'test'].includes(l.status)) && (!$('filter').value || l.status === $('filter').value) && (!$('follow-filter').value || ($('follow-filter').value === 'due' ? due(l) : Boolean(l.follow_up))) && (!search || [l.reference, l.name, l.business, l.email, l.phone, l.location, l.service, l.details].join(' ').toLowerCase().includes(search)));
}
function render() {
  const real = leads.filter(l => !['spam', 'test'].includes(l.status));
  $('metrics').replaceChildren(...[['New inquiries', real.filter(l => l.status === 'new').length], ['Follow-ups due', real.filter(due).length], ['Quoted', real.filter(l => l.status === 'quoted').length], ['Open projects', real.filter(open).length]].map(([name, count]) => { const box = el('div', undefined, 'metric'); box.append(el('span', name), el('strong', count)); return box; }));
  const rows = visible(); $('count').textContent = `${rows.length} ${rows.length === 1 ? 'inquiry' : 'inquiries'} · newest first`;
  $('lead-list').replaceChildren();
  if (!rows.length) $('lead-list').append(el('p', leads.length ? 'No inquiries match these filters.' : 'No inquiries yet. Website requests will appear here.', 'empty-list'));
  rows.forEach(lead => {
    const row = el('button', undefined, 'lead-row'); row.type = 'button'; row.setAttribute('aria-pressed', String(selected === lead.reference));
    const top = el('div', undefined, 'row-top'); top.append(el('strong', lead.business || lead.name), el('span', label(lead.status), `badge badge-${lead.status}`));
    const bottom = el('div', undefined, 'row-bottom'); bottom.append(el('span', date(lead.created_at)), el('span', due(lead) ? 'Follow-up due' : lead.service, due(lead) ? 'due' : ''));
    row.append(top, el('p', `${lead.name} · ${lead.location}`), bottom);
    row.addEventListener('click', () => { if (!mayDiscard()) return; showDetail(lead.reference); render(); if (matchMedia('(max-width:600px)').matches) $('detail').scrollIntoView({ behavior: 'smooth' }); }); $('lead-list').append(row);
  });
}
function showDetail(reference) {
  const lead = leads.find(l => l.reference === reference); if (!lead) return;
  selected = reference; dirty = false;
  const detail = $('detail'); detail.replaceChildren();
  detail.append(el('p', `${lead.reference} · ${date(lead.created_at)}`, 'eyebrow'), el('h2', lead.business || lead.name), el('p', lead.business ? lead.name : lead.service, 'detail-subtitle'));
  const links = el('div', undefined, 'contact-links');
  const email = el('a', lead.email); email.href = `mailto:${encodeURIComponent(lead.email)}?subject=${encodeURIComponent(`Your sign project — ${lead.reference}`)}`; links.append(email);
  if (lead.phone) { const phone = el('a', lead.phone); phone.href = `tel:${lead.phone.replace(/[^+\d]/g, '')}`; links.append(phone); } detail.append(links);
  const facts = el('dl', undefined, 'brief-facts');
  [['Service', lead.service], ['Location', lead.location], ['Fulfillment', lead.fulfillment], ['Timing', lead.timing]].forEach(([name, value]) => { const cell = el('div'); cell.append(el('dt', name), el('dd', value || 'Not provided')); facts.append(cell); }); detail.append(facts, el('h3', 'Project brief'), el('p', lead.details, 'brief-text'));
  const form = el('form'); const fields = el('div', undefined, 'edit-fields');
  const statusLabel = el('label', 'Status'); const status = el('select'); status.name = 'status'; status.id = 'lead-status'; statusLabel.htmlFor = status.id; status.append(...statuses.map(s => new Option(label(s), s))); status.value = lead.status; statusLabel.append(status);
  const followLabel = el('label', 'Next follow-up'); const follow = el('input'); follow.type = 'date'; follow.name = 'follow_up'; follow.id = 'lead-follow-up'; followLabel.htmlFor = follow.id; follow.value = lead.follow_up; followLabel.append(follow); fields.append(statusLabel, followLabel);
  const notesLabel = el('label', 'Internal notes'); const notes = el('textarea'); notes.name = 'notes'; notes.id = 'lead-notes'; notesLabel.htmlFor = notes.id; notes.maxLength = 8000; notes.rows = 6; notes.value = lead.notes; notes.placeholder = 'Scope, quote details, conversations and the next step…'; notesLabel.append(notes);
  const actions = el('div', undefined, 'save-row'); const save = el('button', 'Save changes', 'button button-small'); save.type = 'submit'; const feedback = el('p'); feedback.setAttribute('role', 'status'); actions.append(save, feedback); form.append(fields, notesLabel, actions);
  form.addEventListener('input', () => { dirty = true; feedback.textContent = 'Unsaved changes'; });
  form.addEventListener('submit', async event => { event.preventDefault(); save.disabled = true; feedback.textContent = 'Saving…';
    try { const data = await api(`/api/admin/leads/${reference}`, 'PATCH', { status: status.value, follow_up: follow.value, notes: notes.value, revision: lead.revision }); Object.assign(lead, data.lead); dirty = false; feedback.className = ''; feedback.textContent = 'Saved'; render(); }
    catch (error) { feedback.textContent = error.message; feedback.className = 'error'; }
    finally { save.disabled = false; }
  }); detail.append(form);
  const source = el('details', undefined, 'source-details'); source.append(el('summary', 'Source & campaign details')); const sourceList = el('dl');
  Object.entries({ source: lead.source, ...(lead.campaign || {}) }).forEach(([key, value]) => { sourceList.append(el('dt', key.replaceAll('_', ' ')), el('dd', value)); }); source.append(sourceList); detail.append(source);
}
$('login-form').addEventListener('submit', async event => { event.preventDefault(); const button = event.target.querySelector('button'); button.disabled = true; $('login-message').textContent = 'Signing in…';
  try { await api('/api/admin/login', 'POST', { email: $('email').value, password: $('password').value }); $('password').value = ''; $('login-message').textContent = ''; await load(); }
  catch (error) { $('login-message').textContent = error.message; }
  finally { button.disabled = false; }
});
$('logout').addEventListener('click', async () => { if (!mayDiscard()) return; try { await api('/api/admin/logout', 'POST', {}); signIn(); } catch (error) { $('message').textContent = error.message; } });
$('refresh').addEventListener('click', () => { if (mayDiscard()) { dirty = false; load(); } });
for (const id of ['search', 'filter', 'follow-filter', 'include-closed']) $(id).addEventListener('input', render);
window.addEventListener('beforeunload', event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
load();
