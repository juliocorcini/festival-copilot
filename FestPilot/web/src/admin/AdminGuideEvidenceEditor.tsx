import { useRef, useState } from "react";
import { AdminAuthError, AdminError, adminGet, adminSend } from "./adminApi";

type EvidenceInput = {
  id: string;
  url: string;
  titleEn: string | null;
  titlePt: string | null;
  publisher: string | null;
  checkedAtUtc: string | null;
  validUntil: string | null;
};
type EvidenceResponse = { evidence: EvidenceInput & { editionSlug: string }; replay?: boolean };
type SourceCatalog = { edition: string; revision: number; sources: Record<string,{url:string}> };
type Form = Record<keyof EvidenceInput,string>;
const blank: Form = { id:"", url:"", titleEn:"", titlePt:"", publisher:"", checkedAtUtc:"", validUntil:"" };
const fields = [
  ["id","Source ID"], ["url","HTTPS source URL"], ["titleEn","Title (EN)"],
  ["titlePt","Title (PT)"], ["publisher","Publisher"], ["checkedAtUtc","Checked at (UTC ISO)"],
  ["validUntil","Valid until (UTC ISO)"],
] as const;

function normalizeForm(form:Form):EvidenceInput {
  return { id:form.id.trim(), url:form.url.trim(), titleEn:form.titleEn.trim()||null,
    titlePt:form.titlePt.trim()||null, publisher:form.publisher.trim()||null,
    checkedAtUtc:form.checkedAtUtc.trim()||null, validUntil:form.validUntil.trim()||null };
}

function validationError(input:EvidenceInput):string|null {
  if(!/^s\d{3,5}$/.test(input.id)) return "Source ID must be s followed by 3–5 digits.";
  try {
    const url=new URL(input.url);
    if(url.protocol!=="https:"||url.hostname.length<3||url.username||url.password||input.url.length>2048) throw new Error();
  } catch { return "Provide a public HTTPS URL, up to 2048 characters, without embedded credentials."; }
  if((input.titleEn?.length??0)>500||(input.titlePt?.length??0)>500||(input.publisher?.length??0)>200)
    return "Titles may have up to 500 characters; publisher up to 200.";
  for(const date of [input.checkedAtUtc,input.validUntil]) {
    if(date!==null&&(!Number.isFinite(Date.parse(date))||new Date(date).toISOString()!==date))
      return "Use a UTC ISO timestamp such as 2026-12-26T00:00:00.000Z, or leave the field blank.";
  }
  return null;
}

/** Explicit INSERT-only evidence addition. The selected edition is fixed for
 * this mounted form. A preview is required; retries preserve the same payload.
 * Never modifies articles, replaces evidence or automatically publishes.
 */
