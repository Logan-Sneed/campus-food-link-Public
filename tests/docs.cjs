const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),assert=require('assert/strict'),{pathToFileURL}=require('url');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]||path.join(require('os').tmpdir(),'campus-food-link-results'));fs.mkdirSync(out,{recursive:true});
(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.CFL_CHROMIUM});try{
const p=await b.newPage(),checks=[];const check=(id,actual)=>{checks.push({id,expected:true,actual,status:actual?'Pass':'Fail'});assert(actual,id)};
for(const file of fs.readdirSync(path.join(root,'docs')).filter(n=>n.endsWith('.html'))){
 await p.goto(pathToFileURL(path.join(root,'docs',file)).href);
 await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
 for(const width of [375,1280]){
  await p.setViewportSize({width,height:900});const r=await p.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,font:parseFloat(getComputedStyle(document.body).fontSize),images:[...document.images].every(i=>i.naturalWidth>0),tables:[...document.querySelectorAll('.table-wrap')].every(e=>e.getBoundingClientRect().right<=innerWidth&&e.getBoundingClientRect().width>0)}));
  check(file+'/'+width+'/page-width',r.width<=r.viewport);check(file+'/'+width+'/readable-body',r.font>=16);check(file+'/'+width+'/table-containment',r.tables);check(file+'/'+width+'/images',r.images);
  
 }
}

fs.writeFileSync(path.join(out,'documentation-results.json'),JSON.stringify({executedAt:new Date().toISOString(),node:process.version,browser:b.version(),executedBy: process.env.CFL_TEST_EXECUTOR || 'Local runner (operator not specified)',checks},null,2));console.log(checks.length+' documentation layout checks passed.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
