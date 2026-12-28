const pw=require('playwright'), fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const dist=fs.realpathSync(process.argv[2]), route='/ai-metadata-remover/', host='http://127.0.0.1';
const files=Array.from({length:100},(_,i)=>'inputs/chart-'+String(i+1).padStart(3,'0')+'.jpg');
const guest={plan:'free',unlocked:false,creditsRemaining:0,deepCleanAvailable:true,deepTrialRemaining:1,paywallEnabled:true};
async function test(engine){
 const browser=await pw[engine].launch({headless:true,proxy:{server:'http://127.0.0.1:1'}});
 try{
 for(const mode of ['offline','online']){
   const folder=engine+'-'+mode;
   fs.mkdirSync(folder,{recursive:true});
   const context=await browser.newContext({serviceWorkers:'block',acceptDownloads:true});
   const log={engine,mode,version:browser.version(),playwright:require("playwright/package.json").version,route,count:100,assets:{},mockedGuest:false,loadBlockedHosts:[],localBlobRoutes:0,localDataRoutes:0,attempts:[],sockets:0,afterDownloadMs:1500};
   let recording=false;
   await context.routeWebSocket(/.*/,s=>{if(recording)log.sockets++;s.close()});
   await context.route('**/*',async r=>{
     const req=r.request(), u=new URL(req.url()), rel=u.pathname===route?route+'index.html':u.pathname, file=path.join(dist,rel);
     if(["blob:","data:"].includes(u.protocol)){
       if(recording)log[u.protocol==='blob:'?'localBlobRoutes':'localDataRoutes']++;
       return r.continue()
     }
     if(recording){
       const body=req.postDataBuffer()||Buffer.alloc(0), h=req.headers(), type=h['content-type']||'';
       const simple=req.url()===host+'/api/deep-clean/warm'&&req.method()==='POST'&&!body.length&&!type&&Number(h['content-length']||0)===0;
       log.attempts.push({host:u.origin===host?'local':u.hostname,method:req.method(),path:simple?u.pathname:'other',bodyBytes:body.length,queryBytes:u.search.length,contentType:type.split(';')[0],imageUploadHeader:h['x-image-upload']==='1',classification:simple?'empty-warm':'review'});
       return r.abort()
     }
     if(u.origin===host&&u.pathname==='/api/entitlement'&&mode==='online'){
       log.mockedGuest=true;return r.fulfill({json:guest})
     }
     if(u.origin!==host||!file.startsWith(dist+'/')||!fs.statSync(file,{throwIfNoEntry:false})?.isFile()){
       log.loadBlockedHosts.push(u.origin===host?'local':u.hostname);return r.abort()
     }
     log.assets[rel]=sha(fs.readFileSync(file));return r.fulfill({path:file})
   });
   const p=await context.newPage();p.setDefaultTimeout(60000);
   await p.goto(host+route,{waitUntil:'networkidle'});
   if(mode==='offline')await context.setOffline(true);
   log.navigatorOnline=await p.evaluate(()=>navigator.onLine);
   assert.equal(log.navigatorOnline,mode==='online');
   assert.equal(log.mockedGuest,mode==='online');
   recording=true;
   const pick=p.waitForEvent('filechooser');await p.click('#pick-file-btn');
   await (await pick).setFiles(files);
   const button=p.locator('#download-all-btn');
   await p.waitForFunction(()=>document.querySelector('#download-all-btn')?.innerText.includes('100 images'));
   log.action=await button.innerText();
   const [download]=await Promise.all([p.waitForEvent('download'),button.click()]);
   log.filename=download.suggestedFilename();
   await download.saveAs(folder+'/batch.zip');
   await p.waitForTimeout(log.afterDownloadMs);
   await context.close();
   log.zipSHA256=sha(fs.readFileSync(folder+'/batch.zip'));
   fs.writeFileSync(folder+'/log.json',JSON.stringify(log,null,2)+'\n');console.log(folder,log.action,log.attempts,log.localBlobRoutes);
   assert(!log.sockets&&log.attempts.every(a=>a.classification==='empty-warm'));
 }
 }finally{await browser.close()}
}
Promise.all([test('webkit'),test('chromium')]).catch(e=>{console.error(e);process.exitCode=1});
