/** Import new editorial drafts only. No approve, replace, rollback or publish operations. */
import { useRef, useState } from "react";
import { adminGet, adminSend } from "./adminApi";
import { ACTION_REGISTRY } from "../domain/guide";

const kinds = new Set(["official", "practical", "community", "historical", "julio"]);
const actions = new Set(["read", ...Object.keys(ACTION_REGISTRY)]);
const slugPattern = /^[a-z0-9][a-z0-9-]{0,98}[a-z0-9]$/;
const idPattern = /^append_[A-Za-z0-9_-]{12,72}$/;
type Kind = string;
type Fragment = {
  id: string; kind: Kind; headingEn: string | null; headingPt: string | null;
  textEn: string; textPt: string; sourceIdsJson: string;
  verifiedAtUtc: string | null; validUntil: string | null;
};
type DraftCallout = {kind:string; title:{en:string;pt:string};text:{en:string;pt:string}};
type DraftArticle = {
  slug: string; categoryId: string; titleEn: string; titlePt: string; summaryEn: string; summaryPt: string;
  summaryKind: Kind; actionId: string; keywords?: string; sourceIdsJson: string;
  aliases?:string[];related?:string|null;next?:string|null;callout?:DraftCallout|null;validUntil?:string|null;sourcePage?:0;
};
type Batch = {edition:string;articles:{article:DraftArticle;fragments:Fragment[]}[]};
type Block = {
  id?:string; sortOrder?:number; kind?:string; status?:string;
  heading?:{en:string;pt:string}; text:{en:string;pt:string}; sourceIds?:string[];
  verifiedAt?:string|null; validUntil?:string|null;
};
type CatalogArticle = {
  slug:string; categoryId?:string; category?:string; title:{en:string;pt:string}; summary:{en:string;pt:string};
  summaryKind:string; status:string; revision:number; action?:string; actionId?:string; keywords?:string|null;
  sourceIds:string[]; blocks:Block[];
  aliases?:string[];related?:string|null;next?:string|null;callout?:DraftCallout|null;validUntil?:string|null;sourcePage?:number;
};
export type DraftBatchCatalog = {
  edition:string; categories:{id:string}[]; sources:Record<string,{url:string}>; articles:CatalogArticle[];
};
type ArticleResponse = {article:{slug:string; revision:number; summaryStatus:string; categoryId:string; titleEn:string; titlePt:string;
  summaryEn:string;summaryPt:string;summaryKind:string;actionId:string;sourceIdsJson:string;keywords?:string|null;aliasesJson?:string;relatedSlug?:string|null;nextSlug?:string|null;
  calloutKind?:string|null;calloutTitleEn?:string|null;calloutTitlePt?:string|null;calloutTextEn?:string|null;calloutTextPt?:string|null;validUntil?:string|null;sourcePage?:number}};
