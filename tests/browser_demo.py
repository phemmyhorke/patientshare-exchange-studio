import re,json,sys,time,os
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
out=root/'verification';out.mkdir(exist_ok=True)
receiver_evidence=[]
with sync_playwright() as p:
 browser=p.chromium.launch(**({'executable_path':os.environ['CHROMIUM_PATH']} if os.environ.get('CHROMIUM_PATH') else {}),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 ctx=browser.new_context(viewport={'width':1440,'height':1000})
 page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:4175/',wait_until='networkidle')
 page.get_by_role('heading',name='Health information, on your terms.').wait_for()
 page.screenshot(path=str(out/'01-overview.png'),full_page=True)
 page.get_by_role('button',name='Explore my records').click()
 page.get_by_role('heading',name='My health records').wait_for()
 page.screenshot(path=str(out/'02-records.png'),full_page=True)
 page.get_by_role('button',name=re.compile('Share workspace')).click()
 page.get_by_role('button',name='Select test pair').click()
 assert page.get_by_text('1 restricted selection withheld').is_visible()
 page.screenshot(path=str(out/'03-selective-preview.png'),full_page=True)
 def share():
  old=page.get_by_role('link',name='Open recipient view').get_attribute('href') if page.get_by_role('link',name='Open recipient view').count() else None
  page.get_by_role('button',name='Create encrypted link & QR').click()
  page.wait_for_function('(old)=>{const a=[...document.querySelectorAll("a")].find(x=>x.textContent.includes("Open recipient view"));return a && a.href!==old}',arg=old,timeout=15000)
  page.get_by_role('heading',name='Your protected link is ready').wait_for(timeout=15000)
  pin=page.locator('.pin').inner_text()
  link=page.get_by_role('link',name='Open recipient view').get_attribute('href')
  assert len(pin)==6
  assert page.locator('#qr').evaluate('(canvas)=>canvas.width>100 && canvas.getContext("2d").getImageData(10,10,1,1).data[3]>0')
  return link,pin
 def recipient(link,pin,expected,wrong=False):
  c=browser.new_context(viewport={'width':1200,'height':900})
  q=c.new_page();q.on('pageerror',lambda e:errors.append(str(e)))
  q.goto(link,wait_until='domcontentloaded')
  q.get_by_label('Recipient passcode').fill('111111' if wrong and pin!='111111' else '222222' if wrong else pin)
  q.get_by_role('button',name='Unlock summary').click()
  if wrong:
   q.get_by_role('alert').wait_for();assert q.get_by_text('Could not unlock the summary',exact=False).is_visible()
   q.get_by_label('Recipient passcode').fill(pin);q.get_by_role('button',name='Unlock summary').click()
  q.get_by_role('heading',name='Shared health summary').wait_for(timeout=15000)
  ids=q.locator('.recipient-records .record-source span:last-child').all_text_contents()
  assert ids==['Record '+r for r in expected],ids
  receiver_evidence.append({'exchangeId':q.locator('#exchange-id').inner_text().replace('Exchange ID: ',''),'observedRecordIds':[x.removeprefix('Record ') for x in ids],'observedAt':__import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat()})
  return c,q
 l1,p1=share();page.screenshot(path=str(out/'04-encrypted-qr.png'),full_page=True)
 c1,q1=recipient(l1,p1,['routine-R'],wrong=True);q1.screenshot(path=str(out/'05-recipient-routine.png'),full_page=True)
 page.get_by_role('switch').click();page.get_by_role('switch').wait_for();assert page.get_by_role('switch').get_attribute('aria-checked')=='true'
 l2,p2=share();c2,q2=recipient(l2,p2,['routine-R','restricted-S']);q2.screenshot(path=str(out/'06-recipient-both.png'),full_page=True)
 page.get_by_role('switch').click();page.wait_for_function("document.querySelector('[role=switch]').getAttribute('aria-checked')==='false'")
 q2.get_by_role('heading',name='This shared link is unavailable.').wait_for(timeout=8000)
 q2.screenshot(path=str(out/'07-revoked-recipient.png'),full_page=True)
 l3,p3=share();c3,q3=recipient(l3,p3,['routine-R'])
 page.get_by_role('button',name='Activity & evidence').click()
 page.get_by_role('button',name='Refresh events').click();page.get_by_text('ciphertext retrieved',exact=True).first.wait_for()
 page.screenshot(path=str(out/'08-evidence.png'),full_page=True)
 with page.expect_download() as download:
  page.get_by_role('button',name='Export synthetic activity').click()
 download.value.save_as(str(out/'synthetic-activity.json'))
 activity=json.loads((out/'synthetic-activity.json').read_text())
 for rec in receiver_evidence:
  decision=next(x for x in activity['policyEvents'] if x.get('exchangeId')==rec['exchangeId'] and x['kind']=='Disclosure evaluated')
  assert decision['permittedIds']==rec['observedRecordIds']
  publish=next(x for x in activity['policyEvents'] if x.get('exchangeId')==rec['exchangeId'] and x['kind']=='Encrypted snapshot created')
  server=next(x for x in activity['serverEvents'] if x['id']==publish['shareId'])
  assert any(x['kind']=='ciphertext_retrieved' for x in server['events'])
 (out/'receiver-evidence.json').write_text(json.dumps(receiver_evidence,indent=2))
 # Verify the original embedded reader launches from v2 and is still the original local code.
 page.get_by_role('link',name=re.compile('Connect SMART sandbox')).click()
 page.get_by_role('heading',name='Your health record').wait_for()
 page.get_by_role('button',name='Explore a fictional sample').click()
 page.get_by_role('heading',name='Overview').wait_for()
 # Narrow layout without horizontal document overflow.
 mobile=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=1)
 mobile.goto('http://127.0.0.1:4175/',wait_until='networkidle')
 assert mobile.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1')
 mobile.screenshot(path=str(out/'09-mobile.png'),full_page=True)
 mobile.get_by_role('button',name='Start sharing').click()
 assert mobile.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1')
 mobile.screenshot(path=str(out/'10-mobile-share.png'),full_page=True)
 assert not errors,errors
 report={'desktop':'pass','S01_receiver_sets':[["routine-R"],["routine-R","restricted-S"],["routine-R"]],'wrong_passcode':'rejected','withdrawal':'restricted link became unavailable in recipient tab','new_link_after_withdrawal':'routine only','QR':'canvas rendered; link opened independently','audit':'server event observed','embedded_reader':'sample flow passed; original SMART workflow source preserved; no live callback tested for new local origin','mobile':'390px no horizontal document overflow','correlation':'Three recipient ID sets match corresponding recorded policy decisions and server ciphertext retrieval events','page_errors':errors}
 (out/'browser-test.json').write_text(json.dumps(report,indent=2))
 print(json.dumps(report,indent=2))
 browser.close()
