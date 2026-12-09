import { lessons } from "./lesson-bank.js";

const $ = id => document.getElementById(id);
const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const action = (text, fn, cls) => {
  const button = el("button", text, cls);
  button.type = "button";
  button.addEventListener("click", fn);
  return button;
};
const lessonIds = lessons.map(l => l.id);
const saved = () => {
  try { return new Set(JSON.parse(localStorage.getItem("decision-atelier.tried") || "[]").filter(id => lessonIds.includes(id))); }
  catch { return new Set(); }
};
const tried = saved();
const url = new URL(window.location.href);
let current = Math.max(0, lessonIds.indexOf(url.searchParams.get("lesson")));
let example = 0, custom = null, workshop = null, customTour = false;

function nav() {
  const root = $("lessons");
  root.replaceChildren();
  lessons.forEach((l, i) => {
    if ([0,4,9].includes(i)) root.append(el("span", ({0:"01 / PRIMITIVES",4:"02 / COMPOSITION",9:"03 / ECONOMICS"})[i], "section-tag"));
    const button = action(null, () => select(i, true));
    if (i === current) button.setAttribute("aria-current", "step");
    button.append(el("span", tried.has(l.id) ? "✓" : String(i + 1).padStart(2, "0"), "idx"), document.createTextNode(l.title));
    root.append(button);
  });
  $("progress").max = lessons.length;
  $("progress").value = tried.size;
  $("progress-text").textContent = tried.size + " of " + lessons.length + " tried";
}

function select(i, focus = false) {
  current = i; example = customTour ? lessons[i].cases.length : 0;
  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.set("lesson", lessons[i].id);
  history.replaceState(null, "", nextUrl.pathname + nextUrl.search + nextUrl.hash);
  draw();
  if (focus) $("lesson-title").focus({preventScroll:true});
}

function draw() {
  nav();
  const l = lessons[current];
  const extra = custom?.cases.find(c => c.lesson === l.id);
  const list = extra ? [...l.cases, extra] : l.cases;
  const c = list[example];
  const generated = c === extra;
  $("kicker").textContent = l.kicker;
  $("lesson-title").textContent = l.title;
  $("summary").textContent = l.summary;
  $("source").href = l.source;
  $("mode").textContent = generated ? "CUSTOM · SIMULATED" : "FIXTURE · FREE";
  $("mode").classList.toggle("advanced", generated);
  $("examples").replaceChildren(...list.map((x, i) => {
    const button = action(x === extra ? "Custom: " + custom.title : x.title, () => {
      example = i;
      customTour = x === extra;
      draw();
      $("examples").children[i].focus();
    });
    button.setAttribute("aria-pressed", String(i === example));
    return button;
  }));
  $("case-title").textContent = c.title;
  $("state").textContent = c.state;
  $("question").textContent = c.question;
  $("choice-hint").textContent = "Pick an answer to reveal the trace.";
  $("feedback").hidden = true;
  $("trace").hidden = true;
  $("choices").replaceChildren(...c.choices.map((v, i) => action(v, () => reveal(l.id, c, i, generated))));
  $("next").textContent = current + 1 < lessons.length ? "Next lesson →" : "Back to the start ↺";
}

function reveal(id, c, selected, generated) {
  const ok = selected === c.answer;
  if (!generated) {
    tried.add(id);
    try { localStorage.setItem("decision-atelier.tried", JSON.stringify([...tried])); } catch {}
    nav();
  }
  for (const [i, button] of [...$("choices").children].entries()) {
    button.setAttribute("aria-pressed", String(i === selected));
    if (i === c.answer) button.dataset.result = "correct";
    else if (i === selected) button.dataset.result = "incorrect";
    else delete button.dataset.result;
  }
  $("choice-hint").textContent = "The fixture’s intended answer is highlighted.";
  const feedback = $("feedback");
  feedback.classList.toggle("wrong", !ok);
  feedback.replaceChildren(el("strong", ok ? "You got it." : "Look at the distinction."), el("p", c.explanation));
  feedback.hidden = false;
  $("trace").hidden = false;
  const v = $("visual"), diagram = el("div", null, "diagram");
  const nodes = c.nodes ?? c.visual?.nodes ?? [
    {label:"01 · SOURCE", value:c.state},
    {label:"02 · QUESTION", value:c.question},
    {label:"03 · GENERATED ANSWER KEY", value:c.choices[c.answer], note:"Illustrative; not independently validated."}
  ];
  for (const {label,value,note} of nodes) {
    const card = el("div", null, "node");
    card.append(el("b", label),el("span", value));
    if (note) card.append(el("small", note));
    diagram.append(card);
  }
  v.replaceChildren(diagram);
  if (["noul","gate","route","guardrail"].includes(id)) threshold(v,id,c.signal ?? c.visual?.signal,generated);
  if (["fanout","cost"].includes(id)) timeline(v,id,c.timings ?? c.visual?.timings,generated);
  if (id === "box") box(v,c);
  if (id === "score") weights(v);
  if (id === "choice") closedSet(v);
  if (id === "jagged") scanner(v);
}

