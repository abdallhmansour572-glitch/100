/* يُشغَّل كل 15 دقيقة من GitHub Actions: يقرأ بياناتك من Firestore ويرسل تذكيرات العادات والمهام */
import admin from 'firebase-admin';
const APP_ID = process.env.APP_ID || 'my-wallet-cloud';
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore(), msg = admin.messaging();
const base = db.doc(`artifacts/${APP_ID}/public/data`);

const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return t.toISOString().slice(0, 10); };
const localParts = tz => { const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()); const g = t => f.find(x => x.type === t).value; return { date: `${g('year')}-${g('month')}-${g('day')}`, h: +g('hour') % 24, mi: +g('minute') }; };
const dow = iso => new Date(iso + 'T00:00:00Z').getUTCDay();
const occursOn = (t, d) => t.rep === 'daily' ? d >= t.date : t.rep === 'weekly' ? d >= t.date && dow(d) === dow(t.date) : t.rep === 'monthly' ? d >= t.date && d.slice(8) === t.date.slice(8) : t.date === d;
const isRep = t => t.rep && t.rep !== 'none';
const minutes = hm => { const [h, m] = String(hm).split(':').map(Number); return h * 60 + (m || 0); };

const cols = (await base.listCollections()).filter(c => c.id.startsWith('push_'));
for (const col of cols) {
  const wid = col.id.slice(5), tokens = await col.get(); if (tokens.empty) continue;
  const sdoc = await base.collection(`settings_${wid}`).doc('main').get(); let D = {};
  try { D = JSON.parse((sdoc.data() || {}).v15Data || '{}'); } catch (e) { }
  const logRef = base.collection(`pushlog_${wid}`).doc('main'); const sent = ((await logRef.get()).data() || {}).keys || {}; const newKeys = {};
  const log = (D.habits && D.habits.log) || {}, items = ((D.habits && D.habits.items) || []).filter(i => i.type === 'check'), tasks = D.tasks || [], tdone = D.tdone || {};
  const logged = d => Object.values(log[d] || {}).some(v => v != null && v !== '');
  for (const tk of tokens.docs) {
    const { token, tz = 'Asia/Amman', hour = 21, types = {} } = tk.data(), on = k => types[k] !== false, L = localParts(tz), td = L.date, nowM = L.h * 60 + L.mi, out = [];
    /* عادات: عند ساعة التذكير إن لم تُسجَّل عادات اليوم، مع عدد الأيام الفائتة */
    if (on('hab') && items.length && L.h === hour && !logged(td)) {
      const first = Object.keys(log).filter(logged).sort()[0]; let miss = 0;
      for (let i = 1; i <= 30 && first; i++) { const x = addDays(td, -i); if (x < first) break; if (!logged(x)) miss++; }
      out.push({ key: `hab:${tk.id}:${td}`, title: 'لم تسجّل عاداتك اليوم', body: miss ? `وفاتك التسجيل في ${miss} ${miss > 10 ? 'يوماً' : 'أيام'} سابقة، افتح التقويم لتراها.` : 'سجّلها الآن قبل أن تنسى.', url: './#habits' });
    }
    /* مهام وفعاليات اليوم ذات وقت: من 15 دقيقة قبل الموعد وحتى 30 دقيقة بعده */
    for (const t of tasks) {
      if (!on('tk')) break;
      if (!t.time || !occursOn(t, td)) continue; const done = isRep(t) ? !!tdone[`${t.id}@${td}`] : !!t.done; if (done) continue;
      const diff = minutes(t.time) - nowM; if (diff > 15 || diff < -30) continue;
      out.push({ key: `tk:${tk.id}:${t.id}@${td}`, title: (t.kind === 'event' ? 'فعالية: ' : 'مهمة: ') + t.title, body: diff > 0 ? `بعد ${diff} دقيقة — ${t.time}` : `حان موعدها — ${t.time}`, url: './#tasks' });
    }
    /* ملخص المتأخر الساعة 9 صباحاً */
    if (on('tk') && L.h === 9) { const od = tasks.filter(t => !isRep(t) && t.kind !== 'event' && !t.done && t.date < td); if (od.length) out.push({ key: `od:${tk.id}:${td}`, title: `${od.length} مهام متأخرة`, body: od.slice(0, 3).map(t => t.title).join('، '), url: './#tasks' }); }
    /* ماء / خطوات / صيام */
    const ml = (D.waterMl || {})[td] || 0, G = D.waterGoalMl || 2000, fast = D.fast || {}, fastToday = (fast.log || []).filter(x => x.day === td).reduce((a, x) => a + (x.h || 0), 0);
    if (on('water')) { if (L.h === 12 && ml === 0) out.push({ key: `wat0:${tk.id}:${td}`, title: 'لم تسجّل الماء اليوم', body: `الهدف ${G} مل — سجّل أول كوب.`, url: './#diet' }); if (L.h === 17 && ml > 0 && ml < G * .5) out.push({ key: `wat1:${tk.id}:${td}`, title: `الماء ${ml} من ${G} مل`, body: 'أقل من نصف هدفك اليوم.', url: './#diet' }); }
    if (on('steps') && L.h === hour && !((D.steps || {})[td] > 0)) out.push({ key: `stp:${tk.id}:${td}`, title: 'لم تسجّل خطواتك اليوم', body: `الهدف ${D.stepGoal || 8000} خطوة.`, url: './#diet' });
    if (on('fast')) {
      if (fast.start) { const hrs = (Date.now() - fast.start) / 3600000; if (hrs >= (fast.goal || 16)) out.push({ key: `fdone:${tk.id}:${fast.start}`, title: 'اكتمل هدف الصيام', body: `${hrs.toFixed(1)} ساعة — أنهِ الصيام ليُسجَّل.`, url: './#diet' }); }
      else if (L.h === hour && fastToday === 0) out.push({ key: `fast:${tk.id}:${td}`, title: 'لم تسجّل ساعات صيامك اليوم', body: 'سجّلها إن كنت صمت.', url: './#diet' });
    }
    for (const n of out) {
      if (sent[n.key]) continue;
      try { await msg.send({ token, data: { title: n.title, body: n.body, url: n.url, tag: n.key }, webpush: { headers: { Urgency: 'high', TTL: '3600' } } }); newKeys[n.key] = Date.now(); }
      catch (e) { if (/registration-token-not-registered|invalid-argument/.test(e.code || e.message)) await tk.ref.delete(); else console.error(e.code || e.message); }
    }
  }
  const cut = Date.now() - 3 * 86400000, merged = { ...sent, ...newKeys }; Object.keys(merged).forEach(k => { if (merged[k] < cut) delete merged[k]; });
  await logRef.set({ keys: merged });
}
console.log('done');
