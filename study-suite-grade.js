'use strict';
const SUITE_CORE=(()=>{
 const DAY=86400000, SUBJECTS=['BD','MDP','OOP','MN'], SCHEMA='STUDIOOS_FOCUS2_LOG_V1';
 const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
 const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
 const norm=x=>String(x).normalize('NFKC').trim().replace(/\s+/g,' ');
 const dateKey=ms=>{const f=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});const p=Object.fromEntries(f.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return {date:p.year+'-'+p.month+'-'+p.day,minute:+p.hour*60 + +p.minute+(+p.second)/60}};
 const min=t=>{if(!/^\d{2}:\d{2}$/.test(t))throw Error('time');return +t.slice(0,2)*60 + +t.slice(3)};
 const parseNumber=x=>{let s=norm(x).replace('−','-').replace(',','.'); if (/^[+-]?\d+\s*\/\s*[+-]?\d+$/.test(s)){let [a,b]=s.split('/').map(Number);return b? a/b:NaN}return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s)?Number(s):NaN};
 const rational=x=>{let s=norm(x).replace('−','-').replace(',','.');if(s.length>80)return null;let m=s.match(/^([+-]?\d+)\s*\/\s*([+-]?\d+)$/);if(m){let a=BigInt(m[1]),b=BigInt(m[2]);return b?[a,b]:null}m=s.match(/^([+-]?)(\d*)(?:\.(\d+))?$/);if(!m||(!m[2]&&!m[3]))return null;let q=m[3]||'';return [BigInt((m[2]||'0')+q)*(m[1]==='-'?-1n:1n),10n**BigInt(q.length)]};
 const typed=x=>{if(typeof x==='string')return ['string',norm(x)];if(x===null)return ['null',null];if(typeof x==='boolean')return ['boolean',x];if(typeof x==='number'&&Number.isFinite(x))return ['number',x];throw Error('unsupported_cell')};
 const token=x=>JSON.stringify(typed(x));
 const listInput=x=>{let s=String(x).trim();if(s.length>3000)throw Error('answer_cap');if(s[0]==='['){let a=JSON.parse(s);if(!Array.isArray(a))throw Error('array');return a}return s.replace(/^\{|\}$/g,'').split(/[,;\s]+/).filter(Boolean)};
 function grade(q,input){try{if(typeof input!=='string'||input.length>3000||!input.trim())return {status:'invalid'};let a=q.answer,k=a.kind,v=a.value,ok=false;
 if(k==='choice'||k==='single_choice')ok=norm(input)===norm(v);
 else if(k==='number'||k==='numeric'){let n=parseNumber(input),t=Number(a.tolerance??0);if(!Number.isFinite(n)||!Number.isFinite(t)||t<0)return {status:'invalid'};ok=Math.abs(n-Number(v))<=t}
 else if(k==='rational'){let x=rational(input),y=rational(v);if(!x||!y)return {status:'invalid'};ok=x[0]*y[1]===y[0]*x[1]}
 else if(k==='set'){let x=listInput(input);if(x.length>100)return {status:'invalid'};const map=z=>[...new Set(z.map(token))].sort();ok=JSON.stringify(map(x))===JSON.stringify(map(v))}
 else if(k==='relation'){let x=JSON.parse(input);if(!Array.isArray(x)||x.length>100||x.some(r=>!Array.isArray(r)||r.length>20))return {status:'invalid'};let rows=z=>z.map(r=>JSON.stringify(r.map(typed)));let xx=rows(x),yy=rows(v);if(a.ordered!==true){xx.sort();yy.sort()}ok=JSON.stringify(xx)===JSON.stringify(yy)}
 else if(k==='text'){const opts=Array.isArray(v)?v:[v];ok=opts.some(s=>norm(s).toLocaleLowerCase('it')===norm(input).toLocaleLowerCase('it'))}
 else return {status:'unsupported'};
 return {status:ok?'correct':'wrong'}
 }catch{return {status:'invalid'}}}
 return {grade,dateKey,min};
})();
if(typeof module!=="undefined")module.exports=SUITE_CORE;
