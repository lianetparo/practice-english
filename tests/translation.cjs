const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const dir = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'pe-translate-'));
const js = fs.readFileSync('web/app.js','utf8');
const code = js.slice(js.indexOf('async function translate('),js.indexOf('function vocab()'));
const sentence = 'He said "Hi!" & left.';
async function test(winner) {
  const dom = {}, calls = [], x = {s:sentence};
  const context = {
    practiceActivity(){}, cue:()=>x, mode:1, local:false, state:{lessons:[]}, enc:new TextEncoder(),
    decode:b=>b.toString(), tr:s=>s, $:id=>dom[id]??={setAttribute(){}},
    set:(id,s)=>dom[id].text=s, save(){},fail(e){throw e},
    async call(op,key,input) {
      calls.push(op);
      return execFileSync('target/release/practice-english',[dir,op,key],{
        input, stdio:['pipe','pipe','pipe'],env:{...process.env,PATH:dir,winner,sentence}
      });
    }
  };
  vm.runInNewContext(code,context);
  assert.deepEqual(calls,[]);
  await dom.translation.onclick();
  assert.equal(dom.zhText.text,winner);
  await dom.translation.onclick();
  assert(dom.zhText.hidden);
  await dom.translation.onclick();
  const order = ['microsoft','fallback','translate'];
  assert.deepEqual(calls,order.slice(0,order.indexOf(winner)+1));
}
fs.writeFileSync(dir+'/curl', '#!'+process.execPath+'\n'+`
const args=process.argv.slice(2), url=new URL(args.at(-1)), input=require('node:fs').readFileSync(0,'utf8');
const {winner,sentence}=process.env;
switch(url.hostname) {
  case 'translate.googleapis.com':
    if(input!==sentence || winner!=='translate') process.exit(28);
    console.log('[[["translate"]]]'); break;
  case 'edge.microsoft.com':
    console.log('test.token.value'); break;
  case 'api-edge.cognitive.microsofttranslator.com':
    if(input.trim()!=='Authorization: Bearer test.token.value' ||
      JSON.parse(args[args.indexOf('--data-raw')+1])[0].Text!==sentence ||
      url.searchParams.get('to')!=='zh-Hans') process.exit(1);
    console.log(winner==='microsoft'?'[{"translations":[{"text":"microsoft"}]}]':'[]'); break;
  case 'api.mymemory.translated.net':
    if(input!==sentence || winner!=='fallback') process.exit(28);
    console.log('{"responseStatus":200,"responseData":{"translatedText":"fallback"}}'); break;
  default:process.exit(1)
}`,{mode:0o755});
(async()=>{
  for(const winner of ['microsoft','fallback','translate']) await test(winner);
  console.log('PASS: click, Microsoft, MyMemory timeout, Google last, cache');
})().finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
