
import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Sliders, CircleHelp, ZoomIn, ZoomOut, RefreshCw, Link2, Link2Off, Cpu, Speaker, Router, HardDrive, Mic } from "lucide-react";

type PortProtocol = "power" | "analog" | "digital" | "network" | "dante" | "midi" | "rf" | "video";
type PortDirection = "in" | "out" | "io";
type Port = { id: string; label: string; protocol: PortProtocol; dir: PortDirection; required?: boolean };
type Gear = {
  id: string; name: string; kind: "console"|"speaker"|"sub"|"mic"|"di"|"router"|"computer"|"recorder"|"switch"|"processor"|"other";
  manufacturer?: string; model?: string;
  width_in: number; depth_in: number; height_in?: number;
  x_ft: number; y_ft: number; rotation_deg?: number;
  ports: Port[]; meta?: Record<string,any>;
};
type Connection = { id: string; from: { gearId: string; portId: string }; to: { gearId: string; portId: string } };
type Project = { courtLength_ft: number; courtWidth_ft: number; pxPerFoot: number; grid_ft: number; gear: Gear[]; connections: Connection[]; title?: string; };
type Health = "ok"|"warn"|"error";

const ftToPx = (ft: number, pxPerFoot: number) => ft * pxPerFoot;
const inToFt = (inches: number) => inches / 12;
const uid = (p="id") => `${p}_${Math.random().toString(36).slice(2,9)}`;
const clamp = (n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const snapToGrid = (ft:number, grid:number)=>Math.round(ft/grid)*grid;
const portKey = (gid:string,pid:string)=>`${gid}::${pid}`;

const PROTOCOL_COMPAT: Record<PortProtocol, PortProtocol[]> = {
  power:["power"], analog:["analog"], digital:["digital"],
  network:["network","dante"], dante:["network","dante"],
  midi:["midi"], rf:["rf"], video:["video"],
};

const DEMO: Project = {
  title: "River Valley – Gym Setup (Demo)",
  courtLength_ft: 84, courtWidth_ft: 50, pxPerFoot: 12, grid_ft: 0.5,
  gear: [
    { id:"mix1", name:"Allen & Heath QU-5", kind:"console", manufacturer:"Allen & Heath", model:"QU-5",
      width_in:17.6, depth_in:18.5, height_in:7.2, x_ft:10, y_ft:42, rotation_deg:0,
      ports:[
        {id:"mainL",label:"Main L",protocol:"analog",dir:"out",required:true},
        {id:"mainR",label:"Main R",protocol:"analog",dir:"out",required:true},
        {id:"dSnake",label:"dSNAKE",protocol:"digital",dir:"io"},
      ]},
    { id:"spkL", name:"QSC K12.2 (Left)", kind:"speaker", manufacturer:"QSC", model:"K12.2",
      width_in:14, depth_in:14, height_in:26, x_ft:20, y_ft:12,
      ports:[
        {id:"in",label:"XLR In",protocol:"analog",dir:"in",required:true},
        {id:"power",label:"AC",protocol:"power",dir:"in",required:true},
      ]},
    { id:"spkR", name:"QSC K12.2 (Right)", kind:"speaker", manufacturer:"QSC", model:"K12.2",
      width_in:14, depth_in:14, height_in:26, x_ft:64, y_ft:12,
      ports:[
        {id:"in",label:"XLR In",protocol:"analog",dir:"in",required:true},
        {id:"power",label:"AC",protocol:"power",dir:"in",required:true},
      ]},
    { id:"dante", name:"Dante Switch", kind:"switch", width_in:17.3, depth_in:8.7, x_ft:10, y_ft:38,
      ports:[
        {id:"lan1",label:"LAN 1",protocol:"dante",dir:"io",required:true},
        {id:"lan2",label:"LAN 2",protocol:"dante",dir:"io"},
        {id:"pwr",label:"AC",protocol:"power",dir:"in",required:true},
      ]},
    { id:"mac", name:"Mac Studio (Ableton/ProPresenter)", kind:"computer", width_in:7.7, depth_in:7.7, x_ft:8, y_ft:42,
      ports:[
        {id:"net",label:"Ethernet",protocol:"dante",dir:"io",required:true},
        {id:"pwr",label:"AC",protocol:"power",dir:"in",required:true},
      ]},
    { id:"di1", name:"Radial ProDI (Bass)", kind:"di", width_in:5, depth_in:3.3, x_ft:40, y_ft:28,
      ports:[
        {id:"thru",label:"Thru",protocol:"analog",dir:"io"},
        {id:"out",label:"XLR Out",protocol:"analog",dir:"out",required:true},
      ]},
  ],
  connections: [
    { id:"c1", from:{gearId:"mix1",portId:"mainL"}, to:{gearId:"spkL",portId:"in"} },
    { id:"c2", from:{gearId:"mix1",portId:"mainR"}, to:{gearId:"spkR",portId:"in"} },
    { id:"c3", from:{gearId:"mac",portId:"net"}, to:{gearId:"dante",portId:"lan1"} },
  ],
};

function computeHealth(project: Project): { gearHealth: Record<string, Health>; portHealth: Record<string, Health> } {
  const gearHealth: Record<string, Health> = {};
  const portHealth: Record<string, Health> = {};
  const portIndex = new Map<string, { gear: Gear; port: Port }>();
  project.gear.forEach((g)=>g.ports.forEach((p)=>portIndex.set(portKey(g.id,p.id),{gear:g,port:p})));
  const linked = new Set<string>();
  for (const c of project.connections) {
    linked.add(portKey(c.from.gearId,c.from.portId));
    linked.add(portKey(c.to.gearId,c.to.portId));
  }
  const adj = new Map<string,string[]>();
  const isCompatible = (a:Port,b:Port)=>PROTOCOL_COMPAT[a.protocol]?.includes(b.protocol) || false;
  for (const c of project.connections) {
    const a = portIndex.get(portKey(c.from.gearId,c.from.portId));
    const b = portIndex.get(portKey(c.to.gearId,c.to.portId));
    if (!a||!b) continue;
    const pa=a.port, pb=b.port;
    const dirOK = (pa.dir==="out"||pa.dir==="io") && (pb.dir==="in"||pb.dir==="io");
    const protoOK = isCompatible(pa,pb);
    const kFrom = portKey(a.gear.id, pa.id);
    const kTo = portKey(b.gear.id, pb.id);
    if (dirOK && protoOK) {
      if (!adj.has(kFrom)) adj.set(kFrom, []);
      adj.get(kFrom)!.push(kTo);
      portHealth[kFrom] = portHealth[kFrom] || "ok";
      portHealth[kTo] = portHealth[kTo] || "ok";
    } else {
      portHealth[kFrom] = "error"; portHealth[kTo] = "error";
    }
  }
  for (const g of project.gear) {
    let gHealth: Health = "ok";
    for (const p of g.ports) {
      const k = portKey(g.id,p.id);
      const isL = linked.has(k);
      if (p.required && !isL) { portHealth[k]="error"; gHealth="error"; }
    }
    gearHealth[g.id]=gHealth;
  }
  const outs = [...portIndex.values()].filter(({port})=>port.dir!=="in");
  const ins  = [...portIndex.values()].filter(({port})=>port.dir!=="out");
  function bfs(start:string,target:string){
    const q=[start]; const seen=new Set([start]);
    while(q.length){ const cur=q.shift()!; if(cur===target) return true; for(const n of (adj.get(cur)||[])){ if(!seen.has(n)){ seen.add(n); q.push(n); } } }
    return false;
  }
  for (const {gear,port} of ins) {
    if (!port.required) continue;
    const kIn = portKey(gear.id, port.id);
    if (!linked.has(kIn)) continue;
    if (portHealth[kIn]==="error") continue;
    let reachable=false;
    for (const {gear:g2, port:p2} of outs) {
      if (p2.dir==="out"||p2.dir==="io") {
        const okProto = PROTOCOL_COMPAT[p2.protocol]?.includes(port.protocol);
        if (!okProto) continue;
        const kOut = portKey(g2.id,p2.id);
        if (bfs(kOut,kIn)) { reachable=true; break; }
      }
    }
    if (!reachable) {
      portHealth[kIn]="warn";
      gearHealth[gear.id]=gearHealth[gear.id]==="error"?"error":"warn";
    }
  }
  return { gearHealth, portHealth };
}

function strokeProps(h: Health) {
  switch (h) {
    case "ok": return { stroke:"#22c55e", dash:"", glow:"#22c55e" };
    case "warn": return { stroke:"#eab308", dash:"8 6", glow:"#eab308" };
    case "error": return { stroke:"#ef4444", dash:"4 6", glow:"#ef4444" };
  }
}

function CourtMarkings({ project, zoom }:{ project: Project; zoom: number }) {
  const pf = project.pxPerFoot * zoom;
  const midY = (project.courtLength_ft*pf)/2;
  const centerX = (project.courtWidth_ft*pf)/2;
  return (
    <svg className="paths" width="100%" height="100%">
      <circle cx={centerX} cy={midY} r={6*pf} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={2}/>
      <line x1={0} y1={midY} x2={project.courtWidth_ft*pf} y2={midY} stroke="rgba(255,255,255,0.2)" strokeWidth={2}/>
      <rect x={((project.courtWidth_ft-16)/2)*pf} y={0} width={16*pf} height={19*pf} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={2}/>
      <rect x={((project.courtWidth_ft-16)/2)*pf} y={(project.courtLength_ft-19)*pf} width={16*pf} height={19*pf} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={2}/>
      <defs>
        <radialGradient id="vignette" cx="50%" cy="50%" r="75%">
          <stop offset="60%" stopColor="transparent"/>
          <stop offset="100%" stopColor="rgba(0,0,0,0.3)"/>
        </radialGradient>
      </defs>
    </svg>
  );
}

function MixerVerticalIcon({ className }: { className?: string }){
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <line x1="6" y1="3" x2="6" y2="21" />
      <line x1="12" y1="3" x2="12" y2="21" />
      <line x1="18" y1="3" x2="18" y2="21" />
      <circle cx="6" cy="8" r="2" />
      <circle cx="12" cy="14" r="2" />
      <circle cx="18" cy="10" r="2" />
    </svg>
  )
}

