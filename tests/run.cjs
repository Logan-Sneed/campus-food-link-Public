'use strict';
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process'),assert=require('assert/strict'),crypto=require('crypto');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]||path.join(require('os').tmpdir(),'campus-food-link-results'));
fs.mkdirSync(out,{recursive:true});
const runs=[];
function run(label,args){const r=spawnSync(process.execPath,args,{cwd:root,encoding:'utf8',timeout:90000});fs.writeFileSync(path.join(out,label+'.txt'),(r.stdout||'')+(r.stderr||''));runs.push({label,command:'node '+args.join(' '),exitCode:r.status,stdout:r.stdout,stderr:r.stderr});if(r.status!==0)throw Error(label+' failed; inspect ' + out + '/'+label+'.txt');}
try{
 for(const f of ['app/script.js','tools/serve.js','tools/security_check.js','tools/delivery_check.js','tools/verify-inventory.cjs','tests/logic.cjs','tests/expected-values.cjs','tests/browser.cjs','tests/docs.cjs','tests/run.cjs'])run('syntax-'+f.replaceAll('/','-'),['--check',f]);
 run('logic',['tests/logic.cjs','app/script.js','tests/fixtures/expected_values.json',path.join(out,'logic-results.json')]);
 run('expected-values',['tests/expected-values.cjs','app/script.js',path.join(out,'generated')]);
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out,'generated/expected_values.json'))),JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/expected_values.json'))));
 for(let i=1;i<=3;i++)run('security-'+i,['tools/security_check.js']);
 for(let i=1;i<=2;i++)run('delivery-'+i,['tools/delivery_check.js']);
 console.log('Syntax, unique logic assertions, independent expected values, security x3 and delivery x2 passed.');
}catch(e){console.error(e.message);process.exitCode=1;}
finally{fs.writeFileSync(path.join(out,'automated-runs.json'),JSON.stringify({node:process.version,platform:process.platform,command:'node tests/run.cjs [private-output-directory]',exitCode:process.exitCode||0,executedBy: process.env.CFL_TEST_EXECUTOR || 'Local runner (operator not specified)',executedAt:new Date().toISOString(),runs,sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'app/script.js'))).digest('hex')},null,2));}