export function AdminGuideEvidenceEditor({editionSlug,sources,onReadback}:{
  editionSlug:string;sources:Record<string,{url:string}>;onReadback:(readback:SourceCatalog)=>void;
}):JSX.Element {
  const [open,setOpen]=useState(false);
  const [form,setForm]=useState<Form>(blank);
  const [preview,setPreview]=useState<EvidenceInput|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const inFlight=useRef(false);
  const requestPath=`/guides/${encodeURIComponent(editionSlug)}`;
  const review=()=>{
    const input=normalizeForm(form);
    const invalid=validationError(input);
    setMessage("");setError(invalid??"");setPreview(invalid?null:input);
  };
  const submit=async()=>{
    if(!preview||inFlight.current)return;
    inFlight.current=true;setBusy(true);setError("");setMessage("");
    try {
      const result=await adminSend<EvidenceResponse>(requestPath+"/evidence","POST",preview);
      // Check all persisted fields echoed by the API, not just a success code.
      if(!result.evidence||result.evidence.editionSlug!==editionSlug||
          Object.keys(preview).some(key=>result.evidence[key as keyof EvidenceInput]!==preview[key as keyof EvidenceInput]))
        throw new Error("API response does not match the reviewed source; do not change the ID. Refresh and retry the same source.");
      // Independently verify accepted ID+URL in the admin catalog.
      const readback=await adminGet<SourceCatalog>(requestPath);
      if(readback.edition!==editionSlug||readback.sources?.[preview.id]?.url!==preview.url)
        throw new Error("Source accepted, but catalog readback did not match. Refresh and retry this exact source; do not create a second ID.");
      setMessage(`${result.replay?"Already present (identical replay)":"Source added"}: ${preview.id} in ${editionSlug}. Catalog readback confirmed. No article published.`);
      setForm(blank);setPreview(null);onReadback(readback);
    } catch(err:unknown) {
      if(err instanceof AdminAuthError) setError("Unauthorized. Sign in to admin again; the reviewed source was not confirmed.");
      else if(err instanceof AdminError&&err.status===409) setError("This ID already exists with different content in this edition. Nothing was overwritten. Check existing source and choose a genuinely new ID if appropriate.");
      else if(err instanceof AdminError&&err.status===0) setError("Connection failed. Result unconfirmed; retry the exact reviewed source to avoid duplicates.");
      else setError(err instanceof Error?err.message:"Source not confirmed.");
    } finally {inFlight.current=false;setBusy(false);}
  };
  return <section aria-label="Guide evidence" style={{border:"1px solid var(--border)",borderRadius:8,padding:12,marginBottom:12}}>
    <button className="btn btn-ghost btn-sm" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>Sources ({Object.keys(sources).length}) · Add evidence</button>
    {open&&<div>
      <p style={{fontSize:12,overflowWrap:"anywhere"}}>Selected edition: <strong>{editionSlug}</strong>. Adding a source does not edit or publish articles. Existing sources are never overwritten.</p>
      <details><summary>Existing sources</summary>
        <ul style={{maxHeight:180,overflow:"auto",fontSize:12}}>
          {Object.entries(sources).map(([id,source])=><li key={id} style={{overflowWrap:"anywhere"}}>{id} · {source.url}</li>)}
        </ul>
      </details>
      <div style={{display:"grid",gap:8,margin:"12px 0"}}>
        {fields.map(([key,label])=><label key={key} style={{display:"block",fontSize:12}}>
          {label}
          <input style={{display:"block",width:"100%",boxSizing:"border-box"}} value={form[key]} disabled={busy}
            type={key==="url"?"url":"text"} maxLength={key==="url"?2048:key==="publisher"?200:key==="id"?6:key==="titleEn"||key==="titlePt"?500:35}
            placeholder={key==="id"?"s123":key==="checkedAtUtc"||key==="validUntil"?"2026-12-26T00:00:00.000Z":undefined}
            onChange={e=>{setForm({...form,[key]:e.target.value});setPreview(null);setError("");setMessage("");}}/>
        </label>)}
      </div>
      <button className="btn btn-ghost btn-sm" disabled={busy} onClick={review}>Review source</button>
      {preview&&<div style={{marginTop:12,border:"1px solid var(--border)",borderRadius:6,padding:8,overflowWrap:"anywhere"}}>
        <h4 style={{margin:"0 0 6px"}}>Confirm evidence for {editionSlug}</h4>
        <dl style={{fontSize:12}}>
        {fields.map(([key,label])=><div key={key}><dt style={{fontWeight:600}}>{label}</dt><dd style={{margin:"0 0 5px"}}>{preview[key]??"—"}</dd></div>)}
        </dl>
        {sources[preview.id]&&<p style={{fontSize:12}}>This ID is already listed. The server permits only an identical replay, not replacement.</p>}
        <button className="btn btn-sm" disabled={busy} onClick={()=>void submit()}>{busy?"Adding source…":"Add reviewed source"}</button>
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={()=>setPreview(null)}>Cancel preview</button>
      </div>}
    </div>}
    {message&&<p role="status">{message}</p>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