function experiment(v, title, detail) {
  const panel = el("section",null,"experiment");
  panel.append(el("p",title,"eyebrow"),el("p",detail,"lab-note"));
  v.append(panel);
  return panel;
}
function valueSlider(panel, label, min, max, start, step) {
  const wrap = el("label",label);
  const range = el("input");
  range.type="range"; range.min=min; range.max=max; range.value=start; range.step=step;
  wrap.append(range);panel.append(wrap);
  return range;
}
function threshold(v,id,input,generated) {
  const noul = id === "noul";
  const signal = typeof input === "number" && input>=0 && input<=1 ? input : .72;
  const title = noul ? "Move a policy threshold, not the probability" : "Move a policy threshold, not the model output";
  const label = noul ? "Fixture P(yes)" : id === "guardrail" ? "Fixture risk signal" : "Fixture confidence";
  const p = experiment(v,title,(generated?"Illustrative sandbox. ":"") + label + " = " + signal.toFixed(2) + ". This is a frozen teaching value, not a new call.");
  const range = valueSlider(p,"Threshold",0.5,0.99,0.8,0.01);
  const output=el("p",null,"readout"); output.setAttribute("aria-live","polite");p.append(output);
  const update = () => {
    const threshold=Number(range.value), above=signal>=threshold;
    const outcome = id === "guardrail" ? (above?"Stop and review":"Pass this signal to remaining checks") : noul ? (above?"Accept YES":"Do not accept YES; that is not proof of NO") : (above?"Accept this lane":"Send to review");
    output.textContent="τ "+threshold.toFixed(2)+" → "+outcome;
  };
  range.addEventListener("input",update);update();
}
function timeline(v,id,values,generated) {
  const t=Array.isArray(values)&&values.length===3&&values.every(x=>Number.isFinite(x)&&x>0)?values:[120,160,95];
  const p=experiment(v,id==="cost"?"Pay for the shared state once":"Two executions of the same three questions",
    (generated?"Illustrative sandbox. ":"")+"Simulated timings, no network overhead. Only independent same-state questions can run together.");
  const stateSize=valueSlider(p,"Shared source tokens",0,2000,400,20);
  const qSize=valueSlider(p,"Tokens per question",5,150,25,5);
  const parallel=el("input");parallel.type="checkbox";parallel.checked=true;
  const wrap=el("label"," Share one request (parallel)");wrap.prepend(parallel);p.append(wrap);
  const chart=el("div",null,"timeline");chart.setAttribute("aria-hidden","true");
  const bars=t.map(()=>{const track=el("div",null,"track"),bar=el("span");track.append(bar);chart.append(track);return bar;});
  const output=el("p",null,"readout");output.setAttribute("aria-live","polite");p.append(chart,output);
  const update=()=>{
    const sequential=t.reduce((s,n)=>s+n,0), slowest=Math.max(...t);
    let offset=0;
    bars.forEach((bar,i)=>{
      const scale=parallel.checked?slowest:sequential;
      bar.style.width=100*t[i]/scale+"%";
      bar.style.left=(parallel.checked?0:100*offset/scale)+"%";offset+=t[i];
    });
    const s=Number(stateSize.value),q=Number(qSize.value),tokens=(parallel.checked?s:3*s)+3*q;
    output.textContent=(parallel.checked?slowest:sequential)+" ms toy wall time · "+tokens.toLocaleString()+" input tokens ("+s+" state, "+q+"/question)";
  };
  [parallel,stateSize,qSize].forEach(x=>x.addEventListener("input",update));update();
}
function box(v,c) {
  const ca=c.box ?? c.visual?.box ?? {top:.48,bottom:.65,left:.54,right:.88};
  const label=c.boxTarget ?? c.visual?.box_target ?? "SAMPLE TARGET";
  const p=experiment(v,"Localize, don’t describe","This is an original mock document. In Jev 1.14, Box is an experimental direct-TypeSafe feature; this visual is not an OpenRouter live call.");
  const paper=el("div",null,"box-paper"), target=el("span",label,"box-target"), marker=el("span",null,"box-marker");
  paper.setAttribute("aria-label","Mock document with a labeled target");paper.setAttribute("role","img");
  for (const x of [target,marker]) {
    x.style.top=100*ca.top+"%";x.style.left=100*ca.left+"%";
    x.style.height=100*(ca.bottom-ca.top)+"%";x.style.width=100*(ca.right-ca.left)+"%";
  }
  paper.append(target,marker);
  const toggle=el("input");toggle.type="checkbox";toggle.checked=true;
  const labelNode=el("label"," Trace normalized coordinates");labelNode.prepend(toggle);
  const output=el("p",null,"readout");output.setAttribute("aria-live","polite");
  function update(){
    marker.hidden=!toggle.checked;
    output.textContent=toggle.checked ? Object.entries(ca).map(([k,val])=>k+" "+Number(val).toFixed(2)).join(" · ") : "Overlay off. The mock source has not changed.";
  }
  toggle.addEventListener("change",update);p.append(paper,labelNode,output);update();
}
function weights(v) {
  const p=experiment(v,"Composite scores are policy","Generic sandbox. Impact and urgency stay fixed. Change their weights in code, not in the question.");
  const w=valueSlider(p,"Weight on impact",0,100,65,5);
  const output=el("p",null,"readout");output.setAttribute("aria-live","polite");p.append(output);
  const update=()=>{
    const x=Number(w.value)/100;
    output.textContent="Impact 4/5 × "+x.toFixed(2)+" + urgency 2/5 × "+(1-x).toFixed(2)+" = "+(4*x+2*(1-x)).toFixed(2);
  };
  w.addEventListener("input",update);update();
}
function closedSet(v) {
  const p=experiment(v,"Give the forced choice a veto","Generic sandbox. Our tiny queue has only Billing or Delivery, but this note is about a job application.");
  const toggle=el("input");toggle.type="checkbox";
  const label=el("label"," Apply a companion Noul: Does any option fit?");label.prepend(toggle);
  const output=el("p",null,"readout");output.setAttribute("aria-live","polite");p.append(label,output);
  const update=()=>{output.textContent=toggle.checked?"Choice: Billing · fit: no → leave unassigned":"Choice: Billing → misleading assignment, even if the label is well-formed";};
  toggle.addEventListener("change",update);update();
}
function scanner(v) {
  const p=experiment(v,"Separate a judgment from a calculation","Generic sandbox: the invoice lists 12, 13, and 7 credits, and asks to pay on Friday.");
  const swap=el("input");swap.type="checkbox";
  const label=el("label"," Split the work");label.prepend(swap);
  const output=el("p",null,"readout");output.setAttribute("aria-live","polite");p.append(label,output);
  const update=()=>{output.textContent=swap.checked?"Model: does it contain a payment request? YES · Code: add line amounts = 32":"One broad question conflates intent, arithmetic and deadline handling.";};
  swap.addEventListener("change",update);update();
}

