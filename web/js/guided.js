// Translate the monthly ledger to the dashboard's existing input model.
function guidedData(plan) {
    const raw = {cash: [], debt: [], securities: [], property: [], positions: [],
        credit: [], cashSpending: [], income: [], savings: [], budgets: {}, projections: {}};
    raw.manifest = plan.accounts.map(({name, type}, i) => ({
        account: '/personal/' + (type === 'roth' ? 'roth/ira' : type) + '/' + i,
        title: name,
        type: ['cash','property','debt'].includes(type) ? type : 'securities',
        retirement: ['401k','roth','ira','hsa'].includes(type),
        tax_treatment: type === 'roth' ? 'roth' : ['401k','ira'].includes(type) ? 'pre-tax' : type === 'hsa' ? 'hsa' : 'taxable'
    }));
    for (const [year, b] of Object.entries(plan.years)) {
        const months = Object.keys(plan.months).filter(m => m.startsWith(year));
        const sum = (key, i) => months.reduce((total,m) =>
            total + Math.round(plan.months[m][key][i]*100), 0)/100;
        const savings = raw.manifest.map(({account},i) => ({
            account, goal: b.goals[i], value: sum('saved',i)
        })).filter(s => s.goal || s.value);
        savings.forEach(s => raw.savings.push({year: +year, account: s.account, amount: s.value}));
        raw.budgets[year] = {taxes: {expected_rate: b.rate/100}, savings,
            spending: {baseline: b.baseline, discretionary: b.extras.map((item,i) =>
                ({name:item.name, budget:item.goal, value:sum('spent',i)}))}};
        raw.projections[year] = {income:{salary:b.gross, total:b.gross, bonus:0,
            RSU:0, LTC:0, ESPP:0, '401k_match':0}};
    }
    for (const m of Object.keys(plan.months).sort()) {
        const entry = plan.months[m];
        const date = new Date(+m.slice(0,4), +m.slice(5), 0);
        raw.manifest.forEach(({type,account},i) => raw[type].push({
            date, account, value: entry.balances[i]*(type === 'debt' ? -1 : 1)
        }));
        raw.credit.push({date,account:'/card',value:-entry.card});
        raw.cashSpending.push({date,account:'/bank',value:-entry.bank});
    }
    return raw;
}
