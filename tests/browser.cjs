'use strict';
// Optional browser verification: use an existing Playwright installation.
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),{spawn}=require('child_process');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]||path.join(require('os').tmpdir(),'campus-food-link-results'));
const results=[],errors=[];
const check=(id,expected,actual)=>{assert.deepEqual(actual,expected,id);results.push({id,expected,actual,status:'Pass'});};
const opts=process.env.CFL_CHROMIUM?{executablePath:process.env.CFL_CHROMIUM}:{};
let browser,server;
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 server=spawn(process.execPath,['tools/serve.js','app','8800'],{cwd:root,stdio:['ignore','pipe','pipe']});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.once('exit',c=>reject(Error('Server exited '+c)));server.stdout.on('data',d=>{if(String(d).includes('serving'))resolve();});setTimeout(()=>reject(Error('Server readiness timeout')),10000).unref();});
 browser=await chromium.launch({headless:true,...opts});
 const context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 const db=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('campusFoodLinkDB')));
 const login=async(user,password)=>{await page.locator('#username').fill(user);await page.locator('#password').fill(password);await page.locator('#login-form button').click();};
 const logout=()=>page.locator('[data-screen]:not([hidden]) [data-action="logout"]').click();
 const shot=async(name)=>{if(process.env.CFL_CAPTURE_SCREENSHOTS==='1')await page.locator('[data-screen]:not([hidden])').screenshot({path:path.join(out,name+'.png')});};
 await page.goto('http://127.0.0.1:8800/');
 check('startup/seed', [3,1,0,50],await db().then(d=>[d.accounts.length,d.vendors.length,d.orders.length,d.accounts[0].balance]));
 await shot('01-login');
 await login('maria.chen@campus.edu','wrong');
 check('TC-012-S1/1-invalid-login','Use one of the simulated accounts shown below.',await page.locator('#login-message').innerText());
 await login('maria.chen@campus.edu','student');await shot('02-student-menu');
 check('TC-012-S1/2-student-role',0,await page.locator('#begin-preparing:visible').count());
 await page.locator('[data-screen="menu"] [data-go="review"]').click();
 check('validation/empty-cart',true,await page.locator('#submit-order').isDisabled());
 await page.locator('[data-screen="review"] .nav-button[data-go="menu"]').click();
 await page.locator('[data-add-item="1"]').click({clickCount:2});await page.locator('[data-add-item="2"]').click();
 await page.locator('[data-screen="menu"] [data-go="review"]').click();
 check('ordering/reference-total','$12.25',await page.locator('#review-total').innerText());await shot('04-order-review');
 await page.locator('#submit-order').click();
 check('ordering/deduction',[1,37.75,1,1],await db().then(d=>[d.orders.length,d.accounts[0].balance,d.transactionLog.length,d.orderStatusHistory.length]));
 await shot('05-order-status');
 await page.reload();await login('tony.russo@campus.edu','vendor');
 check('persistence/reload','Order Placed',await page.locator('#vendor-status').innerText());
 check('TC-012-S1/2-vendor-role',0,await page.locator('#submit-order:visible').count());
 check('TC-012-S1/3-placed-controls',[true,true],await Promise.all(['#begin-preparing','#reject-order'].map(s=>page.locator(s).isEnabled())));await shot('06-vendor-orders');
 await page.locator('#begin-preparing').focus();await page.keyboard.press('Enter');
 check('TC-012-S1/4-preparing-controls',['Preparing',true,true,true],await Promise.all([page.locator('#vendor-status').innerText(),page.locator('#begin-preparing').isDisabled(),page.locator('#reject-order').isDisabled(),page.locator('#mark-ready').isEnabled()]));
 check('TC-012-S1/4-no-reversal',false,await page.evaluate(()=>rejectOrder(campusFoodLinkDB,1,2)));
 check('focus/after-preparing','mark-ready',await page.evaluate(()=>document.activeElement.id));
 await page.keyboard.press('Enter');
 check('TC-012-S1/5-ready',['Ready for Pickup',true,true],await Promise.all([page.locator('#vendor-status').innerText(),page.locator('#mark-ready').isDisabled(),page.locator('#mark-completed').isEnabled()]));
 await page.keyboard.press('Enter');
 check('TC-012-S1/6-completed',['Completed',true,true,true,true],await Promise.all([page.locator('#vendor-status').innerText(),...['#begin-preparing','#reject-order','#mark-ready','#mark-completed'].map(s=>page.locator(s).isDisabled())]));
 check('focus/terminal','vendor-title',await page.evaluate(()=>document.activeElement.id));
 check('TC-012-S1/6-terminal-immutable',true,await page.evaluate(()=>{const n=campusFoodLinkDB.orderStatusHistory.length;return STATUS_LIST.every(s=>!advanceOrderStatus(campusFoodLinkDB,1,s,2))&&n===campusFoodLinkDB.orderStatusHistory.length;}));
 check('TC-012-S1/7-vendor-cannot-order','Only Student accounts may place orders.',await page.evaluate(()=>validateStudentOrder(campusFoodLinkDB,2,1,[{menu_item_id:1,quantity:1}]).reason));
 check('TC-012-S1/8-no-repeat',true,await page.evaluate(()=>{const n=campusFoodLinkDB.orderStatusHistory.length;return !beginPreparingOrder(campusFoodLinkDB,1,2)&&n===campusFoodLinkDB.orderStatusHistory.length;}));
 await logout();await login('maria.chen@campus.edu','student');
 await page.locator('[data-add-item="3"]').click();await page.locator('[data-screen="menu"] [data-go="review"]').click();await page.locator('#submit-order').click();await logout();await login('tony.russo@campus.edu','vendor');await page.locator('#reject-order').click();
 check('refund/exactly-once',[37.75,1,false],await page.evaluate(()=>[campusFoodLinkDB.accounts[0].balance,campusFoodLinkDB.transactionLog.filter(t=>t.transaction_type==='Order Refund').length,rejectOrder(campusFoodLinkDB,2,2)]));
 await logout();await login('admin@campus.edu','admin');await page.locator('#show-report').click();
 await page.locator('#demo-open').click();check('demo/confirmation-required',true,await page.locator('#demo-load').isDisabled());await page.locator('#demo-cancel').focus();await page.keyboard.press('Enter');check('focus/demo-cancel','demo-open',await page.evaluate(()=>document.activeElement.id));check('demo/cancel-preserves-data',2,(await db()).orders.length);
 await page.locator('#demo-open').click();await page.locator('#demo-confirm').check();await page.locator('#demo-load').focus();await page.keyboard.press('Enter');check('focus/demo-replace','report-type',await page.evaluate(()=>document.activeElement.id));
 check('demo/fixture',[4,10,29],await db().then(d=>[d.vendors.length,d.accounts.length,d.orders.length]));
 for(const type of ['vendor-volume','peak-demand','system-usage']){await page.locator('#report-type').selectOption(type);await page.locator('#show-report').click();check('reports/'+type,true,(await page.locator('#report-output').innerText()).length>100);}
 // Check actual rendered totals and the filtered row against the independent fixture.
 await page.locator('#report-type').selectOption('vendor-volume');await page.locator('#show-report').click();
 check('reports/rendered-total',['All shown vendors','29','2','2','2','20','3','$179.50','49','$6.90','yes'],await page.locator('#report-output tbody tr').last().locator('td').allTextContents());
 await page.locator('#report-from').fill('2026-10-20');await page.locator('#report-to').fill('2026-10-21');await page.locator('#report-vendor').selectOption('2');await page.locator('#show-report').click();
 const expectedCase=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/expected_values.json'))).cases.find(c=>c.criteria.from==='2026-10-20'&&c.criteria.to==='2026-10-21'&&c.criteria.vendor===2);
 if(!expectedCase)throw Error('Independent filtered fixture missing');
 const row=expectedCase.volume[0],money=c=>'$'+(c/100).toFixed(2);
 check('reports/rendered-filtered-row',[row.vendor,String(row.placed),...['Order Placed','Preparing','Ready for Pickup','Completed','Rejected'].map(s=>String(row.byStatus[s])),money(row.net),String(row.items),money(row.avg),'yes'],await page.locator('#report-output tbody tr').first().locator('td').allTextContents());
 check('reports/rendered-filter-context',true,await page.locator('#report-output .report-context').evaluate(e=>e.textContent.includes('Campus Grill')&&e.textContent.includes('2026-10-20')&&e.textContent.includes('2026-10-21')&&e.textContent.includes('Orders included: 6')));
 await page.locator('#report-to').fill('');await page.locator('#report-vendor').selectOption('');
 await page.locator('#report-from').fill('2026-02-30');await page.locator('#show-report').click();check('reports/date-validation',true,(await page.locator('#report-message').innerText()).includes('valid date'));
 await page.locator('#report-from').fill('');await page.locator('#report-type').selectOption('vendor-volume');await page.locator('#show-report').click();await shot('07-admin-report');
 await logout();await login('maria.chen@campus.edu','student');await page.locator('[data-screen="menu"] [data-go="vendors"]').click();await shot('03-vendor-selection');
 await page.locator('[data-select-vendor="2"]').click();check('validation/unavailable-item',true,await page.getByRole('button',{name:'Unavailable',exact:true}).isDisabled());
 await page.locator('[data-add-item]:enabled').first().click();await page.locator('[data-screen="menu"] [data-go="vendors"]').click();await page.locator('[data-select-vendor="3"]').click();check('validation/single-vendor',true,(await page.locator('#vendor-select-message').innerText()).includes('Submit or clear'));
 await page.locator('[data-screen="vendors"] [data-go="review"]').click();await page.locator('#clear-cart').focus();await page.keyboard.press('Enter');check('focus/clear-order','review-title',await page.evaluate(()=>document.activeElement.id));check('clear-order/submit-disabled',true,await page.locator('#submit-order').isDisabled());await page.locator('[data-screen="review"] .nav-button[data-go="menu"]').click();
 await page.evaluate(()=>{campusFoodLinkDB.accounts[0].balance=0;});await page.locator('[data-add-item]:enabled').first().click();await page.locator('[data-screen="menu"] [data-go="review"]').click();await page.locator('#submit-order').click();check('validation/insufficient-balance','Order total exceeds available balance.',await page.locator('#review-message').innerText());
 await logout();await login('admin@campus.edu','admin');await page.locator('#show-report').click();
 for(const width of [375,768,1280]){await page.setViewportSize({width,height:900});check('responsive/admin/'+width,true,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await page.locator('#demo-open').click();await page.locator('#demo-confirm').check();await page.locator('#demo-load').click();await logout();await login('maria.chen@campus.edu','student');
 for(const width of [375,768,1280]){await page.setViewportSize({width,height:900});check('responsive/student/'+width,true,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await page.setViewportSize({width:375,height:900});await shot('08-mobile-menu');
 await page.locator('[data-add-item="3"]').click();await page.locator('[data-screen="menu"] [data-go="review"]').click();await page.locator('#submit-order').click();check('responsive/mobile-ordering',30,(await db()).orders.length);await page.locator('[data-screen="status"] [data-go="menu"]').click();
 const nav=page.locator('[data-screen="menu"] .nav-button.active');await nav.hover();await nav.focus();
 check('contrast/active-hover',['rgb(255, 255, 255)','rgb(16, 60, 93)'],await nav.evaluate(e=>[getComputedStyle(e).color,getComputedStyle(e).backgroundColor]));
 await page.keyboard.press('Tab');check('keyboard/visible-focus',true,await page.evaluate(()=>document.activeElement.matches(':focus-visible')&&getComputedStyle(document.activeElement).outlineStyle!=='none'));
 check('accessibility/visible-h1',1,await page.locator('h1:visible').count());
 check('runtime/no-normal-page-errors',[],errors);
 // Observe accepted prototype limitations in disposable contexts; these are observations, not passes.
 const edge=[];
 for (const payload of ['{broken', '{}']) {
  const corrupt=await browser.newContext();await corrupt.addInitScript(value=>localStorage.setItem('campusFoodLinkDB',value),payload);
  const cp=await corrupt.newPage(),ce=[];cp.on('pageerror',e=>ce.push(e.message));await cp.goto('http://127.0.0.1:8800/');
  check('storage/corrupt-blocked/'+payload,true,await cp.locator('#storage-error').isVisible());
  check('storage/corrupt-preserved/'+payload,payload,await cp.evaluate(()=>localStorage.getItem('campusFoodLinkDB')));
  check('storage/no-native-login/'+payload,[0,false,0],[await cp.locator('#login-form:visible').count(),cp.url().includes('password='),ce.length]);await corrupt.close();
 }
 const fail=await browser.newContext();await fail.addInitScript(()=>{Storage.prototype.setItem=function(){throw new DOMException('Blocked','QuotaExceededError');};});const fp=await fail.newPage();await fp.goto('http://127.0.0.1:8800/');check('storage/unavailable-blocked',true,await fp.locator('#storage-error').isVisible());await fail.close();
 const writes=await browser.newContext();const wp=await writes.newPage();await wp.goto('http://127.0.0.1:8800/');
 await wp.locator('#username').fill('maria.chen@campus.edu');await wp.locator('#password').fill('student');await wp.locator('#login-form button').click();
 const saved=await wp.evaluate(()=>localStorage.getItem('campusFoodLinkDB'));await wp.evaluate(()=>{Storage.prototype.setItem=function(){throw new DOMException('Full','QuotaExceededError');};});
 await wp.locator('[data-add-item="1"]').click();await wp.locator('[data-screen="menu"] [data-go="review"]').click();await wp.locator('#submit-order').click();
 check('storage/write-failure-blocked',true,await wp.locator('#storage-error').isVisible());check('storage/write-failure-preserves-saved-bytes',saved,await wp.evaluate(()=>localStorage.getItem('campusFoodLinkDB')));await writes.close();
 const stale=await context.newPage();await stale.goto('http://127.0.0.1:8800/');const before=(await db()).orders.length;await page.evaluate(()=>createOrder(campusFoodLinkDB,1,1,[{menu_item_id:3,quantity:1}]));await stale.evaluate(()=>createOrder(campusFoodLinkDB,1,1,[{menu_item_id:1,quantity:1}]));edge.push({id:'storage/stale-tab',expectedWithoutConcurrency:'Two independent writes would add two orders',observed:{before,after:(await db()).orders.length,lostWrite:(await db()).orders.length===before+1},status:'Known limitation'});await stale.close();
 fs.writeFileSync(path.join(out,'browser-results.json'),JSON.stringify({executedAt:new Date().toISOString(),node:process.version,exitCode:0,command:'node tests/browser.cjs [private-output-directory]',uniqueAssertions:results.length,browser:browser.version(),executedBy: process.env.CFL_TEST_EXECUTOR || 'Local runner (operator not specified)',results,edge},null,2));
 console.log(results.length+' browser assertions passed; '+edge.length+' documented edge observations');
})().catch(e=>{console.error(e);fs.writeFileSync(path.join(out,'browser-failure.json'),JSON.stringify({error:e.message,results},null,2));process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server)server.kill();});

