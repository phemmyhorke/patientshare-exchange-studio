import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { RECORDS } from '../public/fixtures.js';
import { e, plural, fmtDate, timeLeft, tidy, newestFirst, groupByMonth, timeline, icon, iconNames } from '../public/ui.js';
const read=name=>readFile(new URL('../public/'+name,import.meta.url),'utf8');

test('counts, dates and time left read naturally',()=>{
 assert.equal(plural(1,'record'),'1 record');assert.equal(plural(2,'record'),'2 records');
 assert.equal(fmtDate('2026-12-12'),'Dec 12, 2026');
 assert.equal(timeLeft(900000,0),'15:00');assert.equal(timeLeft(9000,0),'0:09');assert.equal(timeLeft(0,5000),'0:00');
 assert.equal(tidy('124 / 78 mmHg'),'124/78 mmHg');assert.equal(tidy('6.2 %'),'6.2%');
 assert.equal(e('<b title="x">'),'&lt;b title=&quot;x&quot;&gt;');
});
test('records are listed newest first and none are lost in month groups',()=>{
 const dates=newestFirst(RECORDS).map(r=>r.date);assert.deepEqual(dates,[...dates].sort().reverse());
 const groups=groupByMonth(RECORDS);assert.equal(groups[0].month,'December 2026');
 assert.deepEqual(groups.flatMap(g=>g.records.map(r=>r.id)).sort(),RECORDS.map(r=>r.id).sort());
});
test('activity combines patient actions and link events without repeats or technical event names',()=>{
 const share={id:'abc',recipient:'Lakeside Specialist Clinic',exchangeId:'x1',events:[{kind:'created',at:'2026-01-01T00:00:01Z'},{kind:'ciphertext_retrieved',at:'2026-01-01T00:00:05Z'},{kind:'revoked',at:'2026-01-01T00:00:09Z'},{kind:'access_blocked',at:'2026-01-01T00:00:12Z'}]};
 const audit=[{kind:'Future link access stopped',at:Date.parse('2026-01-01T00:00:09Z'),shareId:'abc'},{kind:'Encrypted snapshot created',at:Date.parse('2026-01-01T00:00:01Z'),shareId:'abc'}];
 const items=timeline(audit,[share]);
 assert.deepEqual(items.map(i=>i.title),['Blocked: someone tried a link that had ended','You stopped a link','Your link was used to download the records','You created a secure link']);
 assert.ok(items.every(i=>i.exchangeId==='x1'));
});
test('every icon used by the interface exists',async()=>{
 const code=await read('studio.js')+await read('recipient.js');
 for(const [,name] of code.matchAll(/icon\('([a-z]+)'\)/g))assert.ok(iconNames.includes(name),name);
 assert.match(icon('lock'),/^<svg/);
});
test('the stylesheet uses design tokens instead of one-off sizes and colors',async()=>{
 const css=await read('studio.css'),root=css.slice(css.indexOf(':root{'),css.indexOf('}',css.indexOf(':root{'))+1),rest=css.replace(root,'').replace(/#0000|#000\b/g,'');
 assert.deepEqual(rest.match(/#[0-9a-f]{3,8}\b/gi)||[],[]);
 const sizes=[...rest.matchAll(/font-size:([^;}]+)/g)].map(m=>m[1]);assert.ok(sizes.every(v=>/^var\(--t-/.test(v)),sizes.filter(v=>!/^var\(--t-/.test(v)).join());
 assert.equal((root.match(/--t-/g)||[]).length,6);
 assert.ok(!css.includes('!important}')||css.split('!important').length===2);
});

test('IBM Plex faces map individually to their declared typographic weights',async()=>{
 const css=await read('studio.css');
 const faces=[...css.matchAll(/@font-face\{[^}]*IBMPlexSans-(Regular|Medium|SemiBold|Bold)\.woff2[^}]*font-weight:(\d+)/g)].map(m=>[m[1],Number(m[2])]);
 assert.deepEqual(faces,[['Regular',400],['Medium',500],['SemiBold',600],['Bold',700]]);
});
