const test=require('node:test'),a=require('node:assert/strict');const {diagnostics,classify}=require('./diagnostics.cjs');const {expected}=require('./evaluate.cjs');
test('safe counts and states',()=>{const d=diagnostics({totalTests:3,totalFailed:1,runs:[{tests:[{title:['AF06 complementary UI',expected[0]],state:'failed',attempts:[{error:{message:'cy.wait secret'}}]}]}]},'hook-start\nsecret\naccount-created');a.equal(d.cases[0].error,'INTERCEPT_TIMEOUT');a.equal(d.cases[0].state,'failed');a.deepEqual(d.checkpoints,['hook-start','account-created']);a.ok(!JSON.stringify(d).includes('secret'));});
test('runner failure without spec',()=>{const d=diagnostics({failures:1,message:'configuration file secret'});a.equal(d.runnerError,'CONFIG_OR_SPEC');a.equal(d.cases[0].state,'unknown');a.equal(d.counts.runnerFailures,1);});
test('exception sanitized',()=>a.equal(diagnostics(null,'',new Error('ECONNREFUSED private')).runnerError,'VISIT_OR_NETWORK'));
test('unknown remains unknown',()=>a.equal(classify('private'), 'OTHER_ERROR'));
test('no arbitrary output',()=>{const d=diagnostics({totalTests:'secret',runs:[{tests:[{title:[expected[0]],state:'secret',displayError:'secret'}]}]},'secret');a.ok(!JSON.stringify(d).includes('secret'));});

test('login checkpoints retain only fixed labels',()=>{const d=diagnostics(null,'page-visited\nstart-clicked\nprivate\nlocale-selected\nlogin-form');a.deepEqual(d.checkpoints,['page-visited','start-clicked','locale-selected','login-form']);});

test('read checkpoints retain only fixed labels',()=>{const d=diagnostics(null,'read-spy-ready\nread-reloaded\nread-http-404\nprivate token\nread-http-200\nread-empty-dashboard\nread-404-confirmed');a.deepEqual(d.checkpoints,['read-spy-ready','read-reloaded','read-http-404','read-http-200','read-empty-dashboard','read-404-confirmed']);});
