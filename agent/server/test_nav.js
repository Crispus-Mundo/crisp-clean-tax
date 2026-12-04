// v1.6 navigation lessons — runs the real server files plus MundoTaxAgentNav.gs in a sandbox.
const fs=require('fs'),vm=require('vm');
const files=['MundoTaxAgent.gs','MundoTaxAgentDraft.gs','MundoTaxAgentHub.gs','MundoTaxAgentRules.gs','MundoTaxAgentNav.gs'];
function load(off){const props={MTN_OFF:off?'Y':''};const c={PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]||null})},console};
vm.createContext(c);vm.runInContext(files.map(f=>fs.readFileSync(f,'utf8')).join('\n'),c);return c;}
const pass=[],fail=[];const ck=(n,v,x)=>(v?pass:fail).push(n+(v?'':' >> '+JSON.stringify(x)));
const c=load(false);
ck('lessons in draft prompt',c.MTD.SYSTEM.includes('SUCCESSTAX NAVIGATION LESSONS'));
ck('lessons in enter prompt',c.MTA.SYSTEM.includes('SUCCESSTAX NAVIGATION LESSONS'));
ck('lessons added once',c.MTD.SYSTEM.split('SUCCESSTAX NAVIGATION LESSONS').length===2);
const obs={elements:[{ref:'1',tag:'td',label:'MITCHELL, WARREN'},{ref:'2',tag:'a',label:'E-File'},{ref:'3',tag:'select',name:'cboSearch',label:'FIND/SEARCH',options:[{value:'SSN',text:'SSN'},{value:'PLN',text:'PRIMARY LAST NAME'}]},{ref:'4',tag:'button',label:'Complete'},{ref:'5',tag:'a',label:'Form 8867 Due Diligence'},{ref:'6',tag:'select',name:'x',label:'other',options:[{value:'Z',text:'Zebra'}]}]};
let r=c.mtaCheck_({action:'dblclick',ref:'1'},obs,[],{},[]);ck('dblclick on client row allowed',r.ok&&r.act.action==='dblclick',r);
r=c.mtaCheck_({action:'dblclick',ref:'2'},obs,[],{},[]);ck('dblclick on E-File refused',!r.ok,r);
r=c.mtaCheck_({action:'dblclick',ref:'4'},obs,[],{},[]);ck('dblclick on Complete refused',!r.ok,r);
r=c.mtaCheck_({action:'dblclick',ref:'5'},obs,[],{},[]);ck('dblclick on 8867 refused',!r.ok,r);
r=c.mtaCheck_({action:'select',ref:'3',value:'PRIMARY LAST NAME'},obs,[],{},[]);ck('pick Primary Last Name allowed',r.ok,r);
r=c.mtaCheck_({action:'select',ref:'6',value:'Zebra'},obs,[],{},[]);ck('other unknown choice still refused',!r.ok,r);
r=c.mtaCheck_({action:'click',ref:'1'},obs,[],{},[]);ck('plain click unchanged',r.ok&&r.act.action==='click',r);
r=c.mtaCheck_({action:'bogus',ref:'1'},obs,[],{},[]);ck('unknown action still refused',!r.ok,r);
const o=load(true);
ck('off switch: no lessons',!o.MTD.SYSTEM.includes('SUCCESSTAX NAVIGATION LESSONS'));
r=o.mtaCheck_({action:'dblclick',ref:'1'},obs,[],{},[]);ck('off switch: dblclick refused like v1.5',!r.ok,r);
console.log('PASS',pass.length);pass.forEach(p=>console.log(' ✓',p));console.log('FAIL',fail.length);fail.forEach(f=>console.log(' ✗',f));
