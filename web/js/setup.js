const el = id => document.getElementById(id);
const now = new Date();
let month = now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
let plan, budget, entry, step, dirty = false;
const types = {cash:'bank account', debt:'loan or card debt', property:'property',
    '401k':'401(k)', roth:'roth ira', ira:'traditional ira', hsa:'hsa', taxable:'brokerage'};
const dollars = n => n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2});
const sum = values => values.reduce((a,b)=>a+b,0);
const round = n => Math.round(n*100)/100;
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const button = (text,action) => '<button type="button" data-action="'+action+'">'+text+'</button>';
const line = html => '<div class="line">'+html+'</div>';
const title = (heading,help) => '<h1>'+heading+'</h1><p>'+help+'</p>';
const targets = [];
function field(label,obj,key,kind='number') {
    const id = targets.push([obj,key])-1;
    const attrs = kind==='number' ? 'type="number" min="0" step="0.01" max="'+(key==='rate'?100:1e12)+'"' :
        'maxlength="60" pattern="[^&lt;&gt;]+"';
    return '<label>'+esc(label)+'<input required data-field="'+id+'" '+attrs+' value="'+esc(obj[key])+'"></label>';
}
function loadMonth() {
    const year = month.slice(0,4);
    const previous = Object.keys(plan.months).sort().filter(m=>m<month).pop();
    const prior = Object.keys(plan.years).sort().filter(y=>y<year).pop();
    const zeros = plan.accounts.map(()=>0);
    budget = plan.years[year] || structuredClone(plan.years[prior]) ||
        {gross:0,rate:0,baseline:0,goals:zeros.slice(),extras:[]};
    entry = plan.months[month] || {balances:previous ? plan.months[previous].balances.slice() : zeros.slice(),
        card:0,bank:0,saved:zeros.slice(),spent:budget.extras.map(()=>0)};
}
function available() {
    return round(budget.gross*(1-budget.rate/100)-sum(budget.goals)-sum(budget.extras.map(x=>x.goal)));
}
function totals() {
    const baseline = round(entry.card+entry.bank-sum(entry.spent));
    const remaining = round(available()-budget.baseline);
    const summary = (label,n) => label+'<b class="'+(n<0?'warn':'')+'">'+dollars(n)+'</b>';
    el('summary').innerHTML = step===0 ? summary('opening net worth',sum(entry.balances.map((v,i)=>
        plan.accounts[i].type==='debt'?-v:v))) : step===1 ?
        summary(remaining<0?'over budget by':'unallocated this year',remaining)+summary('monthly baseline',budget.baseline/12) :
        summary('baseline spending',baseline)+summary('left this month',budget.baseline/12-baseline)+summary('saved this month',sum(entry.saved));
}
function balances() {
    return plan.accounts.map((a,i)=>field(a.name+(a.type==='debt'?' · amount owed':' balance'),entry.balances,i)).join('');
}
function render() {
    targets.length=0;
    el('error').textContent='';
    el('steps').innerHTML=['accounts','annual budget','monthly check-in'].map((name,i)=>
        '<button type="button" aria-current="'+(step===i)+'" data-action="step'+i+'">'+(i+1)+' · '+name+'</button>').join('');
    let html = '<label>check-in month<input id="month" type="month" required min="2000-01" max="2099-12" value="'+month+'"></label>';
    if(step===0) {
        html+=title(plan.revision?'your accounts':'set up your accounts','use nicknames only. enter current balances in dollars and amounts owed as positive numbers. start with one account and add others when ready.');
        plan.accounts.forEach((a,i)=>{
            html+=line(field('account name',a,'name','text')+
                '<label>type<select data-type="'+i+'" '+(i<savedCount?'disabled':'')+'>'+
                Object.entries(types).map(([k,v])=>'<option value="'+k+'" '+(a.type===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label>')+
                line(field('balance ($)',entry.balances,i)+(i>=savedCount && plan.accounts.length>1?button('remove','remove'+i):''));
        });
        html+=button('+ add account','add');
    } else if(step===1) {
        html+=title(month.slice(0,4)+' budget','use annual amounts. changes apply to the whole year. a new year starts with a copy of your last plan.');
        html+=line(field('gross income ($)',budget,'gross')+field('estimated tax (%)',budget,'rate'));
        html+='<h2>savings goals</h2>';
        plan.accounts.forEach((a,i)=>{if(canSave(a)) html+=field(a.name+' ($)',budget.goals,i)});
        html+='<h2>planned extras</h2><p>set aside money for larger purchases like trips or repairs.</p>';
        budget.extras.forEach((x,i)=>{
            html+=line(field('category',x,'name','text')+field('annual limit ($)',x,'goal')+
                (hasSpending(i)?'':button('remove','drop'+i)));
        });
        html+=button('+ add category','extra')+'<h2>everyday spending</h2>'+
            line(field('annual baseline ($)',budget,'baseline')+button('use remaining income','fill'));
    } else {
        html+=title(plan.months[month]?'edit this month':'monthly check-in',
            'enter this month only. saving again replaces this month’s numbers. balances carry forward from the previous entry.');
        html+='<h2>spending</h2><p>include planned extras in these totals. exclude transfers, card repayments and savings. subtract refunds first.</p>'+
            line(field('card purchases ($)',entry,'card')+field('bank & cash ($)',entry,'bank'));
        if(budget.extras.length) html+='<h2>of that, how much went to extras?</h2>'+
            budget.extras.map((x,i)=>field(x.name,entry.spent,i)).join('');
        html+='<h2>contributions</h2><p>enter new savings only. annual totals update automatically.</p>';
        plan.accounts.forEach((a,i)=>{if(canSave(a)) html+=field(a.name+' contribution',entry.saved,i)});
        html+='<h2>closing balances</h2>'+balances();
    }
    el('fields').innerHTML=html;
    el('actions').innerHTML=(step?button('back','back'):'<span></span>')+
        '<button class="primary">'+['set annual budget →','review month →','save & view dashboard'][step]+'</button>';
    totals();
}
const canSave = a => !['property','debt'].includes(a.type);
const sameYear = () => Object.keys(plan.months).filter(m=>m.startsWith(month.slice(0,4)));
const hasSpending = i => entry.spent[i] || sameYear().some(m=>plan.months[m].spent[i]);
let savedCount, original;
function reset() {
    plan=structuredClone(original);
    savedCount=plan.accounts.length;
    if(!savedCount) plan.accounts.push({name:'checking',type:'cash'});
    loadMonth();
    dirty=false;
}
function changeStep(next) {
    if(!el('editor').reportValidity()) return;
    for(const rows of [plan.accounts,budget.extras]) {
        const names=rows.map(a=>a.name.trim().toLowerCase());
        if(names.includes('') || new Set(names).size!==names.length){
            el('error').textContent='use a different, non-empty name for each account and category.';
            return;
        }
    }
    step=next;
    render();
    window.scrollTo(0,0);
}
el('editor').oninput=({target:t})=>{
    if(t.dataset.field!==undefined) {
        const [obj,key]=targets[t.dataset.field];
        obj[key]=t.type==='number'?Number(t.value):t.value;
    } else if(t.dataset.type!==undefined) plan.accounts[t.dataset.type].type=t.value;
    else return;
    dirty=true;
    totals();
};
el('editor').onchange=({target:t})=>{
    if(t.id!=='month') return;
    if(!t.validity.valid || (dirty && !confirm('discard unsaved changes and switch months?'))) {
        t.value=month;
        return;
    }
    month=t.value;
    reset();
    render();
};
document.addEventListener('click',e=>{
    const action=e.target.dataset.action;
    if(!action || !plan) return;
    if(action.startsWith('step')) return changeStep(+action.slice(-1));
    if(action==='back') return changeStep(step-1);
    dirty=true;
    const i=Number(action.match(/\d+$/)?.[0]);
    const entries=new Set([...Object.values(plan.months),entry]);
    const budgets=new Set([...Object.values(plan.years),budget]);
    if(action==='add') {
        plan.accounts.push({name:'',type:'cash'});
        budgets.forEach(b=>b.goals.push(0));
        entries.forEach(m=>{m.saved.push(0);m.balances.push(0)});
    } else if(action.startsWith('remove')) {
        plan.accounts.splice(i,1);
        budgets.forEach(b=>b.goals.splice(i,1));
        entries.forEach(m=>{m.saved.splice(i,1);m.balances.splice(i,1)});
    } else if(action==='fill') budget.baseline=Math.max(0,available());
    else {
        const months=new Set([entry,...sameYear().map(m=>plan.months[m])]);
        if(action==='extra'){
            budget.extras.push({name:'',goal:0});
            months.forEach(m=>m.spent.push(0));
        } else if(action.startsWith('drop') && !hasSpending(i)){
            budget.extras.splice(i,1);
            months.forEach(m=>m.spent.splice(i,1));
        }
    }
    render();
});
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}};
el('editor').onsubmit=async e=>{
    e.preventDefault();
    if(step<2) return changeStep(step+1);
    if(round(sum(entry.spent))>round(entry.card+entry.bank)){
        el('error').textContent='extras cannot exceed total purchases. include them in card or bank spending above.';
        return;
    }
    plan.months[month]=entry;
    plan.years[month.slice(0,4)]=budget;
    el('editor').inert=true;
    el('steps').inert=true;
    try {
        const r=await fetch('/api/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(plan)});
        if(!r.ok) throw Error(r.status===409?'another tab saved changes. reload before editing again.':'check names and amounts in all three steps. nothing was saved.');
        dirty=false;
        location.assign('/?personal=1&year='+month.slice(0,4)+'#budget-section');
    } catch(err) {
        el('editor').inert=false;
        el('steps').inert=false;
        el('error').textContent=err.message;
    }
};
async function start(){
    original=await (await fetch('/api/plan')).json();
    if(!original.revision) original={revision:0,accounts:[],years:{},months:{}};
    else el('home').href='/?personal=1&year='+Object.keys(original.months).sort().pop().slice(0,4);
    const year=new URLSearchParams(location.search).get('year');
    if(year && year!==month.slice(0,4)) {
        month=Object.keys(original.months).sort().filter(m=>m.startsWith(year)).pop() || month;
    }
    reset();
    step=plan.revision?2:0;
    render();
}
start().catch(()=>el('fields').textContent='could not load your plan. check the local server and reload.');
