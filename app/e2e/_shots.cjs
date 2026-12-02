const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2}); const p=await ctx.newPage();
 p.on('pageerror',e=>console.log('pageerror',e.message));
 await p.goto('http://localhost:4173/?api=http://localhost:8787');
 await p.getByText('Take a photo to begin').waitFor({timeout:30000});
 await p.getByText('Settings',{exact:true}).first().click(); await p.getByText('Sign in or create an account').click(); await p.waitForTimeout(500);
 await p.getByLabel('Your name').fill('Maya'); await p.getByLabel('Email').fill('maya@example.com'); await p.getByLabel('Password').fill('secret pass');
 await p.screenshot({path:'/tmp/shots7/2-create.png'});
 await p.getByText('Open the demo library').click();
 for(let i=0;i<40;i++){ await p.waitForTimeout(1000); if((await p.evaluate(()=>window.__seed.nodes().then(x=>x.length)))>=48)break;}
 await p.waitForTimeout(1500); await p.screenshot({path:'/tmp/shots7/3-demo-home.png'});
 await p.getByRole('tab',{name:/Settings/}).click().catch(async()=>{ await p.getByText('Settings').last().click(); }); await p.waitForTimeout(500);
 await p.screenshot({path:'/tmp/shots7/4-settings-demo.png'});
 await p.getByText('Read-only demo library').click(); await p.waitForTimeout(800);
 await p.screenshot({path:'/tmp/shots7/5-account-demo.png'});
 await b.close();
})().catch(e=>{console.log('ERR',e.message.split('\n')[0]);process.exit(1)});
