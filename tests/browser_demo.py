"""End-to-end check of the PatientShare interface against the local server.

Start the server first (node server.mjs), then run: python tests/browser_demo.py
Set CHROMIUM_PATH to use an installed Chrome or Chromium. Screenshots go to verification/v2.1/.
"""
import json,os,re
from pathlib import Path
from playwright.sync_api import sync_playwright
BASE=os.environ.get('PATIENTSHARE_URL','http://127.0.0.1:4175/')
out=Path(__file__).resolve().parent.parent/'verification'/'v2.1';out.mkdir(parents=True,exist_ok=True)
CONTRAST='''()=>{const lum=c=>{const f=c.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*f[0]+.7152*f[1]+.0722*f[2]};
const rgb=s=>(s.match(/[\\d.]+/g)||[]).map(Number);const bg=el=>{while(el){const c=rgb(getComputedStyle(el).backgroundColor);if(c.length===3||c[3]>0)return c;el=el.parentElement}return [255,255,255]};
const bad=[],scope=document.querySelector('dialog[open]')||document.body;scope.querySelectorAll('*').forEach(el=>{if(!el.checkVisibility()||el.closest('.sr-only,.skip,.toast,:disabled')||![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))return;
const s=getComputedStyle(el),a=lum(rgb(s.color)),b=lum(bg(el)),r=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);if(r<4.5||parseFloat(s.fontSize)<14)bad.push([el.textContent.trim().slice(0,40),r.toFixed(2),s.fontSize])});return bad}'''
with sync_playwright() as p:
 browser=p.chromium.launch(**({'executable_path':os.environ['CHROMIUM_PATH']} if os.environ.get('CHROMIUM_PATH') else {}),args=['--no-sandbox','--disable-dev-shm-usage'])
 errors=[];receiver=[];shown=0
 def watch(pg):pg.on('pageerror',lambda e:errors.append(str(e)));return pg
 def audit(pg,name,shot=True):
  global shown
  pg.wait_for_timeout(200);bad=pg.evaluate(CONTRAST);assert not bad,(name,bad)
  assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth'),name+' scrolls sideways';shown+=1
  if shot:pg.screenshot(path=str(out/(name+'.png')))
 ctx=browser.new_context(viewport={'width':1440,'height':900},permissions=['clipboard-read','clipboard-write']);page=watch(ctx.new_page())
 nav=lambda name:page.get_by_role('navigation').get_by_role('button',name=re.compile('^'+name)).click()
 title=lambda name,pg=None:(pg or page).get_by_role('heading',level=1,name=name,exact=True).wait_for(timeout=15000)
 page.goto(BASE);title('Your health information');assert not page.get_by_text('Alex Bennett',exact=True).count();assert page.get_by_role('link',name='Open SMART reader').get_attribute('href')=='https://phemmyhorke.github.io/patientshare-smart-on-fhir/';audit(page,'00-home');assert page.evaluate("()=>{const f=[...document.querySelectorAll('.entry-card')].map(x=>x.querySelector('.btn').getBoundingClientRect().y);return Math.abs(f[0]-f[1])<1}");page.get_by_role('button',name='Explore a fictional chart').click();title('Health information, on your terms.');assert page.get_by_role('heading',level=2,name='Alex Bennett',exact=True).is_visible();audit(page,'01-overview')
 # Records: search, keyboard selection, details, focus return.
 nav('Records');title('My records')
 page.get_by_label('Search records').type('a1c');assert page.locator('.pick').count()==2
 assert page.evaluate("document.activeElement.id")=='search'
 page.get_by_label('Search records').fill('zzz');page.get_by_role('button',name='Show all records').click();assert page.locator('.pick').count()==13
 page.locator('[data-pick=obs-bp]').focus();page.keyboard.press('Space');assert page.locator('[data-pick=obs-bp]').is_checked()
 assert page.evaluate("document.activeElement.dataset.pick")=='obs-bp'
 audit(page,'02-records')
 assert page.locator('.tab[data-view=share] .tab-long').evaluate('(el)=>el.getBoundingClientRect().height<=parseFloat(getComputedStyle(el).lineHeight)+1')
 page.locator('[data-k=detail-med-1]').click();page.get_by_role('dialog').wait_for();audit(page,'03-details',False)
 page.keyboard.press('Escape');assert page.evaluate("document.activeElement.dataset.k")=='detail-med-1'
 # Each screen has an address: Back works.
 page.get_by_role('button',name='Review',exact=True).click();title('Check before you share');page.go_back();title('My records')
 page.get_by_role('button',name='Clear',exact=True).click()
 nav('Share');title('Choose what to share');assert page.locator('[aria-current=step]').inner_text().endswith('Choose')
 page.get_by_role('button',name='Try an example').click();title('Check before you share')
 # The packet: what leaves, what stays.
 leaves=lambda:page.locator('.sheet-out li b').all_inner_texts();stays=lambda:page.locator('.sheet-stay li b').all_inner_texts()
 assert leaves()==['Care coordination note'] and stays()==['Confidential counseling note'];audit(page,'04-review')
 allow=page.get_by_role('switch',name='Allow the private note')
 def share():
  page.get_by_role('button',name='Create secure link').click();title('Your link is ready')
  assert page.evaluate('scrollY')==0 and page.evaluate("document.activeElement.tagName")=='H1'
  pin=re.sub(r'\D','',page.locator('.pin').inner_text());assert len(pin)==6
  link=page.get_by_role('link',name='See what they see').get_attribute('href')
  page.wait_for_function("()=>{const c=document.querySelector('#qr');return c.width>100&&c.getContext('2d').getImageData(10,10,1,1).data[3]>0}")
  return link,pin
 def recipient(link,pin,expected,wrong=False,shot=None):
  q=watch(browser.new_context(viewport={'width':1200,'height':900}).new_page());q.goto(link);title('Open shared health records',q)
  if wrong:
   audit(q,'06-passcode');q.get_by_label('Passcode').fill('111111' if pin!='111111' else '222222');q.get_by_role('button',name='Open records').click()
   q.get_by_role('alert').wait_for();assert q.evaluate("document.activeElement.id")=='passcode';audit(q,'06-wrong-passcode',False)
  q.get_by_label('Passcode').fill(pin);q.get_by_role('button',name='Open records').click();title('Shared health records',q)
  ids=[x.get_attribute('data-record-id') for x in q.locator('[data-record-id]').all()];assert ids==expected,ids
  receiver.append({'exchangeId':q.locator('#exchange-id').text_content(),'ids':ids})
  if shot:audit(q,shot)
  return q
 l1,p1=share();audit(page,'05-handover-private',False)
 page.get_by_role('button',name='Copy link').click();page.locator('.toast.show').wait_for();assert page.evaluate('navigator.clipboard.readText()')==l1
 page.get_by_role('button',name='Copy passcode').click();page.wait_for_function('p=>navigator.clipboard.readText().then(t=>t===p)',arg=p1)
 recipient(l1,p1,['routine-R'],wrong=True)
 nav('Share');title('Check before you share');allow.click();page.wait_for_function("()=>document.querySelector('[role=switch]').getAttribute('aria-checked')==='true'")
 assert sorted(leaves())==['Care coordination note','Confidential counseling note'] and stays()==[];audit(page,'04-review-allowed',False)
 page.get_by_label('Include my name and birth date').check()
 l2,p2=share();q2=recipient(l2,p2,['routine-R','restricted-S'],shot='07-clinic-view');assert q2.get_by_role('heading',name='Alex Bennett').is_visible()
 # Withdrawing permission stops the restricted link, even while the clinic has it open.
 nav('Share');title('Check before you share');page.get_by_text('also stops 1 active link that includes it').wait_for();allow.click()
 title('This link no longer works',q2);audit(q2,'08-ended-link')
 l3,p3=share();recipient(l3,p3,['routine-R'])
 nav('Links');title('Links');assert page.locator('.links:not(.ended) .linkrow').count()==2 and page.locator('.ended .linkrow').count()==1;audit(page,'09-links')
 page.get_by_role('button',name='Stop sharing').first.click();page.wait_for_function("()=>document.querySelectorAll('.ended .linkrow').length===2")
 # Activity in plain words; the exported evidence keeps the original event names.
 nav('Activity');title('Activity');page.get_by_role('button',name='Check for new activity').click();page.get_by_text('Your link was used to download the records').first.wait_for();audit(page,'10-activity')
 with page.expect_download() as d:page.get_by_role('button',name='Download log').click()
 log=json.loads(Path(d.value.path()).read_text())
 for rec in receiver:
  decision=next(x for x in log['policyEvents'] if x.get('exchangeId')==rec['exchangeId'] and x['kind']=='Disclosure evaluated');assert decision['permittedIds']==rec['ids']
  made=next(x for x in log['policyEvents'] if x.get('exchangeId')==rec['exchangeId'] and x['kind']=='Encrypted snapshot created')
  assert any(ev['kind']=='ciphertext_retrieved' for ev in next(x for x in log['serverEvents'] if x['id']==made['shareId'])['events'])
 # Changing the clinic withdraws the separate permission.
 nav('Share');title('Check before you share');allow.click();page.wait_for_function("()=>document.querySelector('[role=switch]').getAttribute('aria-checked')==='true'")
 page.get_by_label('Who is it for?').select_option('Cedar Family Health');page.wait_for_function("()=>document.querySelector('[role=switch]').getAttribute('aria-checked')==='false'");assert stays()==['Confidential counseling note']
 # A server failure explains itself, keeps the selection and allows another try.
 page.route('**/api/shares',lambda r:r.abort());page.get_by_role('button',name='Create secure link').click();page.get_by_role('alert').wait_for()
 assert 'did not answer' in page.get_by_role('alert').inner_text() and leaves()==['Care coordination note'];audit(page,'11-server-error',False);page.unroute('**/api/shares')
 # A link that reaches its time limit updates on its own. Same-browser mode, with a simulated clock.
 c=browser.new_context(viewport={'width':1440,'height':900});page=watch(c.new_page());page.clock.install();page.goto(BASE+'?demo=browser');title('Your health information');page.get_by_role('button',name='Explore a fictional chart').click();title('Health information, on your terms.');assert page.get_by_role('heading',level=2,name='Alex Bennett',exact=True).is_visible()
 nav('Share');page.get_by_role('button',name='Try an example').click();page.locator('.seg label').first.click();page.get_by_role('button',name='Create secure link').click();page.clock.run_for(1000);title('Your link is ready')
 page.clock.fast_forward(301000);title('This link has ended')
 # Phones, small phones and tablets.
 for width,height in ((390,844),(320,640),(820,1180)):
  c=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<760,has_touch=True);page=watch(c.new_page());page.goto(BASE);title('Your health information');assert not page.get_by_text('Alex Bennett',exact=True).count();audit(page,'11-phone-home',width==390);page.get_by_role('button',name='Explore a fictional chart').click();title('Health information, on your terms.');assert page.get_by_role('heading',level=2,name='Alex Bennett',exact=True).is_visible();keep=width==390
  audit(page,'12-phone-overview',keep);nav('Records');title('My records');page.locator('[data-pick=obs-bp]').check();page.locator('[data-pick=restricted-S]').check()
  if width<760:assert page.locator('.pick').first.bounding_box()['y']<height,'first record is on the first screen'
  audit(page,'13-phone-records',keep);page.get_by_role('button',name='Review',exact=True).click();title('Check before you share');audit(page,'14-phone-review',keep)
  assert page.locator('.sheet').bounding_box()['y']<height
  # The sharing settings precede the create action in reading and scroll order.
  if width<760:
   settings=page.locator('.settings').bounding_box();action=page.get_by_role('button',name='Create secure link').bounding_box()
   assert action['y']>=settings['y']+settings['height'], 'Create link must follow sharing settings'
   assert page.locator('.act').evaluate("(el)=>getComputedStyle(el).position")=='static'

  share();audit(page,'15-phone-handover',False)
  for name in ('Links','Activity'):nav(name);title(name);audit(page,'phone-'+name,False)
  small=page.evaluate("[...document.querySelectorAll('button')].filter(b=>b.checkVisibility()).map(b=>[b.textContent,b.getBoundingClientRect().height]).filter(x=>x[1]<44)");assert not small,small
 # Fresh sessions, even with a direct workspace hash, do not display patient information.
 fresh=watch(browser.new_page(viewport={'width':1440,'height':900}));fresh.goto(BASE+'#overview');title('Your health information',fresh);assert not fresh.get_by_text('Alex Bennett',exact=True).count();fresh.close()
 # The preserved original reader still opens.
 page.goto(BASE+'records/');page.get_by_role('heading',name='Your health record').wait_for()
 assert not errors,errors
 print(json.dumps({'recipient_sets':[r['ids'] for r in receiver],'screens_checked':shown,'page_errors':errors,'result':'pass'}))
 browser.close()