type AppendResponse = {ok:boolean;revision:number;replayed:boolean;fragment:Fragment&{status:string;sortOrder:number;articleSlug:string;editionSlug:string}};
type Progress = {slug:string; status:"pending"|"creating"|"created"|"complete"|"stopped"; verifiedFragments:number; detail?:string};
type RecordLike = Record<string, unknown>;
const own = (o:object,k:string)=>Object.prototype.hasOwnProperty.call(o,k);
const invalid=(at:string,why:string):never=>{throw new Error(at+": "+why);};
function object(value:unknown,keys:string[],at:string):RecordLike {
  if(!value||typeof value!=="object"||Array.isArray(value))return invalid(at,"expected an object");
  const o=value as RecordLike;
  if(Object.keys(o).some(k=>!keys.includes(k)))return invalid(at,"unknown or prohibited field");
  return o;
}
function required(o:RecordLike,k:string,at:string,max=16000):string {
  const v=o[k]; if(typeof v!=="string"||!v.trim()||v.length>max)return invalid(at+"."+k,"missing, empty or too long");
  return v.trim();
}
function optionalText(o:RecordLike,k:string,at:string):string|null {
  if(o[k]==null)return null;
  return required(o,k,at);
}
function idsJson(o:RecordLike,k:string,at:string,cat:DraftBatchCatalog,official:boolean):string {
  if(o[k]!==undefined&&o.sourceIds!==undefined)return invalid(at,"provide sourceIds or sourceIdsJson, not both");
  if(o[k]===undefined&&o.sourceIds===undefined&&!official)return "[]";
  let ids:unknown=o.sourceIds;
  if(o[k]!==undefined){
    if(typeof o[k]!=="string")return invalid(at+"."+k,"expected JSON-encoded source IDs");
    try{ids=JSON.parse(o[k] as string);}catch{return invalid(at+"."+k,"invalid JSON");}
  }
  if(!Array.isArray(ids)||ids.length>50||ids.some(id=>typeof id!=="string"||!own(cat.sources,id))||
    new Set(ids).size!==ids.length||(official&&ids.length===0))return invalid(at+"."+k,"unknown, duplicate or missing official source");
  return JSON.stringify(ids);
}
function date(o:RecordLike,k:string,at:string):string|null {
  const v=o[k]; if(v==null)return null;
  if(typeof v!=="string"||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)return invalid(at+"."+k,"expected exact UTC ISO timestamp");
  if(k==="validUntil"&&Date.parse(v)<=Date.now())return invalid(at+"."+k,"must be in the future");
  return v;
}
/** Strictly normalise and preview; after generation IDs stay fixed for this preview. */
export function parseDraftBatch(raw:string,cat:DraftBatchCatalog,edition:string):Batch {
  if(new TextEncoder().encode(raw).length>300000)return invalid("Batch","maximum 300 KB");
  let parsed:unknown;try{parsed=JSON.parse(raw);}catch{return invalid("Batch","invalid JSON");}
  const root=object(parsed,["edition","articles"],"Batch");
  if(root.edition!==edition||cat.edition!==edition)return invalid("Edition","must match the selected edition");
  if(!Array.isArray(root.articles)||root.articles.length<1||root.articles.length>12)return invalid("Articles","expected 1–12 new articles");
  // Links may point to non-retired articles or forward references to new drafts in this batch.
  const targetSlugs=new Set(cat.articles.filter(a=>a.status!=="retired").map(a=>a.slug));
  for(const rawRow of root.articles){
    if(rawRow&&typeof rawRow==="object"&&"article" in rawRow&&rawRow.article&&typeof rawRow.article==="object"&&"slug" in rawRow.article&&typeof rawRow.article.slug==="string")targetSlugs.add(rawRow.article.slug.trim());
  }
  const usedSlugs=new Set(cat.articles.map(a=>a.slug));
  const usedIds=new Set(cat.articles.flatMap(a=>a.blocks.map(b=>b.id).filter((id):id is string=>typeof id==="string")));
  let total=0;
  const articles=root.articles.map((row,index)=>{
    const at="Article "+(index+1);
    const item=object(row,["article","fragments"],at);
    const a=object(item.article,["slug","categoryId","titleEn","titlePt","summaryEn","summaryPt","summaryKind","actionId","keywords","sourceIdsJson","sourceIds","aliases","aliasesJson","related","next","callout","validUntil","sourcePage"],at);
    const slug=required(a,"slug",at,100);if(!slugPattern.test(slug)||usedSlugs.has(slug))return invalid(at+".slug","invalid or already exists");
    usedSlugs.add(slug);
    const categoryId=required(a,"categoryId",at,100);if(!cat.categories.some(c=>c.id===categoryId))return invalid(at+".categoryId","not in selected edition");
    const summaryKind=required(a,"summaryKind",at,30);if(!kinds.has(summaryKind))return invalid(at+".summaryKind","unknown kind");
    const actionId=required(a,"actionId",at,30);if(!actions.has(actionId))return invalid(at+".actionId","unknown action");
    const article:DraftArticle={slug,categoryId,titleEn:required(a,"titleEn",at,1000),titlePt:required(a,"titlePt",at,1000),
      summaryEn:required(a,"summaryEn",at),summaryPt:required(a,"summaryPt",at),summaryKind,actionId,
      sourceIdsJson:idsJson(a,"sourceIdsJson",at,cat,summaryKind==="official")};
    if(a.keywords!==undefined)article.keywords=required(a,"keywords",at,4000);
    if(a.sourcePage!==undefined){
      if(a.sourcePage!==0)return invalid(at+".sourcePage","non-zero page is not supported by the existing create or CAS API; retain the original page hint in the editorial manifest and explicitly use 0 for cross-source articles");
      article.sourcePage=0;
    }
    if(a.validUntil!==undefined)article.validUntil=date(a,"validUntil",at);
    if(a.aliases!==undefined&&a.aliasesJson!==undefined)return invalid(at,"provide aliases or aliasesJson, not both");
    if(a.aliases!==undefined||a.aliasesJson!==undefined){
      let aliases:unknown=a.aliases;
      if(a.aliasesJson!==undefined){
        if(typeof a.aliasesJson!=="string")return invalid(at+".aliasesJson","expected JSON string");
        try{aliases=JSON.parse(a.aliasesJson);}catch{return invalid(at+".aliasesJson","invalid JSON");}
      }
      if(!Array.isArray(aliases)||aliases.length>50||aliases.some(v=>typeof v!=="string"||!v.trim()||v.length>300)||
        new Set(aliases).size!==aliases.length)return invalid(at+".aliases","expected unique non-empty aliases (max 50)");
      article.aliases=aliases;
    }
    for(const k of ["related","next"] as const){
      if(a[k]===undefined)continue;
      if(a[k]===null){article[k]=null;continue;}
      const target=required(a,k,at,100);
      if(!slugPattern.test(target)||target===slug||!targetSlugs.has(target))return invalid(at+"."+k,"must target another article in this edition or this batch");
      article[k]=target;
    }
    if(a.callout!==undefined){
      if(a.callout===null)article.callout=null;
      else {
        const c=object(a.callout,["kind","title","text"],at+".callout");
        const kind=required(c,"kind",at+".callout",30);
        if(!kinds.has(kind))return invalid(at+".callout.kind","unsupported by the CAS API; use an explicitly reviewed supported kind");
        const title=object(c.title,["en","pt"],at+".callout.title"),body=object(c.text,["en","pt"],at+".callout.text");
        article.callout={kind,title:{en:required(title,"en",at+".callout.title",1000),pt:required(title,"pt",at+".callout.title",1000)},
          text:{en:required(body,"en",at+".callout.text"),pt:required(body,"pt",at+".callout.text")}};
      }
    }
    if(!Array.isArray(item.fragments)||item.fragments.length<1||item.fragments.length>20)return invalid(at+".fragments","expected 1–20 fragments");
    total+=item.fragments.length;if(total>60)return invalid("Batch","maximum 60 fragments");
    const fragments=item.fragments.map((row,j):Fragment=>{
      const ft=at+" fragment "+(j+1);
      const f=object(row,["id","kind","headingEn","headingPt","textEn","textPt","sourceIdsJson","sourceIds","verifiedAtUtc","validUntil"],ft);
      const id=f.id===undefined?"append_"+crypto.randomUUID():required(f,"id",ft,80);
      if(!idPattern.test(id)||usedIds.has(id))return invalid(ft+".id","invalid or duplicate fragment ID");
      usedIds.add(id);
      const kind=required(f,"kind",ft,30);if(!kinds.has(kind))return invalid(ft+".kind","unknown kind");
      const headingEn=optionalText(f,"headingEn",ft),headingPt=optionalText(f,"headingPt",ft);
      if((headingEn===null)!==(headingPt===null))return invalid(ft,"provide both headings or neither");
      const fragment:Fragment={id,kind,headingEn,headingPt,textEn:required(f,"textEn",ft),textPt:required(f,"textPt",ft),
        sourceIdsJson:idsJson(f,"sourceIdsJson",ft,cat,kind==="official"),
        verifiedAtUtc:date(f,"verifiedAtUtc",ft),validUntil:date(f,"validUntil",ft)};
      if(new TextEncoder().encode(JSON.stringify(fragment)).length>48000)return invalid(ft,"fragment too large");
      return fragment;
    });
    return {article,fragments};
  });
  return {edition,articles};
}
function metadataPatch(a:DraftArticle):Record<string,unknown>{
  const patch:Record<string,unknown>={sourceIdsJson:a.sourceIdsJson};
  if(a.keywords!==undefined)patch.keywords=a.keywords;
  if(a.aliases!==undefined)patch.aliasesJson=JSON.stringify(a.aliases);
  if(a.related!==undefined)patch.relatedSlug=a.related;
  if(a.next!==undefined)patch.nextSlug=a.next;
  if(a.validUntil!==undefined)patch.validUntil=a.validUntil;
  if(a.callout!==undefined){
    patch.calloutKind=a.callout?.kind??null;
    patch.calloutTitleEn=a.callout?.title.en??"";
    patch.calloutTitlePt=a.callout?.title.pt??"";
    patch.calloutTextEn=a.callout?.text.en??"";
    patch.calloutTextPt=a.callout?.text.pt??"";
  }
  return patch;
}
function metadataMatches(actual:ArticleResponse["article"],patch:Record<string,unknown>):boolean{
  return Object.entries(patch).every(([k,v])=>(actual as unknown as Record<string,unknown>)[k]===v);
}
function sameArticle(a:ArticleResponse["article"],expected:DraftArticle,revision:number):boolean {
  return a?.slug===expected.slug&&a.revision===revision&&a.summaryStatus==="draft"&&a.categoryId===expected.categoryId&&
    a.titleEn===expected.titleEn&&a.titlePt===expected.titlePt&&a.summaryEn===expected.summaryEn&&
    a.summaryPt===expected.summaryPt&&a.summaryKind===expected.summaryKind&&a.actionId===expected.actionId;
}
function sameFragment(f:AppendResponse["fragment"],expected:Fragment,slug:string,edition:string,index:number):boolean {
  return f?.status==="review"&&f.articleSlug===slug&&f.editionSlug===edition&&f.sortOrder===index&&
    (Object.keys(expected) as (keyof Fragment)[]).every(k=>f[k]===expected[k]);
}
function catalogMatches(fresh:DraftBatchCatalog,a:DraftArticle,fragments:Fragment[],rev:number):boolean {
  const item=fresh.articles.find(x=>x.slug===a.slug);
  return !!item&&item.status==="draft"&&item.revision===rev&&(item.categoryId??item.category)===a.categoryId&&
    item.title.en===a.titleEn&&item.title.pt===a.titlePt&&item.summary.en===a.summaryEn&&item.summary.pt===a.summaryPt&&
    item.summaryKind===a.summaryKind&&(item.actionId??item.action)===a.actionId&&(item.keywords??"")===(a.keywords??"")&&
    JSON.stringify(item.sourceIds)===a.sourceIdsJson&&
    (a.aliases===undefined||JSON.stringify(item.aliases??[])===JSON.stringify(a.aliases))&&
    (a.related===undefined||(item.related??null)===a.related)&&
    (a.next===undefined||(item.next??null)===a.next)&&
    (a.validUntil===undefined||(item.validUntil??null)===a.validUntil)&&
    (a.sourcePage===undefined||item.sourcePage===a.sourcePage)&&
    (a.callout===undefined||JSON.stringify(item.callout??null)===JSON.stringify(a.callout))&&
    item.blocks.length===fragments.length&&
    fragments.every((f,i)=>{const b=item.blocks[i];return b.id===f.id&&b.sortOrder===i&&b.status==="review"&&
      b.kind===f.kind&&(b.heading?.en??null)===f.headingEn&&(b.heading?.pt??null)===f.headingPt&&
      b.text.en===f.textEn&&b.text.pt===f.textPt&&JSON.stringify(b.sourceIds??[])===f.sourceIdsJson&&
      (b.verifiedAt??null)===f.verifiedAtUtc&&(b.validUntil??null)===f.validUntil;});
}
export function GuideDraftBatchEditor({edition,catalog,onClose}:{edition:string;catalog:DraftBatchCatalog;onClose:()=>void}):JSX.Element {
  const [raw,setRaw]=useState("");
  const [preview,setPreview]=useState<Batch|null>(null);
  const [error,setError]=useState("");
  const [progress,setProgress]=useState<Progress[]>([]);
  const [running,setRunning]=useState(false);
  const [attempted,setAttempted]=useState(false);
  const inFlight=useRef(false);
  const endpoint="/guides/"+encodeURIComponent(edition);
  const read=()=>adminGet<DraftBatchCatalog>(endpoint);
  const inspect=()=>{setError("");try{setPreview(parseDraftBatch(raw,catalog,edition));}catch(e){setPreview(null);setError(e instanceof Error?e.message:"Invalid batch");}};
  const create=async()=>{
    if(!preview||attempted||inFlight.current)return;
    inFlight.current=true;setAttempted(true);setRunning(true);setError("");
    const rows:Progress[]=preview.articles.map(x=>({slug:x.article.slug,status:"pending",verifiedFragments:0}));
    const report=(index:number,patch:Partial<Progress>)=>{rows[index]={...rows[index],...patch};setProgress(rows.map(r=>({...r})));};
    setProgress(rows);
    let index=0;
    try {
      // Revalidate the entire frozen preview against a fresh registry before any write.
      const fresh=await read();
      const verified=parseDraftBatch(JSON.stringify(preview),fresh,edition);
      for(index=0;index<verified.articles.length;index++){
        const {article:a,fragments}=verified.articles[index];
        const path=endpoint+"/articles/"+encodeURIComponent(a.slug);
        report(index,{status:"creating",detail:"Creating new draft only"});
        const body={slug:a.slug,categoryId:a.categoryId,titleEn:a.titleEn,titlePt:a.titlePt,summaryEn:a.summaryEn,
          summaryPt:a.summaryPt,summaryKind:a.summaryKind,actionId:a.actionId};
        const created=await adminSend<ArticleResponse>(endpoint+"/articles","POST",body);
        if(!sameArticle(created.article,a,1)||created.article.sourceIdsJson!=="[]")throw Error("Create response did not confirm the new draft");
        report(index,{status:"created",detail:"Draft created; fragments not yet verified"});
        let revision=1;
        const metadata=metadataPatch(a);
        if(a.sourceIdsJson!=="[]"||Object.keys(metadata).length>1){
          const saved=await adminSend<ArticleResponse>(path,"PUT",{expectedRevision:revision,...metadata});
          if(!sameArticle(saved.article,a,revision+1)||!metadataMatches(saved.article,metadata))
            throw Error("Article metadata readback did not match");
          revision++;
        }
        for(let j=0;j<fragments.length;j++){
          const appended=await adminSend<AppendResponse>(path+"/fragments","POST",{...fragments[j],expectedRevision:revision});
          if(!appended.ok||appended.replayed||appended.revision!==revision+1||!sameFragment(appended.fragment,fragments[j],a.slug,edition,j))
            throw Error("Fragment readback did not match; no automatic retry");
          revision++;
          report(index,{verifiedFragments:j+1});
        }
        const reread=await read();
        if(reread.edition!==edition||!catalogMatches(reread,a,fragments,revision))throw Error("Final readback differs; review the draft manually");
        report(index,{status:"complete",detail:"Verified draft and review fragments; nothing published"});
      }
    } catch(err) {
      const message=err instanceof Error?err.message:"Request failed";
      if(index<rows.length)report(index,{status:"stopped",detail:"Stopped: "+message});
      setError("Batch stopped. Earlier writes may exist. Reload the catalogue and inspect any incomplete draft; never retry an existing slug. "+message);
    } finally{inFlight.current=false;setRunning(false);}
  };
  return <div role="dialog" aria-modal="true" aria-label="Import reviewed drafts" style={{position:"fixed",inset:0,background:"rgba(0,0,0,.65)",zIndex:1000,display:"grid",placeItems:"center"}}>
    <section style={{background:"var(--bg,#1a1a1a)",border:"1px solid var(--border)",borderRadius:12,padding:18,width:"min(92vw,840px)",maxHeight:"90vh",overflowY:"auto"}}>
      <h3>Import reviewed drafts — {edition}</h3>
      <p>Creates only new draft articles and review fragments. No approval or publication. Existing slugs, unknown sources and extra fields are rejected. Limit 12 articles / 60 fragments.</p>
      <label style={{display:"block"}}>Paste draft batch JSON
        <textarea value={raw} disabled={running||attempted} onChange={e=>{setRaw(e.target.value);setPreview(null);setError("");}} rows={9} style={{display:"block",width:"100%",boxSizing:"border-box"}} placeholder='{"edition":"selected-edition","articles":[{"article":{...},"fragments":[...]}]}'/>
      </label>
      <button className="btn btn-sm" disabled={!raw.trim()||running||attempted} onClick={inspect}>Validate and preview</button>
      {preview&&<>
        <p>Review every title, summary, fragment, source and date before creating.</p>
        <pre aria-label="Exact draft preview" style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:320,overflowY:"auto"}}>{JSON.stringify(preview,null,2)}</pre>
        <details><summary>Source URLs in this batch</summary>{[...new Set(preview.articles.flatMap(x=>[...JSON.parse(x.article.sourceIdsJson),...x.fragments.flatMap(f=>JSON.parse(f.sourceIdsJson))] as string[]))].map(id=><p key={id}>{id}: {catalog.sources[id]?.url}</p>)}</details>
        <button className="btn btn-sm" disabled={running||attempted} onClick={()=>void create()}>Create reviewed drafts</button>
      </>}
      {error&&<p role="alert">{error}</p>}
      {progress.length>0&&<ul aria-label="Draft batch progress">{progress.map(p=><li key={p.slug}>{p.slug}: {p.status}; {p.verifiedFragments} fragments verified. {p.detail}</li>)}</ul>}
      <button className="btn btn-ghost btn-sm" disabled={running} onClick={onClose}>{attempted?"Close and refresh catalogue":"Cancel"}</button>
    </section>
  </div>;
}
