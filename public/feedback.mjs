// Console and mnote share a draft editor. Only explicit navigation leaves this page.
const $ = id => document.getElementById(id);
const utf8 = s => new TextEncoder().encode(s);
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,"0")).join("");
const sha = bytes => crypto.subtle.digest("SHA-256",bytes);
const canonical = obj => JSON.stringify(obj, (_, v) =>
  v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
const actions = new Map([["recheck","提交此版复检"],["resume_held_result","仅续交原报告"],
                         ["reconcile_publication","仅对账并归档原操作"]]);
const isHash = s => typeof s==="string" && /^[a-f0-9]{64}$/.test(s);
const status = msg => { $("status").textContent=msg; };
const secure = location.protocol==="https:" && isSecureContext && window.top===window && !!window.PublicKeyCredential;
let ticket, pending=false, seq=0;
if(/^#[0-9a-f]{24}$/.test(location.hash)) $("observation").value=location.hash.slice(1);
$("browser").hidden=!secure;
const inConsole=location.pathname==="/static/feedback.html";
$("address").hidden=inConsole;
$("open-flow").onclick=()=>{
  try {
    const site=new URL(inConsole ? location.origin : $("console").value.trim());
    const host=site.hostname;
    const internal=/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(host)
        && /^(\d+\.){3}\d+$/.test(host);
    if(!/^https?:$/.test(site.protocol) || site.username || site.password ||
       site.pathname!=="/" || site.search || site.hash ||
       (!inConsole && !internal && !host.endsWith(".ts.net") && !host.endsWith(".local") &&
         !/^[a-z0-9-]+$/.test(host))) throw Error();
    const url=new URL("/flow-review/",site.origin);
    const id=$("observation").value;
    if(id && !/^[a-f0-9]{24}$/.test(id)) throw Error();
    if(id) url.searchParams.set("observation",id);
    window.open(url.href,"_blank","noopener,noreferrer");
  } catch {
    status("请核对 Console 的内网地址与观察编号。地址只需协议、主机和端口。");
  }
};
function download(name, data) {
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}));
  a.download=name+".json";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function note(){
  const v=$("note").value.trim();
  return v && utf8(v).length<=4000 ? v : "";
}
function update(){
  $("sign").disabled=!secure || !ticket || pending || !note() || !$("agree").checked || !isHash($("pin").value);
}
function reset(){
  $("agree").checked=false;
  update();
}
let review, reviewSeq=0;
$("review").onchange=async ()=>{
  const turn=++reviewSeq;
  const file=$("review").files[0];
  review=null;
  $("context").textContent="";
  $("observation").readOnly=false;
  $("draft").disabled=!!file;
  if(!file) return;
  try {
    if(file.size>32768) throw Error();
    const t=JSON.parse(await file.text());
    if(turn!==reviewSeq) return;
    if(t.kind!=="local-review" || t.v!==1 || !actions.has(t.action)
       || ![t.case,t.root,t.basis,t.authority].every(isHash)
       || !Number.isSafeInteger(t.round) || t.round<1
       || !Number.isSafeInteger(t.expires) || t.expires*1000<=Date.now()
       || !/^[a-f0-9]{24}$/.test(t.observation)
       || ($("observation").value && $("observation").value!==t.observation)) throw Error();
    review={case:t.case,round:t.round,root:t.root,basis:t.basis,authority:t.authority,action:t.action};
    $("context").textContent=actions.get(t.action)+" · 第 "+t.round+" 轮\n事项 "+t.case+"\n依据 "+t.basis;
    $("observation").value=t.observation;
    $("observation").readOnly=true;
    $("draft").disabled=false;
    status("待本机核验，本页没有执行权限。");
  } catch {
    if(turn===reviewSeq) status("核对单无效、已过期或与观察编号不符。");
  }
};
$("draft").onclick=()=>{
  const observation=$("observation").value;
  if(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(note().replaceAll("\n",""))) return status("意见包含不可见控制字符，请清理后重试。");
  if(observation && !/^[a-f0-9]{24}$/.test(observation)) return status("请核对观察编号。");
  if(!note()) return status("请填写不超过 4000 字节的反馈。");
  download("feedback-draft",{kind:"feedback-draft",observation,feedback:note(),...(review?{review}:{})});
  status("已保存反馈草稿。请交给本机操作端核对，当前尚未授权执行。");
};
$("ticket").onchange=async ()=>{
  const turn=++seq;
  ticket=null;
  $("summary").textContent="";
  $("pin").value="";
  reset();
  try {
    const file=$("ticket").files[0];
    if(!file || file.size>8192) throw Error();
    const t=JSON.parse(await file.text());
    if(turn!==seq) return;
    const f=t.fields;
    if(t.kind!=="feedback-ticket" || t.v!==1 || !actions.has(f.action) || !isHash(f.case)
       || !isHash(f.basis) || !isHash(f.root) || !Number.isSafeInteger(f.round) || f.round<1
       || !Number.isSafeInteger(f.expires) || f.expires*1000<=Date.now()
       || !/^(?:[0-9a-f]{2})+$/.test(t.device.credential) || !/^[\x20-\x7e]+$/.test(canonical(t))) throw Error();
    $("summary").textContent=["",actions.get(f.action)+" · 第 "+f.round+" 轮","事项 "+f.case,
      "依据 "+f.basis,"到期 "+new Date(f.expires*1000).toLocaleString()].join("\n");
    if(!secure || t.device.origin!==location.origin) return status("此站点未获该设备授权，仅可保存草稿。");
    ticket=t;
    status("请与独立来源核对版本和动作。");
  } catch { if(turn===seq) status("确认单无效、已过期或不支持该动作。"); }
};
$("agree").onchange=update;
for(const id of ["note","pin","observation"]) $(id).oninput=reset;
$("sign").onclick=async ()=>{
  if($("sign").disabled) return;
  pending=true;
  update();
  const t=ticket, feedback=note(), raw=canonical(t);
  try {
    if(hex(await sha(utf8(raw)))!==$("pin").value || t.fields.expires*1000<=Date.now())
      return status("确认单摘要不符或已过期，请重新核对。");
    const challenge=await sha(utf8("wave-feedback-v1\0"+raw+"\0"+feedback));
    const id=Uint8Array.from(t.device.credential.match(/../g), h=>parseInt(h,16));
    const c=await navigator.credentials.get({publicKey:{challenge,rpId:location.hostname,
      allowCredentials:[{type:"public-key",id}],userVerification:"required",timeout:60000}});
    if(ticket!==t || feedback!==note() || !$("agree").checked || t.fields.expires*1000<=Date.now()) throw Error();
    download("wave-confirmation",{...t.fields,ticket:t,feedback,credential:hex(c.rawId),
      client:hex(c.response.clientDataJSON),authenticator:hex(c.response.authenticatorData),
      signature:hex(c.response.signature)});
    status("已导出签名文件。尚未提交，请交给写入端核验。");
  } catch { status("未完成确认，没有提交决定。"); }
  finally { pending=false; reset(); }
};
