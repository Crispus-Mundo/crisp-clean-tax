// v1.7 full skill set — real server files + Nav + Skills in a sandbox.
const fs=require('fs'),vm=require('vm');
const files=['MundoTaxAgent.gs','MundoTaxAgentDraft.gs','MundoTaxAgentHub.gs','MundoTaxAgentRules.gs','MundoTaxAgentNav.gs','MundoTaxAgentSkills.gs'];
function load(off){const props={MTS_OFF:off?'Y':''};const c={PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]||null})},console};
vm.createContext(c);vm.runInContext(files.map(f=>fs.readFileSync(f,'utf8')).join('\n'),c);return c;}
const pass=[],fail=[];const ck=(n,v,x)=>(v?pass:fail).push(n+(v?'':' >> '+JSON.stringify(x)));
const c=load(false);
ck('version 1.7.0',c.MTA.VERSION==='1.7.0');
ck('skills in enter prompt',c.MTA.SYSTEM.includes('SUCCESSTAX SKILL SET'));
ck('skills in draft prompt',c.MTD.SYSTEM.includes('SUCCESSTAX SKILL SET'));
ck('nav lessons still there',c.MTA.SYSTEM.includes('SUCCESSTAX NAVIGATION LESSONS'));
ck('skills once',c.MTA.SYSTEM.split('SUCCESSTAX SKILL SET').length===2);
for(let i=1;i<=16;i++) ck('skill '+i+' present',new RegExp('\\n'+i+' [A-Z]').test(c.MTS.SKILLS));
const L=[['View/Print',true],['Print Selected Forms',true],['Customer Copy',true],['Filing Copy',true],['Print',false],['Print Return',false],['Email Customer Copy',false],['Email This Return',false],['Export To Document manager',false],['E-File',false],['Ready to E-File',false],['Transmit Extension',false],['Mark Return Complete',false],['Complete',false],['Form 8879',false],['Delete',false],['Signature',false],['Edit',true],['Save',true]];
const obs={elements:L.map((x,i)=>({ref:String(i),tag:'a',label:x[0]})).concat([{ref:'d',tag:'a',label:'Form 8867 Due Diligence'}])};
L.forEach((x,i)=>{const r=c.mtaCheck_({action:'click',ref:String(i)},obs,[],{},[]);ck((x[1]?'allow ':'block ')+x[0],!!r.ok===x[1],r);});
ck('8867 still refused',!c.mtaCheck_({action:'click',ref:'d'},obs,[],{},[]).ok);
ck('dblclick row still works',c.mtaCheck_({action:'dblclick',ref:'17'},obs,[],{},[]).ok);
// extension block list mirrors server
const pj=fs.readFileSync('../extension/page.js','utf8');const EB=eval(pj.match(/const MTA_BLOCKED = (\/.*\/i);/)[1]);
L.filter(x=>x[0]!=='Complete').forEach(x=>ck('extension '+(x[1]?'allows ':'blocks ')+x[0],!EB.test(x[0])===x[1]));
ck('extension blocks 8867',EB.test('Form 8867'));
const o=load(true);
ck('off switch: version back',o.MTA.VERSION==='1.4.0');
ck('off switch: no skills',!o.MTA.SYSTEM.includes('SUCCESSTAX SKILL SET'));
ck('off switch: print blocked again',!o.mtaCheck_({action:'click',ref:'1'},obs,[],{},[]).ok);
console.log('PASS',pass.length);console.log('FAIL',fail.length);fail.forEach(f=>console.log(' ✗',f));
