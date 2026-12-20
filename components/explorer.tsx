'use client';
import {useEffect,useState} from 'react';
import {Database,Play,Code2,GitBranch} from 'lucide-react';
import {request,ResultTable} from './records';
import {tables,title} from '@/lib/meta';
import {Button} from './ui';
export default function Explorer(){
 const [data,setData]=useState<any>(null),[idx,setIdx]=useState('0'),[result,setResult]=useState<any>(null),[tab,setTab]=useState('Queries'),[busy,setBusy]=useState(false);
 useEffect(()=>{request('/api/explorer').then(setData).catch(e=>setData({error:e.message}));},[]);
 if(!data||data.error)return <div className="panel p-5">{data?.error??'Inspecting database…'}</div>;
 const tabs=['Queries','Tables','Constraints','ER diagram','Views','Triggers'];
 return <div className="space-y-4"><div className="flex gap-2 flex-wrap">{tabs.map(t=><Button key={t} className={t===tab?'primary':''} onClick={()=>setTab(t)}>{t}</Button>)}</div>
 {tab==='Queries'&&<><section className="panel p-5 space-y-4"><h2><Code2 className="inline mr-2" size={19}/>SQL demonstration lab</h2><p className="muted">Predefined read-only queries execute against the PostgreSQL database.</p><select className="w-full" value={idx} onChange={e=>{setIdx(e.target.value);setResult(null)}}>{data.queries.map((q:any,i:number)=><option key={i} value={i}>{q.label}</option>)}</select><pre className="bg-slate-950 text-teal-200 p-4 rounded-lg overflow-auto whitespace-pre-wrap text-sm">{data.queries[Number(idx)].sql}</pre><Button className="primary" disabled={busy} onClick={async()=>{setBusy(true);try{setResult(await request('/api/explorer?query='+idx));}catch(e){setResult({error:(e as Error).message})}finally{setBusy(false)}}}><Play size={15}/>{busy?'Running…':'Execute query'}</Button></section>{result&&<div className="panel"><div className="p-4"><h2>Query results</h2><p className="muted">{result.error??result.rows.length+' rows · '+result.ms+' ms'}</p></div>{result.rows&&<ResultTable rows={result.rows}/>}</div>}</>}
 {tab==='Tables'&&<><div className="grid grid-cols-2 md:grid-cols-4 gap-3">{data.counts.map((c:any)=><div className="panel p-4" key={c.table}><Database size={18} className="muted"/><div className="font-bold mt-2">{title(c.table)}</div><div className="text-xl font-bold">{c.count}</div></div>)}</div><div className="panel"><ResultTable rows={data.columns}/></div></>}
 {tab==='Constraints'&&<div className="panel"><ResultTable rows={data.constraints}/></div>}
 {tab==='Views'&&<div className="space-y-3">{data.views.map((v:any)=><div className="panel p-4" key={v.viewname}><h2>{v.viewname}</h2><pre className="whitespace-pre-wrap text-xs mt-2">{v.definition}</pre></div>)}</div>}
 {tab==='Triggers'&&<div className="panel"><ResultTable rows={data.triggers}/></div>}
 {tab==='ER diagram'&&<section className="panel p-4"><h2><GitBranch className="inline mr-2" size={19}/>Entity relationships</h2><p className="muted mb-4">Rows reference their parent primary keys; each connector represents a foreign key.</p><div className="scroll"><svg viewBox="0 0 1100 1450" style={{minWidth:850,width:'100%'}}>{Object.entries(tables).flatMap(([t,m],i)=>Object.entries(m.fields).filter(([,f])=>f.ref).map(([n,f])=>{const j=Object.keys(tables).indexOf(f.ref!);return <path key={t+n} d={`M ${(i%4)*275+125} ${Math.floor(i/4)*235+70} L ${(j%4)*275+125} ${Math.floor(j/4)*235+70}`} stroke="#91a7b4" strokeWidth="1.4" fill="none"/>}))}{Object.entries(tables).map(([t,m],i)=><g key={t} transform={`translate(${(i%4)*275+8},${Math.floor(i/4)*235+8})`}><rect width="255" height={Math.min(220,38+Object.keys(m.fields).length*13)} rx="8" fill="#e9f2f4" stroke="#89a7b5"/><rect width="255" height="26" rx="6" fill="#156f70"/><text x="9" y="18" fontSize="12" fontWeight="bold" fill="white">{t}</text>{Object.entries(m.fields).map(([k,f],j)=><text x="9" y={41+j*13} key={k} fontSize="10" fill="#183949">{k==='id'?'PK ':f.ref?'FK ':''}{k}{f.ref?' → '+f.ref:''}</text>)}</g>)}</svg></div></section>}
 </div>;
}
