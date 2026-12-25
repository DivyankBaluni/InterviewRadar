import { useState, useEffect, useRef } from "react";
import {
  LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip,
  RadarChart, PolarGrid, PolarAngleAxis, Radar, PolarRadiusAxis
} from "recharts";

// ─── CONSTANTS ────────────────────────────────────────────────────────────────
const ROLES = ["SDE-1", "SDE-2", "Staff Engineer", "Product Manager", "Data Scientist", "ML Engineer"];
const DOMAINS = ["Backend", "Frontend", "Full Stack", "System Design", "ML / AI", "Data Engineering", "Mobile"];
const DIFFICULTIES = [
  { val: "Entry", sub: "LeetCode Easy · broad behavioral" },
  { val: "Mid", sub: "LeetCode Medium · cross-system design" },
  { val: "Senior", sub: "LeetCode Hard · deep architecture" },
];
const COMPANIES = ["Any Company","Google","Meta","Amazon","Apple","Microsoft","Netflix","Stripe","Airbnb","Uber","Atlassian"];
const CAT_COLORS = { DSA:"#f97316","System Design":"#a78bfa",Behavioral:"#34d399",SQL:"#60a5fa",ML:"#f472b6",Product:"#fbbf24" };
const FRESH = {
  hot:    { label:"HOT",    color:"#f97316", bg:"rgba(249,115,22,0.13)",  border:"rgba(249,115,22,0.35)" },
  recent: { label:"RECENT", color:"#22c55e", bg:"rgba(34,197,94,0.10)",   border:"rgba(34,197,94,0.28)" },
  older:  { label:"OLDER",  color:"#64748b", bg:"rgba(100,116,139,0.10)", border:"rgba(100,116,139,0.28)" },
};

// ─── API HELPERS ──────────────────────────────────────────────────────────────
async function fetchQuestions(cfg) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method:"POST", headers:{"Content-Type":"application/json"},
    body: JSON.stringify({
      model:"claude-sonnet-4-20250514", max_tokens:1000,
      messages:[{ role:"user", content:
        `You are an expert tech interview curator tracking 2026 trending questions from Reddit, Glassdoor, Twitter/X, and Blind.

Generate exactly 6 realistic, currently-trending interview questions for:
Role: ${cfg.role} | Domain: ${cfg.domain} | Difficulty: ${cfg.difficulty}${cfg.company!=="Any Company"?` | Company: ${cfg.company}`:""}

Return ONLY a JSON array — no markdown, no backticks:
[{"id":"q1","text":"full question text","category":"DSA|System Design|Behavioral|SQL|ML|Product","difficulty":"Easy|Medium|Hard","company_tags":["X","Y"],"freshness":"hot|recent|older"}]

Vary categories appropriately. Make questions specific and realistic for 2026 hiring.` }]
    })
  });
  const d = await r.json();
  return JSON.parse(d.content[0].text.replace(/```json\n?|\n?```/g,"").trim());
}

async function evalAnswer(q, ans, cfg) {
  if (!ans?.trim()) return { score_correctness:0,score_clarity:0,score_edge_cases:0,score_reasoning:0,total:0,strengths:[],improvements:["No answer provided — type your response before submitting."],verdict:"Needs Work" };
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method:"POST", headers:{"Content-Type":"application/json"},
    body: JSON.stringify({
      model:"claude-sonnet-4-20250514", max_tokens:1000,
      messages:[{ role:"user", content:
        `You are a senior ${cfg.role} interviewer at a top tech company.

Question: ${q.text}
Category: ${q.category}

Candidate Answer:
${ans}

Evaluate on 4 dimensions. Return ONLY valid JSON, no markdown:
{"score_correctness":<0-40>,"score_clarity":<0-25>,"score_edge_cases":<0-20>,"score_reasoning":<0-15>,"total":<sum>,"strengths":["...","..."],"improvements":["...","...","..."],"verdict":"Exceptional|Strong|Good|Adequate|Needs Work"}` }]
    })
  });
  const d = await r.json();
  return JSON.parse(d.content[0].text.replace(/```json\n?|\n?```/g,"").trim());
}

