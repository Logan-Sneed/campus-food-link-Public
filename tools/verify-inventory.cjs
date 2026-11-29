'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const rows=JSON.parse(fs.readFileSync(path.join(root,'FILE-INVENTORY.json'))).files;
for(const r of rows){const target=path.resolve(root,r.path);assert(target.startsWith(root+path.sep),'Inventory path must stay in candidate');const b=fs.readFileSync(target);assert.equal(b.length,r.bytes,r.path+' size');assert.equal(crypto.createHash('sha256').update(b).digest('hex'),r.sha256,r.path+' hash');}
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>{const p=path.join(dir,e.name);return e.isDirectory()?walk(p):[path.relative(root,p).split(path.sep).join('/')];});}
const actual=walk(root).filter(p=>!p.startsWith('node_modules/')&&!p.startsWith('.git/')).sort();
assert.deepEqual(actual,[...rows.map(r=>r.path),'FILE-INVENTORY.json','MANIFEST_SHA256.txt'].sort(),'Selected file set');
const manifest=fs.readFileSync(path.join(root,'MANIFEST_SHA256.txt'),'utf8').trim().split(/\r?\n/).map(line=>{const m=/^([a-f0-9]{64})  (.+)$/.exec(line);assert(m,'Manifest line');return {hash:m[1],path:m[2]};});
assert.deepEqual(manifest.map(r=>r.path).sort(),actual.filter(p=>p!=='MANIFEST_SHA256.txt'),'Manifest file set');
for(const r of manifest){assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,r.path))).digest('hex'),r.hash,r.path+' manifest hash');}
console.log('Verified '+rows.length+' inventoried files, exact selected file set and '+manifest.length+' manifest hashes. Inventory excludes itself and manifest; manifest excludes itself. Installed node_modules and Git metadata are outside the selected edition.');