function KindIcon({ kind }:{ kind: Gear["kind"] }) {
  const cls = { width: 16, height: 16, opacity: .8 };
  switch(kind){
    case "console": return <MixerVerticalIcon className="h-4 w-4" />;
    case "speaker":
    case "sub": return <Speaker style={cls}/>;
    case "router":
    case "switch": return <Router style={cls}/>;
    case "computer": return <Cpu style={cls}/>;
    case "recorder": return <HardDrive style={cls}/>;
    case "mic": return <Mic style={cls}/>;
    default: return <HardDrive style={cls}/>;
  }
}

export default function App(){
  const [project, setProject] = useState<Project>(DEMO);
  const [selectedId, setSelectedId] = useState<string|null>(null);
  const [pan, setPan] = useState({x:0,y:0});
  const [zoom, setZoom] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const panStart = useRef<{x:number;y:number}|null>(null);
  const courtRef = useRef<HTMLDivElement|null>(null);
  const { gearHealth, portHealth } = useMemo(()=>computeHealth(project),[project]);
  const courtPx = useMemo(()=>({ w: ftToPx(project.courtWidth_ft, project.pxPerFoot)*zoom, h: ftToPx(project.courtLength_ft, project.pxPerFoot)*zoom }), [project.courtLength_ft, project.courtWidth_ft, project.pxPerFoot, zoom]);

  function screenToWorld(clientX:number, clientY:number){
    const el=courtRef.current; if(!el) return {x_ft:0,y_ft:0};
    const rect=el.getBoundingClientRect();
    const x_px=clientX-rect.left, y_px=clientY-rect.top;
    return { x_ft: x_px/(project.pxPerFoot*zoom), y_ft: y_px/(project.pxPerFoot*zoom) };
  }

  function updateGearPosition(id:string, x_ft:number, y_ft:number){
    setProject(p=>({...p, gear: p.gear.map(g=>{
      if(g.id!==id) return g;
      const w_ft=inToFt(g.width_in), d_ft=inToFt(g.depth_in);
      const maxX=Math.max(0,p.courtWidth_ft-w_ft), maxY=Math.max(0,p.courtLength_ft-d_ft);
      const nx=clamp(snapToGrid(x_ft,p.grid_ft),0,maxX), ny=clamp(snapToGrid(y_ft,p.grid_ft),0,maxY);
      return {...g, x_ft:nx, y_ft:ny};
    })}));
  }

  function addGear(template?:Partial<Gear>){
    const g: Gear = { id: uid("gear"), name: template?.name || "New Gear", kind: (template?.kind as any) || "other",
      width_in: template?.width_in || 12, depth_in: template?.depth_in || 12, height_in: template?.height_in || 0,
      x_ft: template?.x_ft ?? 5, y_ft: template?.y_ft ?? 5, rotation_deg: template?.rotation_deg || 0,
      ports: template?.ports || [], manufacturer: template?.manufacturer, model: template?.model, meta: template?.meta || {} };
    setProject(p=>({...p, gear:[...p.gear, g]})); setSelectedId(g.id);
  }
  function deleteSelected(){
    if(!selectedId) return;
    setProject(p=>({...p, gear: p.gear.filter(g=>g.id!==selectedId), connections: p.connections.filter(c=>c.from.gearId!==selectedId && c.to.gearId!==selectedId)}));
    setSelectedId(null);
  }
  function addConnection(from:{gearId:string;portId:string}, to:{gearId:string;portId:string}){
    const id=uid("conn"); setProject(p=>({...p, connections:[...p.connections, {id, from, to}]}));
  }
  function removeConnection(id:string){
    setProject(p=>({...p, connections: p.connections.filter(c=>c.id!==id)}));
  }
  function exportJSON(){
    const blob = new Blob([JSON.stringify(project,null,2)], {type:"application/json"});
    const url = URL.createObjectURL(blob); const a=document.createElement("a");
    a.href=url; a.download=`${project.title?.replace(/\\s+/g,"_")||"avl_project"}.json`; a.click(); URL.revokeObjectURL(url);
  }
  function importJSON(file:File){
    const reader=new FileReader();
    reader.onload=()=>{ try{ const data=JSON.parse(reader.result as string); if(!data.gear||!data.connections) throw new Error("Invalid project file"); setProject(p=>({...p, ...data})); }catch(e:any){ alert("Import failed: "+e.message); } };
    reader.readAsText(file);
  }
  function loadDemo(){ setProject({...DEMO, pxPerFoot: project.pxPerFoot, grid_ft: project.grid_ft}); }

  function beginPan(e:React.MouseEvent){ if((e.target as HTMLElement).closest("[data-gear]") && e.button===0) return; setIsPanning(true); panStart.current={x:e.clientX-pan.x, y:e.clientY-pan.y}; }
  function movePan(e:React.MouseEvent){ if(!isPanning||!panStart.current) return; setPan({x:e.clientX-panStart.current.x, y:e.clientY-panStart.current.y}); }
  function endPan(){ setIsPanning(false); }
  function onWheel(e:React.WheelEvent){ if(e.ctrlKey){ e.preventDefault(); const d=e.deltaY>0?-0.05:0.05; setZoom(z=>clamp(z+d,0.25,3)); } else if(e.shiftKey){ setPan(p=>({...p, x:p.x-e.deltaY})); } else { setPan(p=>({x:p.x-e.deltaX, y:p.y-e.deltaY})); } }

  const pf = project.pxPerFoot * zoom;

  return (
    <div className="app">
      <div className="left">
        <div className="card">
          <h3><MixerVerticalIcon className="h-4 w-4" /> AVL Court Mapper <span title="Drag gear, wire ports. Shift+scroll to pan." style={{marginLeft:8,opacity:.6}}><CircleHelp /></span></h3>
          <div className="body">
            <div className="row"><label>Scale (px/ft)</label><input type="number" min={2} max={64} value={project.pxPerFoot} onChange={e=>setProject({...project, pxPerFoot:Number(e.target.value)})}/></div>
            <div className="row"><label>Grid (ft)</label><input type="number" step={0.25} min={0.25} value={project.grid_ft} onChange={e=>setProject({...project, grid_ft:Number(e.target.value)})}/></div>
            <div className="row">
              <label>Court Preset</label>
              <select value={`${project.courtLength_ft}x${project.courtWidth_ft}`} onChange={e=>{ const [L,W]=e.target.value.split("x").map(Number); setProject({...project, courtLength_ft:L, courtWidth_ft:W}); }}>
                <option value="84x50">HS 84' x 50'</option>
                <option value="94x50">College/NBA 94' x 50'</option>
              </select>
            </div>
            <div className="btns">
              <button className="btn secondary" onClick={()=>setZoom(z=>clamp(z*1.1,0.25,3))}><ZoomIn /> Zoom</button>
              <button className="btn secondary" onClick={()=>setZoom(z=>clamp(z/1.1,0.25,3))}><ZoomOut /> Zoom</button>
              <button className="btn ghost" onClick={()=>{ setPan({x:0,y:0}); setZoom(1); }}><RefreshCw /> Reset View</button>
            </div>
            <div className="row">
              <input className="file" type="file" accept="application/json" onChange={e=>{ const f=e.target.files?.[0]; if(f) importJSON(f); }} />
              <button className="btn ghost" onClick={exportJSON}>Export</button>
            </div>
            <div className="btns">
              <button className="btn" onClick={loadDemo}><Sliders /> Load Demo</button>
              <button className="btn secondary" onClick={()=>addGear()}>+ Add Gear</button>
              <button className="btn ghost" onClick={deleteSelected}>Delete</button>
            </div>
            <div className="legend" style={{marginTop:8}}>
              <div className="pill"><span className="dot" style={{background:"var(--ok)"}}/> OK</div>
              <div className="pill"><span className="dot" style={{background:"var(--warn)"}}/> Warn</div>
              <div className="pill"><span className="dot" style={{background:"var(--err)"}}/> Error</div>
            </div>

            <div className="tabs">
              <div className="tab active">Gear</div>
            </div>
            <div className="scroll">
              {project.gear.map(g=>{
                const selected = selectedId===g.id;
                return (
                  <div key={g.id} className={`item ${selected?"selected":""}`} onClick={()=>setSelectedId(g.id)}>
                    <div style={{display:"flex", alignItems:"center", gap:8}}>
                      <KindIcon kind={g.kind} />
                      <div>
                        <div style={{fontWeight:600}}>{g.name}</div>
                        <div style={{fontSize:12, color:"var(--muted)"}}>{g.kind} • {g.width_in}" x {g.depth_in}"</div>
                      </div>
                    </div>
                    <span className="badge">{(computeHealth(project).gearHealth[g.id]||"ok").toUpperCase()}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* Selected editor */}
        <div className="card">
          <h3>Edit</h3>
          <div className="body">
            {(() => {
              const g = project.gear.find(x=>x.id===(selectedId||""));
              if(!g) return <div style={{color:"var(--muted)"}}>Select a device on the court to edit its properties and wire ports.</div>;
              const update=(patch: Partial<Gear>)=>setProject(p=>({...p, gear:p.gear.map(x=>x.id===g.id?{...x, ...patch}:x)}));
              return (
                <div>
                  <div className="row" style={{gridTemplateColumns:"1fr"}}><input type="text" value={g.name} onChange={e=>update({name:e.target.value})} /></div>
                  <div className="row"><label>Kind</label>
                    <select value={g.kind} onChange={e=>update({kind:e.target.value as any})}>
                      {["console","speaker","sub","mic","di","router","computer","recorder","switch","processor","other"].map(k=><option key={k} value={k}>{k}</option>)}
                    </select>
                  </div>
                  <div className="row"><label>Rotation</label><input type="number" value={g.rotation_deg||0} onChange={e=>update({rotation_deg:Number(e.target.value)})}/></div>
                  <div className="row"><label>Width (in)</label><input type="number" value={g.width_in} onChange={e=>update({width_in:Number(e.target.value)})}/></div>
                  <div className="row"><label>Depth (in)</label><input type="number" value={g.depth_in} onChange={e=>update({depth_in:Number(e.target.value)})}/></div>
                  <div className="row"><label>X (ft)</label><input type="number" step={0.25} value={g.x_ft} onChange={e=>update({x_ft:Number(e.target.value)})}/></div>
                  <div className="row"><label>Y (ft)</label><input type="number" step={0.25} value={g.y_ft} onChange={e=>update({y_ft:Number(e.target.value)})}/></div>

                  <div style={{marginTop:8, fontWeight:600}}>Ports</div>
                  <div>
                    {g.ports.map(p=>{
                      const health=(portHealth[portKey(g.id,p.id)]||"ok") as Health;
                      return (
                        <div key={p.id} className="item" style={{gap:8, borderColor: health==="ok"?"var(--border)":health==="warn"?"#eab308aa":"#ef4444aa"}}>
                          <input type="text" value={p.label} onChange={e=>update({ports:g.ports.map(q=>q.id===p.id?{...p, label:e.target.value}:q)})}/>
                          <select value={p.protocol} onChange={e=>update({ports:g.ports.map(q=>q.id===p.id?{...p, protocol:e.target.value as PortProtocol}:q)})}>
                            {["power","analog","digital","network","dante","midi","rf","video"].map(k=><option key={k} value={k}>{k}</option>)}
                          </select>
                          <select value={p.dir} onChange={e=>update({ports:g.ports.map(q=>q.id===p.id?{...p, dir:e.target.value as PortDirection}:q)})}>
                            {["in","out","io"].map(k=><option key={k} value={k}>{k}</option>)}
                          </select>
                          <label style={{display:"flex",alignItems:"center",gap:6}}><input type="checkbox" checked={!!p.required} onChange={e=>update({ports:g.ports.map(q=>q.id===p.id?{...p, required:e.target.checked}:q)})}/> Required</label>
                          <button className="btn ghost" onClick={()=>update({ports:g.ports.filter(q=>q.id!==p.id)})}>Remove</button>
                        </div>
                      )
                    })}
                    <button className="btn secondary" onClick={()=>update({ports:[...g.ports, {id:uid("p"), label:"New Port", protocol:"analog", dir:"in"}]})}>+ Add Port</button>
                  </div>

                  <div style={{marginTop:8, fontWeight:600}}>Make Connection</div>
                  <div className="row">
                    <select onChange={e=>{ const v=e.target.value; (window as any).__fromSel = v?JSON.parse(v):null; }}>
                      <option value="">From (gear:port)</option>
                      {project.gear.flatMap(gg=>gg.ports.filter(pp=>pp.dir!=="in").map(pp=>(
                        <option key={`f-${gg.id}-${pp.id}`} value={JSON.stringify({gearId:gg.id,portId:pp.id})}>{gg.name} — {pp.label}</option>
                      )))}
                    </select>
                    <select onChange={e=>{ const v=e.target.value; (window as any).__toSel = v?JSON.parse(v):null; }}>
                      <option value="">To (gear:port)</option>
                      {project.gear.flatMap(gg=>gg.ports.filter(pp=>pp.dir!=="out").map(pp=>(
                        <option key={`t-${gg.id}-${pp.id}`} value={JSON.stringify({gearId:gg.id,portId:pp.id})}>{gg.name} — {pp.label}</option>
                      )))}
                    </select>
                  </div>
                  <div className="btns">
                    <button className="btn" onClick={()=>{ const a=(window as any).__fromSel, b=(window as any).__toSel; if(a&&b){ addConnection(a,b); (window as any).__fromSel=null; (window as any).__toSel=null; } }}><Link2 /> Link</button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Canvas */}
      <div className="canvas-wrap" onWheel={onWheel}>
        <div className="court" ref={courtRef}
             onMouseDown={beginPan} onMouseMove={movePan} onMouseUp={endPan}
             style={{ transform:`translate(${pan.x}px, ${pan.y}px)` }}>
          <CourtMarkings project={project} zoom={zoom} />
          <svg className="paths" width="100%" height="100%">
            {project.connections.map(c=>{
              const fromG = project.gear.find(g=>g.id===c.from.gearId);
              const toG = project.gear.find(g=>g.id===c.to.gearId);
              if(!fromG || !toG) return null;
              const fx = ftToPx(fromG.x_ft + inToFt(fromG.width_in)/2, project.pxPerFoot)*zoom;
              const fy = ftToPx(fromG.y_ft + inToFt(fromG.depth_in)/2, project.pxPerFoot)*zoom;
              const tx = ftToPx(toG.x_ft + inToFt(toG.width_in)/2, project.pxPerFoot)*zoom;
              const ty = ftToPx(toG.y_ft + inToFt(toG.depth_in)/2, project.pxPerFoot)*zoom;
              const mx = (fx+tx)/2; const my = (fy+ty)/2 - 30;
              const h = (portHealth[portKey(c.from.gearId, c.from.portId)] || "ok") as Health;
              const { stroke, dash, glow } = strokeProps(h);
              const d = `M ${fx} ${fy} Q ${mx} ${my} ${tx} ${ty}`;
              return (
                <g key={c.id}>
                  <path d={d} stroke={stroke} strokeWidth={3} strokeDasharray={dash} fill="none" opacity={0.95}/>
                  <path d={d} stroke={glow} strokeWidth={10} fill="none" opacity={0.18}/>
                </g>
              );
            })}
          </svg>
          {project.gear.map(g=>{
            const w_px = ftToPx(inToFt(g.width_in), project.pxPerFoot)*zoom;
            const d_px = ftToPx(inToFt(g.depth_in), project.pxPerFoot)*zoom;
            const left = ftToPx(g.x_ft, project.pxPerFoot)*zoom;
            const top  = ftToPx(g.y_ft, project.pxPerFoot)*zoom;
            const cls = gearHealth[g.id]==="ok"?"gear-ok":gearHealth[g.id]==="warn"?"gear-warn":"gear-error";
            const selected = selectedId===g.id;
            const { onMouseDown } = (function useDragLocal(id:string){
              const dragging=useRef<{dx:number;dy:number}|null>(null);
              const onMouseDown=(e:React.MouseEvent)=>{ e.stopPropagation(); const rect=(e.currentTarget as HTMLElement).getBoundingClientRect(); dragging.current={dx:e.clientX-rect.left, dy:e.clientY-rect.top}; window.addEventListener("mouseup", onMouseUp); window.addEventListener("mousemove", onMouseMove); };
              const onMouseMove=(e:MouseEvent)=>{ if(!dragging.current) return; const {dx,dy}=dragging.current; const rect=courtRef.current!.getBoundingClientRect(); const x_px=e.clientX-rect.left, y_px=e.clientY-rect.top; const x_ft = x_px/(project.pxPerFoot*zoom) - dx/(project.pxPerFoot*zoom); const y_ft = y_px/(project.pxPerFoot*zoom) - dy/(project.pxPerFoot*zoom); updateGearPosition(id, x_ft, y_ft); };
              const onMouseUp=()=>{ dragging.current=null; window.removeEventListener("mouseup", onMouseUp); window.removeEventListener("mousemove", onMouseMove); };
              return { onMouseDown };
            })(g.id) as any;
            return (
              <div key={g.id} data-gear style={{position:"absolute", left, top, width:w_px, height:d_px, transform:`rotate(${g.rotation_deg||0}deg)`}}
                   onMouseDown={onMouseDown} onClick={(e)=>{ e.stopPropagation(); setSelectedId(g.id); }}>
                <div className={`gear-tile ${cls} ${selected?"gear-selected":""}`} style={{width:"100%",height:"100%"}}>
                  <div style={{display:"flex",alignItems:"center",gap:8,padding:"2px 4px"}}>
                    <KindIcon kind={g.kind}/>
                    <div style={{fontSize:12, fontWeight:700, maxWidth:200, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap"}}>{g.name}</div>
                  </div>
                  <div style={{fontSize:10, opacity:.8}}>{g.width_in}" × {g.depth_in}"</div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  );
}
