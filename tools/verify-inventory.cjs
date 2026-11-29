'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const rows=JSON.parse(fs.readFileSync(path.join(root,'FILE-INVENTORY.json'))).files;
for(const r of rows){const target=path.resolve(root,r.path);assert(target.startsWith(root+path.sep),'Inventory path must stay in candidate');const b=fs.readFileSync(target);assert.equal(b.length,r.bytes,r.path+' size');assert.equal(crypto.createHash('sha256').update(b).digest('hex'),r.sha256,r.path+' hash');}
console.log('Verified '+rows.length+' inventoried files. FILE-INVENTORY.json and MANIFEST_SHA256.txt exclude themselves from the inventory.');
const manifest=fs.readFileSync(path.join(root,'MANIFEST_SHA256.txt'),'utf8').trim().split(/\r?\n/).map(line=>{const m=line.match(/^([a-f0-9]{64})  (.+)$/);assert(m,'Malformed manifest');return {sha256:m[1],path:m[2]};});
assert.deepEqual(manifest.map(r=>r.path).sort(),[...rows.map(r=>r.path),'FILE-INVENTORY.json'].sort(),'Manifest path inventory');
for(const r of manifest){const target=path.resolve(root,r.path);assert(target.startsWith(root+path.sep),'Manifest path must stay in release');assert.equal(crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex'),r.sha256,r.path+' manifest hash');}
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>{if(['.git','node_modules','evidence'].includes(e.name)&&dir===root)return [];assert(!e.isSymbolicLink(),'Unexpected symbolic link');const p=path.join(dir,e.name);return e.isDirectory()?walk(p):[path.relative(root,p).replaceAll('\\','/')];});}
assert.deepEqual(walk(root).sort(),[...rows.map(r=>r.path),'FILE-INVENTORY.json','MANIFEST_SHA256.txt'].sort(),'Unexpected or missing release files');
console.log('Verified '+manifest.length+' manifest entries and complete release inventory. Ignored runtime output: evidence/, node_modules/, .git/.');