$("next").addEventListener("click", () => select((current+1)%lessons.length,true));
draw();
const builderStatus=$("builder-status");
const button=$("generate");
async function checkBuilder(){
  try {
    const r=await fetch("/api/lesson-builder/status",{cache:"no-store"});
    if(!r.ok)throw Error();
    workshop=await r.json();
    button.disabled=!workshop.enabled;
    $("access").hidden=!workshop.requires_access_token;
    $("token").required=Boolean(workshop.requires_access_token);
    builderStatus.textContent=workshop.enabled ? "Destination: OpenAI · "+workshop.model+" · one bounded request; provider rates apply." : (workshop.reason || "Not enabled. The free lessons still work.");
  } catch {builderStatus.textContent="Workshop unavailable. The free lessons still work.";}
}
checkBuilder();
$("custom-form").addEventListener("submit",async e=>{
  e.preventDefault();
  if (!workshop?.enabled || button.disabled || !$("consent").checked) return;
  const headers={"Content-Type":"application/json"};
  if (workshop.requires_access_token) headers.Authorization="Bearer "+$("token").value;
  const useCase=$("use-case").value.trim();
  if (useCase.length<12) {builderStatus.textContent="Describe your fictional workflow in at least 12 characters.";return;}
  button.disabled=true;
  $("token").value="";
  $("consent").checked=false;
  builderStatus.textContent="Building your pack…";
  try {
    const response=await fetch("/api/lesson-builder/generate",{method:"POST",headers,
      body:JSON.stringify({use_case:useCase,confirm_paid:true})});
    if(!response.ok){
      const err=await response.json().catch(()=>null);
      throw Error(typeof err?.detail==="string"?err.detail:"Could not generate a pack (HTTP "+response.status+").");
    }
    const pack=await response.json();
    if (!pack || typeof pack.title!=="string" || !Array.isArray(pack.cases) || pack.cases.length!==lessons.length ||
       !lessonIds.every(id=>pack.cases.some(c=>c.lesson===id && Array.isArray(c.choices)&&c.choices.length===3 && Number.isInteger(c.answer)&&c.answer>=0&&c.answer<3))) throw Error("The response was not a playable lesson pack.");
    custom=pack;customTour=true;
    builderStatus.replaceChildren(document.createTextNode("Pack ready: "+pack.title+". "),
      action("Open first example",()=>select(0,true),"button subtle"));
    select(0,true);
  } catch(err) {builderStatus.textContent=err.message || "Workshop call failed.";}
  finally {button.disabled=false;}
});