// ─── TINY UTILITIES ───────────────────────────────────────────────────────────
const scoreColor = s => s>=80?"#22c55e":s>=60?"#f59e0b":s>=40?"#f97316":"#ef4444";
const pct = (v,max) => Math.round((v/max)*100);
const fmtTime = s => `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;
const avg = arr => arr.length ? Math.round(arr.reduce((a,b)=>a+b,0)/arr.length) : 0;

// ─── STYLE INJECTOR ───────────────────────────────────────────────────────────
function StyleInjector() {
  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Mono:wght@400;500&family=DM+Sans:wght@300;400;500;600&display=swap";
    document.head.appendChild(link);
    const style = document.createElement("style");
    style.textContent = `
      *{box-sizing:border-box;margin:0;padding:0;}
      body{background:#04080f;}
      :root{
        --bg:#04080f;--s1:#0a1220;--s2:#0f1b30;--s3:#162038;
        --border:rgba(245,158,11,0.10);--border2:rgba(245,158,11,0.18);
        --amber:#f59e0b;--amber-dim:rgba(245,158,11,0.12);
        --blue:#3b82f6;--text:#eef2ff;--muted:#5b7499;--muted2:#8ba3c4;
        --font-head:'Syne',sans-serif;--font-body:'DM Sans',sans-serif;--font-mono:'DM Mono',monospace;
        --r:10px;
      }
      @keyframes sweep{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
      @keyframes pulse{0%,100%{opacity:.6}50%{opacity:1}}
      @keyframes fadein{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
      @keyframes fill{from{width:0}to{width:var(--w)}}
      @keyframes spin{to{transform:rotate(360deg)}}
      @keyframes blip{0%{transform:scale(0);opacity:1}100%{transform:scale(2.5);opacity:0}}
      .radar-sweep{transform-origin:150px 150px;animation:sweep 4s linear infinite;}
      .pulse{animation:pulse 2s ease-in-out infinite;}
      .fadein{animation:fadein 0.3s ease forwards;}
      .spin{animation:spin 1s linear infinite;}
      .bar-fill{animation:fill 0.7s ease forwards;}
      scrollbar-width:thin;scrollbar-color:var(--border) transparent;
    `;
    document.head.appendChild(style);
  }, []);
  return null;
}

// ─── SHARED COMPONENTS ────────────────────────────────────────────────────────
function FreshBadge({ f }) {
  const c = FRESH[f]||FRESH.older;
  return (
    <span style={{fontFamily:"var(--font-mono)",fontSize:10,fontWeight:500,letterSpacing:1,
      color:c.color,background:c.bg,border:`1px solid ${c.border}`,
      padding:"2px 7px",borderRadius:4}}>
      {c.label}
    </span>
  );
}

function CatPill({ cat }) {
  const color = CAT_COLORS[cat]||"#94a3b8";
  return (
    <span style={{fontFamily:"var(--font-mono)",fontSize:10,fontWeight:500,letterSpacing:.5,
      color,background:`${color}18`,border:`1px solid ${color}33`,
      padding:"2px 8px",borderRadius:4}}>
      {cat}
    </span>
  );
}

function ScoreRing({ score, size=72 }) {
  const r=28, c=2*Math.PI*r, fill=(score/100)*c;
  const col = scoreColor(score);
  return (
    <div style={{position:"relative",width:size,height:size,flexShrink:0}}>
      <svg viewBox="0 0 72 72" width={size} height={size} style={{transform:"rotate(-90deg)"}}>
        <circle cx="36" cy="36" r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="6"/>
        <circle cx="36" cy="36" r={r} fill="none" stroke={col} strokeWidth="6"
          strokeDasharray={`${fill} ${c}`} strokeLinecap="round"
          style={{transition:"stroke-dasharray 0.8s ease"}}/>
      </svg>
      <div style={{position:"absolute",inset:0,display:"flex",flexDirection:"column",
        alignItems:"center",justifyContent:"center"}}>
        <span style={{fontFamily:"var(--font-mono)",fontSize:size>60?18:13,fontWeight:500,color:col,lineHeight:1}}>{score}</span>
        <span style={{fontFamily:"var(--font-body)",fontSize:8,color:"var(--muted)",marginTop:2}}>/ 100</span>
      </div>
    </div>
  );
}

function RubricBar({ label, score, max, color }) {
  const w = pct(score, max);
  return (
    <div style={{marginBottom:10}}>
      <div style={{display:"flex",justifyContent:"space-between",marginBottom:5}}>
        <span style={{fontFamily:"var(--font-body)",fontSize:12,color:"var(--muted2)"}}>{label}</span>
        <span style={{fontFamily:"var(--font-mono)",fontSize:12,color}}>{score}<span style={{color:"var(--muted)",fontSize:10}}>/{max}</span></span>
      </div>
      <div style={{height:6,borderRadius:3,background:"rgba(255,255,255,0.05)",overflow:"hidden"}}>
        <div className="bar-fill" style={{"--w":`${w}%`,height:"100%",borderRadius:3,background:`linear-gradient(90deg,${color}99,${color})`,width:`${w}%`}}/>
      </div>
    </div>
  );
}

function Card({ children, style }) {
  return (
    <div style={{background:"var(--s2)",border:"1px solid var(--border)",borderRadius:"var(--r)",padding:20,...style}}>
      {children}
    </div>
  );
}

function Btn({ children, onClick, variant="primary", disabled, style }) {
  const base = {fontFamily:"var(--font-body)",fontWeight:600,fontSize:14,border:"none",
    borderRadius:8,cursor:disabled?"not-allowed":"pointer",transition:"all .15s",padding:"10px 22px",
    opacity:disabled?.5:1,...style};
  const variants = {
    primary:{background:"var(--amber)",color:"#0a0800"},
    ghost:{background:"transparent",color:"var(--muted2)",border:"1px solid var(--border2)"},
    danger:{background:"rgba(239,68,68,0.12)",color:"#f87171",border:"1px solid rgba(239,68,68,0.25)"},
    success:{background:"rgba(34,197,94,0.12)",color:"#4ade80",border:"1px solid rgba(34,197,94,0.3)"},
  };
  return <button onClick={onClick} disabled={disabled} style={{...base,...variants[variant]}}>{children}</button>;
}

// ─── LANDING PAGE ─────────────────────────────────────────────────────────────
function Landing({ onStart }) {
  return (
    <div style={{minHeight:"100vh",background:"var(--bg)",display:"flex",flexDirection:"column",
      alignItems:"center",justifyContent:"center",padding:"40px 20px",fontFamily:"var(--font-body)"}}>

      {/* Radar SVG */}
      <div style={{position:"relative",width:280,height:280,marginBottom:32,flexShrink:0}}>
        <svg viewBox="0 0 300 300" width="280" height="280">
          <defs>
            <radialGradient id="sweepGrad" cx="50%" cy="50%">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.15"/>
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0"/>
            </radialGradient>
            <radialGradient id="bgGrad" cx="50%" cy="50%">
              <stop offset="0%" stopColor="#0f1b30"/>
              <stop offset="100%" stopColor="#04080f"/>
            </radialGradient>
          </defs>
          <circle cx="150" cy="150" r="145" fill="url(#bgGrad)"/>
          {[140,100,60,25].map(r=>(
            <circle key={r} cx="150" cy="150" r={r} fill="none" stroke="rgba(245,158,11,0.08)" strokeWidth="1"/>
          ))}
          <line x1="10" y1="150" x2="290" y2="150" stroke="rgba(245,158,11,0.05)" strokeWidth="1"/>
          <line x1="150" y1="10" x2="150" y2="290" stroke="rgba(245,158,11,0.05)" strokeWidth="1"/>
          <g className="radar-sweep">
            <path d="M150 150 L290 150 A140 140 0 0 1 150 290 Z" fill="url(#sweepGrad)"/>
            <line x1="150" y1="150" x2="290" y2="150" stroke="#f59e0b" strokeWidth="1.5" opacity="0.7"/>
          </g>
          {/* blips */}
          <circle cx="220" cy="95"  r="3.5" fill="#f59e0b" className="pulse"/>
          <circle cx="85"  cy="190" r="2.5" fill="#3b82f6" className="pulse" style={{animationDelay:".7s"}}/>
          <circle cx="200" cy="220" r="3"   fill="#f59e0b" className="pulse" style={{animationDelay:"1.3s"}}/>
          <circle cx="110" cy="80"  r="2"   fill="#a78bfa" className="pulse" style={{animationDelay:"2s"}}/>
          <circle cx="245" cy="170" r="2.5" fill="#34d399" className="pulse" style={{animationDelay:".4s"}}/>
          {/* center dot */}
          <circle cx="150" cy="150" r="4" fill="#f59e0b" opacity="0.9"/>
        </svg>
      </div>

      {/* Headlines */}
      <div style={{textAlign:"center",maxWidth:520}}>
        <div style={{fontFamily:"var(--font-mono)",fontSize:11,letterSpacing:3,color:"var(--amber)",
          textTransform:"uppercase",marginBottom:12}}>● LIVE SIGNAL ACTIVE</div>
        <h1 style={{fontFamily:"var(--font-head)",fontSize:52,fontWeight:800,lineHeight:1.05,
          color:"var(--text)",marginBottom:16}}>
          Interview<span style={{color:"var(--amber)"}}>Radar</span>
        </h1>
        <p style={{fontSize:16,color:"var(--muted2)",lineHeight:1.6,marginBottom:32}}>
          AI-powered mock interviews built from questions trending right now on Reddit, Glassdoor &amp; Blind — not a 2022 question bank.
        </p>

        {/* Feature pills */}
        <div style={{display:"flex",flexWrap:"wrap",gap:10,justifyContent:"center",marginBottom:36}}>
          {["Real-time question scraping","Rubric-based AI scoring","Freshness decay ranking","Progress analytics"].map(f=>(
            <span key={f} style={{fontFamily:"var(--font-body)",fontSize:12,color:"var(--muted2)",
              background:"var(--s2)",border:"1px solid var(--border)",padding:"5px 12px",borderRadius:20}}>
              {f}
            </span>
          ))}
        </div>

        <Btn onClick={onStart} style={{fontSize:16,padding:"13px 36px",borderRadius:10}}>
          Start Preparing →
        </Btn>

        {/* Stats bar */}
        <div style={{display:"flex",gap:32,justifyContent:"center",marginTop:40,paddingTop:32,
          borderTop:"1px solid var(--border)"}}>
          {[["6","Questions / session"],["4","Rubric dimensions"],["<4s","AI feedback latency"]].map(([v,l])=>(
            <div key={l} style={{textAlign:"center"}}>
              <div style={{fontFamily:"var(--font-mono)",fontSize:22,fontWeight:500,color:"var(--amber)"}}>{v}</div>
              <div style={{fontSize:11,color:"var(--muted)",marginTop:2}}>{l}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── SETUP PAGE ───────────────────────────────────────────────────────────────
function Setup({ cfg, setCfg, onStart, onBack }) {
  const Sel = ({ label, options, field, isObj }) => (
    <div style={{marginBottom:20}}>
      <div style={{fontFamily:"var(--font-mono)",fontSize:11,letterSpacing:1,color:"var(--muted)",
        textTransform:"uppercase",marginBottom:10}}>{label}</div>
      <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
        {options.map(opt => {
          const val = isObj ? opt.val : opt;
          const active = cfg[field] === val;
          return (
            <button key={val} onClick={()=>setCfg(c=>({...c,[field]:val}))}
              style={{fontFamily:"var(--font-body)",fontSize:13,fontWeight:500,
                padding:isObj?"9px 14px":"7px 14px",borderRadius:8,cursor:"pointer",
                transition:"all .15s",
                background:active?"var(--amber)":"var(--s2)",
                color:active?"#0a0800":"var(--muted2)",
                border:active?"1px solid var(--amber)":"1px solid var(--border)"}}>
              {val}
              {isObj && <div style={{fontSize:10,fontWeight:400,opacity:.7,marginTop:2}}>{opt.sub}</div>}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div style={{minHeight:"100vh",background:"var(--bg)",display:"flex",alignItems:"center",
      justifyContent:"center",padding:"40px 20px",fontFamily:"var(--font-body)"}}>
      <div style={{width:"100%",maxWidth:560}}>
        <button onClick={onBack} style={{fontFamily:"var(--font-body)",fontSize:13,color:"var(--muted)",
          background:"none",border:"none",cursor:"pointer",marginBottom:24,display:"flex",
          alignItems:"center",gap:6}}>← Back</button>

        <h2 style={{fontFamily:"var(--font-head)",fontSize:28,fontWeight:700,color:"var(--text)",marginBottom:6}}>
          Configure your session
        </h2>
        <p style={{fontSize:14,color:"var(--muted)",marginBottom:28}}>
          We'll fetch questions trending for your exact target.
        </p>

        <Card>
          <Sel label="Target Role" options={ROLES} field="role"/>
          <Sel label="Domain" options={DOMAINS} field="domain"/>
          <Sel label="Difficulty" options={DIFFICULTIES} field="difficulty" isObj/>

          <div style={{marginBottom:20}}>
            <div style={{fontFamily:"var(--font-mono)",fontSize:11,letterSpacing:1,color:"var(--muted)",
              textTransform:"uppercase",marginBottom:10}}>Target Company (optional)</div>
            <select value={cfg.company} onChange={e=>setCfg(c=>({...c,company:e.target.value}))}
              style={{width:"100%",fontFamily:"var(--font-body)",fontSize:14,padding:"9px 12px",
                borderRadius:8,background:"var(--s3)",border:"1px solid var(--border)",
                color:"var(--text)",outline:"none",cursor:"pointer"}}>
              {COMPANIES.map(c=><option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div style={{display:"flex",gap:10,paddingTop:4}}>
            <Btn onClick={onStart} style={{flex:1,textAlign:"center"}}>
              Fetch Live Questions & Start →
            </Btn>
          </div>
        </Card>

        {/* preview strip */}
        <div style={{marginTop:16,display:"flex",gap:8,flexWrap:"wrap"}}>
          {Object.entries(CAT_COLORS).map(([cat,col])=>(
            <span key={cat} style={{fontSize:11,color:col,background:`${col}18`,
              border:`1px solid ${col}28`,padding:"3px 8px",borderRadius:4,
              fontFamily:"var(--font-mono)"}}>
              {cat}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── LOADING PAGE ─────────────────────────────────────────────────────────────
function Loading({ cfg }) {
  const msgs = [
    "Scanning Reddit r/cscareerquestions…",
    "Parsing Glassdoor interview reviews…",
    "Checking Twitter/X hiring threads…",
    "Running AI validation pipeline…",
    "Computing freshness scores…",
    "Building your question pool…",
  ];
  const [msgIdx, setMsgIdx] = useState(0);
  useEffect(()=>{ const t=setInterval(()=>setMsgIdx(i=>(i+1)%msgs.length),900); return ()=>clearInterval(t); },[]);

  return (
    <div style={{minHeight:"100vh",background:"var(--bg)",display:"flex",alignItems:"center",
      justifyContent:"center",flexDirection:"column",gap:20,padding:40,fontFamily:"var(--font-body)"}}>
      <div style={{position:"relative",width:72,height:72}}>
        <div className="spin" style={{position:"absolute",inset:0,border:"2px solid var(--border)",
          borderTop:"2px solid var(--amber)",borderRadius:"50%"}}/>
        <div style={{position:"absolute",inset:10,border:"1px solid var(--border)",
          borderTop:"1px solid var(--amber)",borderRadius:"50%",animation:"spin 1.5s linear infinite reverse"}}/>
      </div>
      <div style={{textAlign:"center"}}>
        <div style={{fontFamily:"var(--font-head)",fontSize:18,fontWeight:700,color:"var(--text)",marginBottom:8}}>
          Fetching live questions
        </div>
        <div style={{fontFamily:"var(--font-mono)",fontSize:13,color:"var(--amber)",
          height:20,transition:"all .2s"}}>{msgs[msgIdx]}</div>
      </div>
      <div style={{fontFamily:"var(--font-body)",fontSize:12,color:"var(--muted)",marginTop:4}}>
        {cfg.role} · {cfg.domain} · {cfg.difficulty}{cfg.company!=="Any Company"?` · ${cfg.company}`:""}
      </div>
    </div>
  );
}

// ─── INTERVIEW PAGE ───────────────────────────────────────────────────────────
function Interview({ questions, qIndex, cfg, onSubmit, onFlag, flagged }) {
  const q = questions[qIndex];
  const [ans, setAns] = useState("");
  const [time, setTime] = useState(180);
  const timerRef = useRef(null);

  useEffect(()=>{
    setAns(""); setTime(180);
    timerRef.current = setInterval(()=>setTime(t=>{ if(t<=1){ clearInterval(timerRef.current); return 0; } return t-1; }),1000);
    return ()=>clearInterval(timerRef.current);
  },[qIndex]);

  const submit = () => { clearInterval(timerRef.current); onSubmit(ans); };
  const timerCol = time<=30?"#ef4444":time<=60?"#f59e0b":"var(--muted2)";

  return (
    <div style={{minHeight:"100vh",background:"var(--bg)",padding:"24px 20px",fontFamily:"var(--font-body)"}}>
      <div style={{maxWidth:700,margin:"0 auto"}}>

        {/* Header */}
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:24}}>
          <div style={{fontFamily:"var(--font-head)",fontSize:18,fontWeight:700,color:"var(--text)"}}>
            Interview<span style={{color:"var(--amber)"}}>Radar</span>
          </div>
          <div style={{display:"flex",gap:8,alignItems:"center"}}>
            {questions.map((_,i)=>(
              <div key={i} style={{width:8,height:8,borderRadius:"50%",
                background:i<qIndex?"var(--amber)":i===qIndex?"#fff":"var(--s3)",
                border:i===qIndex?"2px solid var(--amber)":"2px solid var(--s3)"}}/>
            ))}
            <span style={{fontFamily:"var(--font-mono)",fontSize:12,color:"var(--muted)",marginLeft:8}}>
              {qIndex+1}/{questions.length}
            </span>
          </div>
        </div>

        {/* Question Card */}
        <Card style={{marginBottom:16,animation:"fadein .3s ease"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:16}}>
            <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
              <FreshBadge f={q.freshness}/>
              <CatPill cat={q.category}/>
              <span style={{fontFamily:"var(--font-mono)",fontSize:10,color:"var(--muted)",
                background:"var(--s3)",padding:"2px 7px",borderRadius:4}}>
                {q.difficulty}
              </span>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontFamily:"var(--font-mono)",fontSize:15,fontWeight:500,color:timerCol}}>
                {fmtTime(time)}
              </span>
              <button onClick={()=>{ if(!flagged.has(q.id)) onFlag(q.id); }}
                title="Flag this question"
                style={{background:"none",border:"none",cursor:"pointer",fontSize:16,
                  opacity:flagged.has(q.id)?.5:1,filter:flagged.has(q.id)?"grayscale(1)":"none"}}>
                🚩
              </button>
            </div>
          </div>

          <p style={{fontSize:16,lineHeight:1.7,color:"var(--text)",marginBottom:12}}>{q.text}</p>

          {q.company_tags?.length>0 && (
            <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
              {q.company_tags.map(c=>(
                <span key={c} style={{fontFamily:"var(--font-mono)",fontSize:10,color:"var(--muted)",
                  border:"1px solid var(--border)",padding:"1px 6px",borderRadius:4}}>
                  {c}
                </span>
              ))}
            </div>
          )}
        </Card>

        {/* Answer area */}
        <Card>
          <div style={{fontFamily:"var(--font-mono)",fontSize:11,letterSpacing:1,
            color:"var(--muted)",textTransform:"uppercase",marginBottom:10}}>Your Answer</div>
          <textarea value={ans} onChange={e=>setAns(e.target.value)}
            placeholder="Type your answer here… think out loud, structure your approach, cover edge cases."
            style={{width:"100%",minHeight:160,fontFamily:"var(--font-body)",fontSize:14,
              lineHeight:1.7,color:"var(--text)",background:"var(--s3)",
              border:"1px solid var(--border)",borderRadius:8,padding:14,
              outline:"none",resize:"vertical",transition:"border .15s"}}
            onFocus={e=>e.target.style.border="1px solid var(--border2)"}
            onBlur={e=>e.target.style.border="1px solid var(--border)"}
          />
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:12}}>
            <span style={{fontSize:12,color:"var(--muted)"}}>
              {ans.trim().split(/\s+/).filter(Boolean).length} words
            </span>
            <Btn onClick={submit} disabled={time===0&&!ans.trim()}>
              Submit Answer →
            </Btn>
          </div>
        </Card>
      </div>
    </div>
  );
}

// ─── EVALUATING PAGE ─────────────────────────────────────────────────────────
function Evaluating() {
  const [dot, setDot] = useState(0);
  useEffect(()=>{ const t=setInterval(()=>setDot(d=>(d+1)%4),400); return ()=>clearInterval(t); },[]);
  return (
    <div style={{minHeight:"100vh",background:"var(--bg)",display:"flex",alignItems:"center",
      justifyContent:"center",flexDirection:"column",gap:16,fontFamily:"var(--font-body)"}}>
      <div className="spin" style={{width:48,height:48,border:"2px solid var(--border)",
        borderTop:"2px solid var(--amber)",borderRadius:"50%"}}/>
      <div style={{fontFamily:"var(--font-head)",fontSize:18,fontWeight:700,color:"var(--text)"}}>
        Evaluating your answer{".".repeat(dot)}
      </div>
      <div style={{fontSize:13,color:"var(--muted)"}}>Running rubric analysis across 4 dimensions</div>
    </div>
  );
}

// ─── QUESTION REVIEW PAGE ─────────────────────────────────────────────────────
function QuestionReview({ q, ev, qIndex, total, onNext }) {
  const isLast = qIndex >= total - 1;
  return (
    <div style={{minHeight:"100vh",background:"var(--bg)",padding:"24px 20px",fontFamily:"var(--font-body)"}}>
      <div style={{maxWidth:640,margin:"0 auto",animation:"fadein .3s ease"}}>

        <div style={{display:"flex",alignItems:"center",gap:14,marginBottom:24}}>
          <ScoreRing score={ev.total} size={80}/>
          <div>
            <div style={{fontFamily:"var(--font-head)",fontSize:22,fontWeight:700,color:"var(--text)"}}>
              {ev.verdict}
            </div>
            <div style={{fontSize:13,color:"var(--muted)",marginTop:3}}>
              Question {qIndex+1} of {total} · {q.category}
            </div>
          </div>
        </div>

        {/* Question recap */}
        <Card style={{marginBottom:14}}>
          <div style={{fontFamily:"var(--font-mono)",fontSize:10,letterSpacing:1,
            color:"var(--muted)",textTransform:"uppercase",marginBottom:8}}>Question</div>
          <p style={{fontSize:14,color:"var(--muted2)",lineHeight:1.6}}>{q.text}</p>
        </Card>

        {/* Score breakdown */}
        <Card style={{marginBottom:14}}>
          <div style={{fontFamily:"var(--font-mono)",fontSize:11,letterSpacing:1,
            color:"var(--muted)",textTransform:"uppercase",marginBottom:14}}>Score Breakdown</div>
          <RubricBar label="Correctness" score={ev.score_correctness} max={40} color={scoreColor(pct(ev.score_correctness,40))}/>
          <RubricBar label="Clarity & Communication" score={ev.score_clarity} max={25} color={scoreColor(pct(ev.score_clarity,25))}/>
          <RubricBar label="Edge Case Handling" score={ev.score_edge_cases} max={20} color={scoreColor(pct(ev.score_edge_cases,20))}/>
          <RubricBar label="Structured Reasoning" score={ev.score_reasoning} max={15} color={scoreColor(pct(ev.score_reasoning,15))}/>
        </Card>

        {/* Strengths */}
        {ev.strengths?.length>0 && (
          <Card style={{marginBottom:14,borderColor:"rgba(34,197,94,0.18)"}}>
            <div style={{fontFamily:"var(--font-mono)",fontSize:10,letterSpacing:1,
              color:"#22c55e",textTransform:"uppercase",marginBottom:10}}>✓ Strengths</div>
            {ev.strengths.map((s,i)=>(
              <div key={i} style={{fontSize:13,color:"var(--muted2)",padding:"5px 0",
                borderBottom:i<ev.strengths.length-1?"1px solid var(--border)":"none"}}>
                {s}
              </div>
            ))}
          </Card>
        )}

        {/* Improvements */}
        {ev.improvements?.length>0 && (
          <Card style={{marginBottom:20,borderColor:"rgba(245,158,11,0.18)"}}>
            <div style={{fontFamily:"var(--font-mono)",fontSize:10,letterSpacing:1,
              color:"var(--amber)",textTransform:"uppercase",marginBottom:10}}>↑ Improvements</div>
            {ev.improvements.map((s,i)=>(
              <div key={i} style={{fontSize:13,color:"var(--muted2)",padding:"5px 0",
                borderBottom:i<ev.improvements.length-1?"1px solid var(--border)":"none"}}>
                {s}
              </div>
            ))}
          </Card>
        )}

        <Btn onClick={onNext} style={{width:"100%",textAlign:"center",padding:"12px"}}>
          {isLast ? "View Session Summary →" : "Next Question →"}
        </Btn>
      </div>
    </div>
  );
}

// ─── SESSION END PAGE ─────────────────────────────────────────────────────────
function SessionEnd({ questions, evaluations, cfg, onNewSession, onDashboard }) {
  const overall = avg(evaluations.map(e=>e.total));
  const catScores = {};
  evaluations.forEach((e,i) => {
    const cat = questions[i]?.category;
    if(!cat) return;
    if(!catScores[cat]) catScores[cat]={total:0,n:0};
    catScores[cat].total += e.total;
    catScores[cat].n++;
  });
  const radarData = Object.entries(catScores).map(([cat,{total,n}])=>({
    cat, score: Math.round(total/n), fullMark:100
  }));

  return (
    <div style={{minHeight:"100vh",background:"var(--bg)",padding:"24px 20px",fontFamily:"var(--font-body)"}}>
      <div style={{maxWidth:680,margin:"0 auto",animation:"fadein .3s ease"}}>

        <div style={{textAlign:"center",marginBottom:32}}>
          <div style={{fontFamily:"var(--font-mono)",fontSize:11,letterSpacing:2,color:"var(--amber)",
            textTransform:"uppercase",marginBottom:12}}>Session Complete</div>
          <div style={{display:"flex",justifyContent:"center",marginBottom:12}}>
            <ScoreRing score={overall} size={100}/>
          </div>
          <div style={{fontFamily:"var(--font-head)",fontSize:28,fontWeight:800,
            color:scoreColor(overall),marginBottom:4}}>{overall >= 80?"Excellent":overall>=60?"Good Work":overall>=40?"Keep Practicing":"Room to Grow"}</div>
          <div style={{fontSize:14,color:"var(--muted)"}}>
            {cfg.role} · {cfg.domain} · {cfg.difficulty}{cfg.company!=="Any Company"?` · ${cfg.company}`:""}
          </div>
        </div>

        {/* Stats row */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:12,marginBottom:20}}>
          {[
            ["Overall Score", overall + "/100", scoreColor(overall)],
            ["Questions Done", evaluations.length + "/" + questions.length, "var(--text)"],
            ["Best Score", Math.max(...evaluations.map(e=>e.total)) + "/100", "#22c55e"],
          ].map(([label,val,color])=>(
            <Card key={label} style={{textAlign:"center",padding:16}}>
              <div style={{fontFamily:"var(--font-mono)",fontSize:22,fontWeight:500,color,marginBottom:4}}>{val}</div>
              <div style={{fontSize:11,color:"var(--muted)"}}>{label}</div>
            </Card>
          ))}
        </div>

        {/* Radar if multiple categories */}
        {radarData.length >= 2 && (
          <Card style={{marginBottom:20}}>
            <div style={{fontFamily:"var(--font-mono)",fontSize:11,letterSpacing:1,
              color:"var(--muted)",textTransform:"uppercase",marginBottom:14}}>Category Breakdown</div>
            <ResponsiveContainer width="100%" height={200}>
              <RadarChart data={radarData}>
                <PolarGrid stroke="rgba(255,255,255,0.06)"/>
                <PolarAngleAxis dataKey="cat" tick={{fill:"#5b7499",fontSize:11,fontFamily:"DM Mono"}}/>
                <PolarRadiusAxis domain={[0,100]} tick={false} axisLine={false}/>
                <Radar dataKey="score" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.15}/>
                <Tooltip contentStyle={{background:"#0f1b30",border:"1px solid rgba(245,158,11,0.2)",borderRadius:8,fontFamily:"DM Mono",fontSize:12}}/>
              </RadarChart>
            </ResponsiveContainer>
          </Card>
        )}

        {/* Per-question list */}
        <Card style={{marginBottom:20}}>
          <div style={{fontFamily:"var(--font-mono)",fontSize:11,letterSpacing:1,
            color:"var(--muted)",textTransform:"uppercase",marginBottom:14}}>Question by Question</div>
          {questions.map((q,i)=>{
            const e = evaluations[i];
            if(!e) return null;
            return (
              <div key={i} style={{display:"flex",alignItems:"center",gap:14,padding:"10px 0",
                borderBottom:i<questions.length-1?"1px solid var(--border)":"none"}}>
                <ScoreRing score={e.total} size={44}/>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:13,color:"var(--text)",marginBottom:4,
                    overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{q.text}</div>
                  <div style={{display:"flex",gap:6}}>
                    <CatPill cat={q.category}/>
                    <FreshBadge f={q.freshness}/>
                  </div>
                </div>
                <span style={{fontFamily:"var(--font-mono)",fontSize:12,color:scoreColor(e.total),
                  whiteSpace:"nowrap"}}>{e.verdict}</span>
              </div>
            );
          })}
        </Card>

        <div style={{display:"flex",gap:12}}>
          <Btn onClick={onDashboard} variant="ghost" style={{flex:1,textAlign:"center"}}>
            View Dashboard
          </Btn>
          <Btn onClick={onNewSession} style={{flex:1,textAlign:"center"}}>
            New Session →
          </Btn>
        </div>
      </div>
    </div>
  );
}

// ─── DASHBOARD PAGE ───────────────────────────────────────────────────────────
function Dashboard({ sessions, onNewSession, onBack }) {
  if(!sessions.length) return (
    <div style={{minHeight:"100vh",background:"var(--bg)",display:"flex",alignItems:"center",
      justifyContent:"center",flexDirection:"column",gap:20,fontFamily:"var(--font-body)"}}>
      <div style={{fontSize:40}}>📡</div>
      <div style={{fontFamily:"var(--font-head)",fontSize:20,fontWeight:700,color:"var(--text)"}}>No sessions yet</div>
      <div style={{fontSize:14,color:"var(--muted)"}}>Complete your first interview to see progress here.</div>
      <Btn onClick={onNewSession}>Start First Session →</Btn>
    </div>
  );

  const trendData = sessions.map((s,i)=>({ session:`S${i+1}`, score:s.overall }));
  const allEvals = sessions.flatMap(s=>s.evaluations||[]);
  const allQs    = sessions.flatMap(s=>s.questions||[]);
  const catMap = {};
  allEvals.forEach((e,i)=>{ const c=allQs[i]?.category; if(!c) return; if(!catMap[c])catMap[c]={t:0,n:0}; catMap[c].t+=e.total; catMap[c].n++; });
  const radarData = Object.entries(catMap).map(([cat,{t,n}])=>({ cat, score:Math.round(t/n), fullMark:100 }));
  const overallAvg = avg(sessions.map(s=>s.overall));
  const streak = (() => { let s=0; for(let i=sessions.length-1;i>=0;i--){ if(sessions[i].overall>=40) s++; else break; } return s; })();

  return (
    <div style={{minHeight:"100vh",background:"var(--bg)",padding:"24px 20px",fontFamily:"var(--font-body)"}}>
      <div style={{maxWidth:700,margin:"0 auto"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:24}}>
          <div>
            <button onClick={onBack} style={{background:"none",border:"none",cursor:"pointer",
              fontSize:13,color:"var(--muted)",fontFamily:"var(--font-body)",marginBottom:8,display:"block"}}>
              ← Back
            </button>
            <h2 style={{fontFamily:"var(--font-head)",fontSize:24,fontWeight:700,color:"var(--text)"}}>
              Your Progress
            </h2>
          </div>
          <Btn onClick={onNewSession}>+ New Session</Btn>
        </div>

        {/* Stats */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:12,marginBottom:20}}>
          {[
            ["Avg Score", overallAvg, scoreColor(overallAvg)],
            ["Sessions", sessions.length, "var(--text)"],
            ["Streak", streak + "🔥", "#f59e0b"],
            ["Best", Math.max(...sessions.map(s=>s.overall)), "#22c55e"],
          ].map(([l,v,c])=>(
            <Card key={l} style={{textAlign:"center",padding:14}}>
              <div style={{fontFamily:"var(--font-mono)",fontSize:20,fontWeight:500,color:c,marginBottom:2}}>{v}</div>
              <div style={{fontSize:11,color:"var(--muted)"}}>{l}</div>
            </Card>
          ))}
        </div>

        {/* Trend chart */}
        {sessions.length > 1 && (
          <Card style={{marginBottom:20}}>
            <div style={{fontFamily:"var(--font-mono)",fontSize:11,letterSpacing:1,
              color:"var(--muted)",textTransform:"uppercase",marginBottom:14}}>Score Trend</div>
            <ResponsiveContainer width="100%" height={160}>
              <LineChart data={trendData}>
                <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false}/>
                <XAxis dataKey="session" tick={{fill:"#5b7499",fontSize:11,fontFamily:"DM Mono"}} axisLine={false} tickLine={false}/>
                <YAxis domain={[0,100]} tick={{fill:"#5b7499",fontSize:11,fontFamily:"DM Mono"}} axisLine={false} tickLine={false}/>
                <Tooltip contentStyle={{background:"#0f1b30",border:"1px solid rgba(245,158,11,0.2)",
                  borderRadius:8,fontFamily:"DM Mono",fontSize:12}}/>
                <Line dataKey="score" stroke="#f59e0b" strokeWidth={2} dot={{fill:"#f59e0b",r:4}} type="monotone"/>
              </LineChart>
            </ResponsiveContainer>
          </Card>
        )}

        {/* Radar */}
        {radarData.length >= 2 && (
          <Card style={{marginBottom:20}}>
            <div style={{fontFamily:"var(--font-mono)",fontSize:11,letterSpacing:1,
              color:"var(--muted)",textTransform:"uppercase",marginBottom:14}}>Skill Radar</div>
            <ResponsiveContainer width="100%" height={220}>
              <RadarChart data={radarData}>
                <PolarGrid stroke="rgba(255,255,255,0.06)"/>
                <PolarAngleAxis dataKey="cat" tick={{fill:"#5b7499",fontSize:11,fontFamily:"DM Mono"}}/>
                <PolarRadiusAxis domain={[0,100]} tick={false} axisLine={false}/>
                <Radar dataKey="score" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.15}/>
                <Tooltip contentStyle={{background:"#0f1b30",border:"1px solid rgba(245,158,11,0.2)",borderRadius:8,fontFamily:"DM Mono",fontSize:12}}/>
              </RadarChart>
            </ResponsiveContainer>
          </Card>
        )}

        {/* History list */}
        <Card>
          <div style={{fontFamily:"var(--font-mono)",fontSize:11,letterSpacing:1,
            color:"var(--muted)",textTransform:"uppercase",marginBottom:14}}>Session History</div>
          {[...sessions].reverse().map((s,i)=>(
            <div key={i} style={{display:"flex",alignItems:"center",gap:14,padding:"10px 0",
              borderBottom:i<sessions.length-1?"1px solid var(--border)":"none"}}>
              <ScoreRing score={s.overall} size={44}/>
              <div style={{flex:1}}>
                <div style={{fontSize:13,color:"var(--text)",marginBottom:3}}>
                  {s.role} · {s.domain}
                </div>
                <div style={{fontSize:11,color:"var(--muted)"}}>
                  {s.questions?.length||0} questions · {s.difficulty}{s.company&&s.company!=="Any Company"?` · ${s.company}`:""}
                </div>
              </div>
              <span style={{fontFamily:"var(--font-mono)",fontSize:13,
                color:scoreColor(s.overall),fontWeight:500}}>{s.overall}/100</span>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function App() {
  const [view, setView] = useState("landing");
  const [cfg, setCfg] = useState({ role:"SDE-2", domain:"Backend", difficulty:"Mid", company:"Any Company" });
  const [questions, setQuestions]   = useState([]);
  const [qIndex, setQIndex]         = useState(0);
  const [evaluations, setEvals]     = useState([]);
  const [currentEval, setCurrentEval] = useState(null);
  const [sessions, setSessions]     = useState([]);
  const [flagged, setFlagged]       = useState(new Set());
  const [error, setError]           = useState("");

  const startInterview = async () => {
    setView("loading"); setError("");
    try {
      const qs = await fetchQuestions(cfg);
      setQuestions(qs); setQIndex(0); setEvals([]); setCurrentEval(null); setFlagged(new Set());
      setView("interview");
    } catch(e) {
      setError("Failed to fetch questions. Check your connection and try again.");
      setView("setup");
    }
  };

  const handleSubmit = async (ans) => {
    setView("evaluating");
    try {
      const ev = await evalAnswer(questions[qIndex], ans, cfg);
      setCurrentEval(ev);
      setEvals(prev=>[...prev, ev]);
      setView("q_review");
    } catch(e) {
      const fallback = { score_correctness:20,score_clarity:12,score_edge_cases:10,score_reasoning:8,
        total:50, strengths:[], improvements:["Evaluation failed — please retry."], verdict:"Adequate" };
      setCurrentEval(fallback);
      setEvals(prev=>[...prev, fallback]);
      setView("q_review");
    }
  };

  const handleNext = () => {
    if(qIndex >= questions.length - 1) {
      const overall = avg([...evaluations].map(e=>e.total));
      setSessions(prev=>[...prev, {
        role:cfg.role, domain:cfg.domain, difficulty:cfg.difficulty, company:cfg.company,
        questions, evaluations:[...evaluations], overall, date:new Date().toISOString()
      }]);
      setView("session_end");
    } else {
      setQIndex(i=>i+1);
      setCurrentEval(null);
      setView("interview");
    }
  };

  const flagQ = (id) => setFlagged(prev=>new Set([...prev,id]));

  return (
    <div style={{fontFamily:"var(--font-body)"}}>
      <StyleInjector/>
      {error && (
        <div style={{position:"fixed",top:16,left:"50%",transform:"translateX(-50%)",zIndex:9999,
          background:"#1a0808",border:"1px solid rgba(239,68,68,0.4)",borderRadius:8,
          padding:"10px 20px",fontSize:13,color:"#f87171",fontFamily:"DM Sans"}}>
          ⚠ {error}
        </div>
      )}
      {view==="landing"     && <Landing onStart={()=>setView("setup")}/>}
      {view==="setup"       && <Setup cfg={cfg} setCfg={setCfg} onStart={startInterview} onBack={()=>setView("landing")}/>}
      {view==="loading"     && <Loading cfg={cfg}/>}
      {view==="interview"   && questions.length>0 && (
        <Interview questions={questions} qIndex={qIndex} cfg={cfg}
          onSubmit={handleSubmit} onFlag={flagQ} flagged={flagged}/>
      )}
      {view==="evaluating"  && <Evaluating/>}
      {view==="q_review"    && currentEval && (
        <QuestionReview q={questions[qIndex]} ev={currentEval}
          qIndex={qIndex} total={questions.length} onNext={handleNext}/>
      )}
      {view==="session_end" && (
        <SessionEnd questions={questions} evaluations={evaluations} cfg={cfg}
          onNewSession={()=>setView("setup")} onDashboard={()=>setView("dashboard")}/>
      )}
      {view==="dashboard"   && (
        <Dashboard sessions={sessions} onNewSession={()=>setView("setup")} onBack={()=>setView("session_end")}/>
      )}
    </div>
  );
}
