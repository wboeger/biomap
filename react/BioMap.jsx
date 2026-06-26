import { useEffect, useMemo, useRef, useState } from "react";
import "./BioMap.css";

/**
 * BioMap — interactive Brazil biodiversity map.
 *
 * Animals, plants and fungi are all state-resolved; any combination of groups
 * colors the map (combined or one at a time). Extras: color-scale toggle
 * (absolute / log / per-group relative) and common-name species search that
 * highlights the states where a species occurs.
 *
 * Props (all optional):
 *   geojson  Brazil states GeoJSON (FeatureCollection, props.sigla = UF).
 *   bio      { data: { UF: { grp: n } }, nat: { grp: n } }
 *   species  { ufs:[UF], groups:[key], d:[name], g:[groupMask], m:[ufMask] }
 *   dataBase Base URL to fetch the files from when props absent. Default "/data/"
 *            -> br-states.geojson, bio_data.json, species_index.json
 */

const KINGDOMS = [
  { id: "animais", label: "Animais", groups: [
    { key: "mamiferos", label: "Mamíferos", color: "#f97316" },
    { key: "aves", label: "Aves", color: "#3b82f6" },
    { key: "repteis", label: "Répteis", color: "#eab308" },
    { key: "anfibios", label: "Anfíbios", color: "#14b8a6" },
    { key: "peixes", label: "Peixes", color: "#818cf8" },
    { key: "insetos", label: "Insetos", color: "#fbbf24" },
    { key: "aracnideos", label: "Aracnídeos", color: "#f43f5e" },
  ]},
  { id: "plantas", label: "Plantas e Fungos", groups: [
    { key: "angiospermas", label: "Angiospermas", color: "#22c55e" },
    { key: "gimnospermas", label: "Gimnospermas", color: "#0d9488" },
    { key: "samambaias", label: "Samambaias e Licófitas", color: "#84cc16" },
    { key: "briofitas", label: "Briófitas", color: "#a3e635" },
    { key: "algas", label: "Algas", color: "#22d3ee" },
    { key: "fungos", label: "Fungos", color: "#c084fc" },
  ]},
];
const ALL_GROUPS = KINGDOMS.flatMap((k) => k.groups);
const COLOR = Object.fromEntries(ALL_GROUPS.map((g) => [g.key, g.color]));

const REGION = {
  AC: "Norte", AP: "Norte", AM: "Norte", PA: "Norte", RO: "Norte", RR: "Norte", TO: "Norte",
  AL: "Nordeste", BA: "Nordeste", CE: "Nordeste", MA: "Nordeste", PB: "Nordeste",
  PE: "Nordeste", PI: "Nordeste", RN: "Nordeste", SE: "Nordeste",
  DF: "Centro-Oeste", GO: "Centro-Oeste", MT: "Centro-Oeste", MS: "Centro-Oeste",
  ES: "Sudeste", MG: "Sudeste", RJ: "Sudeste", SP: "Sudeste",
  PR: "Sul", RS: "Sul", SC: "Sul",
};
const REGIONS = ["Norte", "Nordeste", "Centro-Oeste", "Sudeste", "Sul"];
const SCALES = [["abs", "Absoluto"], ["log", "Log"], ["rel", "Relativo"]];

const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const fmt = (n) => (n || 0).toLocaleString("pt-BR");

const lerp = (a, b, t) => Math.round(a + (b - a) * t);
function rampColor(t) {
  const c0 = [19, 40, 46], c1 = [52, 211, 153], c2 = [6, 78, 59];
  if (t < 0.5) { const k = t / 0.5; return `rgb(${lerp(c0[0], c1[0], k)},${lerp(c0[1], c1[1], k)},${lerp(c0[2], c1[2], k)})`; }
  const k = (t - 0.5) / 0.5; return `rgb(${lerp(c1[0], c2[0], k)},${lerp(c1[1], c2[1], k)},${lerp(c1[2], c2[2], k)})`;
}

function buildPaths(geojson) {
  const VB = 600, M = 18;
  let minX = 999, minY = 999, maxX = -999, maxY = -999;
  const each = (g, cb) => {
    const ps = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    ps.forEach((p) => p.forEach((r) => r.forEach(cb)));
  };
  geojson.features.forEach((f) => each(f.geometry, ([x, y]) => {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }));
  const meanLat = (minY + maxY) / 2, kx = Math.cos((meanLat * Math.PI) / 180);
  const w = (maxX - minX) * kx, h = maxY - minY;
  const scale = Math.min((VB - 2 * M) / w, (VB - 2 * M) / h);
  const offX = (VB - w * scale) / 2, offY = (VB - h * scale) / 2;
  const proj = (x, y) => [offX + (x - minX) * kx * scale, offY + (maxY - y) * scale];
  return geojson.features.map((f) => {
    let d = "";
    const ps = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    ps.forEach((p) => p.forEach((r) => {
      r.forEach((c, i) => { const [a, b] = proj(c[0], c[1]); d += (i ? "L" : "M") + a.toFixed(1) + " " + b.toFixed(1); });
      d += "Z";
    }));
    return { uf: f.properties.sigla, name: f.properties.name, d };
  });
}

export default function BioMap({ geojson, bio, species, dataBase = "/data/" }) {
  const [geo, setGeo] = useState(geojson || null);
  const [data, setData] = useState(bio || null);
  const [sp, setSp] = useState(species || null);

  useEffect(() => {
    let live = true;
    const need = [];
    need.push(geo || fetch(dataBase + "br-states.geojson").then((r) => r.json()));
    need.push(data || fetch(dataBase + "bio_data.json").then((r) => r.json()));
    need.push(sp || fetch(dataBase + "species_index.json").then((r) => r.json()).catch(() => null));
    Promise.all(need).then(([g, d, s]) => { if (!live) return; setGeo(g); setData(d); setSp(s); });
    return () => { live = false; };
  }, []); // eslint-disable-line

  const [selected, setSelected] = useState(() => new Set(ALL_GROUPS.map((g) => g.key)));
  const [regions, setRegions] = useState(() => new Set(REGIONS));
  const [scaleMode, setScaleMode] = useState("abs");
  const [pinned, setPinned] = useState(null);
  const [query, setQuery] = useState("");
  const [hoverMask, setHoverMask] = useState(null);
  const [tip, setTip] = useState(null);
  const svgRef = useRef(null);

  const paths = useMemo(() => (geo ? buildPaths(geo) : []), [geo]);
  const spNorm = useMemo(() => (sp ? sp.d.map(norm) : []), [sp]);
  const ufbit = useMemo(() => (sp ? Object.fromEntries(sp.ufs.map((u, i) => [u, 1 << i])) : {}), [sp]);

  const natCount = (key) => data?.nat?.[key] || 0;
  const value = (uf) => { let v = 0; selected.forEach((k) => { v += data?.data?.[uf]?.[k] || 0; }); return v; };
  const regionActive = (uf) => regions.has(REGION[uf]);

  // species search
  const hits = useMemo(() => {
    const q = norm(query.trim());
    if (!sp || q.length < 2) return [];
    const out = [];
    for (let i = 0; i < spNorm.length && out.length < 400; i++) if (spNorm[i].includes(q)) out.push(i);
    return out;
  }, [query, sp, spNorm]);
  const aggMask = useMemo(() => hits.reduce((m, i) => m | sp.m[i], 0), [hits, sp]);
  const highlightMask = query.trim().length >= 2 && hits.length ? (hoverMask ?? aggMask) : null;

  // color-scale context
  const ctx = useMemo(() => {
    const act = paths.filter((p) => regionActive(p.uf));
    const mx = Math.max(1, ...act.map((p) => value(p.uf)));
    const gmax = {};
    selected.forEach((k) => { gmax[k] = Math.max(0, ...act.map((p) => data?.data?.[p.uf]?.[k] || 0)); });
    return { mx, gmax };
  }, [paths, selected, regions, data]); // eslint-disable-line

  if (!geo || !data) return <div className="biomap loading">Carregando dados…</div>;

  const colorVal = (uf) => {
    if (!selected.size) return null;
    if (scaleMode === "rel") {
      let sum = 0, n = 0;
      selected.forEach((k) => { const mxg = ctx.gmax[k] || 0; if (mxg > 0) { sum += (data.data[uf]?.[k] || 0) / mxg; n++; } });
      return n ? sum / n : 0;
    }
    const v = value(uf);
    return scaleMode === "log" ? Math.log1p(v) / Math.log1p(ctx.mx) : v / ctx.mx;
  };

  const toggle = (key) => setSelected((s) => { const n = new Set(s); n.has(key) ? n.delete(key) : n.add(key); return n; });
  const toggleKingdom = (groups, on) => setSelected((s) => { const n = new Set(s); groups.forEach((g) => (on ? n.add(g.key) : n.delete(g.key))); return n; });
  const toggleRegion = (r) => setRegions((s) => { const n = new Set(s); n.has(r) ? n.delete(r) : n.add(r); if (n.size === 0) REGIONS.forEach((x) => n.add(x)); return n; });

  const onMove = (e, uf, name) => {
    const r = svgRef.current.getBoundingClientRect();
    setTip({ x: e.clientX - r.left, y: e.clientY - r.top, uf, name, v: value(uf) });
  };
  const groupsOf = (gm) => (sp ? sp.groups.filter((_, i) => gm & (1 << i)) : []);

  const Bar = ({ label, val, color, max }) => (
    <div className="bar">
      <div className="lab"><span>{label}</span><span>{fmt(val)}</span></div>
      <div className="track"><div className="fill" style={{ width: `${(val / Math.max(1, max) * 100).toFixed(0)}%`, background: color }} /></div>
    </div>
  );

  const Kingdom = ({ id, label, groups }) => {
    const on = groups.filter((g) => selected.has(g.key)).length;
    const bodyRef = useRef(null);
    const visible = groups.filter((g) => !query || g.label.toLowerCase().includes(query.toLowerCase()));
    if (!visible.length) return null;
    return (
      <div className="kingdom" data-id={id}>
        <div className="kingdom-head">
          <input type="checkbox" ref={(el) => el && (el.indeterminate = on > 0 && on < groups.length)}
            checked={on === groups.length} onChange={(e) => toggleKingdom(groups, e.target.checked)} />
          <span onClick={() => bodyRef.current?.classList.toggle("hide")}>{label}</span>
          <span className="chev" onClick={() => bodyRef.current?.classList.toggle("hide")}>▾</span>
        </div>
        <div className="kbody" ref={bodyRef}>
          <div className="groups">
            {visible.map((g) => (
              <label className="grp" key={g.key}>
                <input type="checkbox" checked={selected.has(g.key)} onChange={() => toggle(g.key)} />
                <span className="dot" style={{ background: g.color }} />
                <span className="nm">{g.label}</span>
                <span className="ct">{fmt(natCount(g.key))}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const selGroups = ALL_GROUPS.filter((g) => selected.has(g.key));
  const detailMax = pinned ? Math.max(1, ...selGroups.map((g) => data.data[pinned]?.[g.key] || 0)) : 1;
  const rel = scaleMode === "rel";

  return (
    <div className="biomap">
      <aside className="card controls">
        <h1>Biodiversidade</h1>
        <p className="sub">Animais, plantas e fungos por estado — juntos ou separados.</p>
        <input className="search" placeholder="Buscar grupo ou espécie..." value={query} onChange={(e) => { setQuery(e.target.value); setHoverMask(null); }} />
        {query.trim().length >= 2 && sp && (
          <div className="results">
            {hits.length ? (
              <>
                <div className="rinfo">{hits.length}{hits.length >= 400 ? "+" : ""} espécie(s) — destacadas no mapa</div>
                {hits.slice(0, 12).map((i) => (
                  <div className="res" key={i}
                    onMouseEnter={() => setHoverMask(sp.m[i])} onMouseLeave={() => setHoverMask(null)}>
                    <span>{sp.d[i]}</span>
                    <span className="dots">{groupsOf(sp.g[i]).map((k) => <span key={k} className="d" style={{ background: COLOR[k] || "#888" }} />)}</span>
                  </div>
                ))}
              </>
            ) : <div className="rinfo">Nenhuma espécie encontrada.</div>}
          </div>
        )}
        <div className="btnrow">
          <button className="btn" onClick={() => setSelected(new Set(ALL_GROUPS.map((g) => g.key)))}>Selecionar tudo</button>
          <button className="btn" onClick={() => setSelected(new Set())}>Limpar</button>
        </div>
        <div className="reglabel">Regiões</div>
        <div className="regions">
          {REGIONS.map((r) => <span key={r} className={"chip" + (regions.has(r) ? " on" : "")} onClick={() => toggleRegion(r)}>{r}</span>)}
        </div>
        {KINGDOMS.map((k) => <Kingdom key={k.id} {...k} />)}
      </aside>

      <main className="card mapwrap">
        <div className="maptop">
          <h1 style={{ margin: 0 }}>Brasil — riqueza de espécies</h1>
          <div className="scale">
            {SCALES.map(([m, lab]) => (
              <button key={m} className={scaleMode === m ? "on" : ""} onClick={() => setScaleMode(m)}>{lab}</button>
            ))}
          </div>
        </div>
        <svg ref={svgRef} className="map" viewBox="0 0 600 600" onMouseLeave={() => setTip(null)}>
          {paths.map((p) => {
            const cv = colorVal(p.uf);
            const inHL = highlightMask == null || (highlightMask & ufbit[p.uf]);
            const cls = "state" + (p.uf === pinned ? " sel" : "")
              + (highlightMask != null && inHL ? " hl" : "")
              + (!regionActive(p.uf) || (highlightMask != null && !inHL) ? " dim" : "");
            return (
              <path key={p.uf} d={p.d} className={cls}
                fill={cv == null ? "#1d2b3a" : rampColor(Math.min(1, cv))}
                onMouseMove={(e) => onMove(e, p.uf, p.name)}
                onClick={() => setPinned((u) => (u === p.uf ? null : p.uf))} />
            );
          })}
        </svg>
        {tip && (
          <div className="tip" style={{ left: tip.x, top: tip.y, opacity: 1 }}>
            {tip.name} ({tip.uf})<br /><b>{fmt(tip.v)}</b> espécies
          </div>
        )}
        <div className="legend">
          <span>{rel ? "0%" : "0"}</span>
          <div className="sw" style={{ background: `linear-gradient(90deg,${rampColor(0)},${rampColor(0.5)},${rampColor(1)})` }} />
          <span>{rel ? "100%" : fmt(ctx.mx)}</span>
          <span style={{ marginLeft: 8 }}>{rel ? "riqueza relativa (média por grupo)" : scaleMode === "log" ? "espécies (escala log)" : "espécies (grupos selecionados)"}</span>
        </div>
      </main>

      <aside className="card detail">
        {pinned ? (
          <>
            <h2>{paths.find((p) => p.uf === pinned)?.name} <small>{pinned}</small></h2>
            <div className="region">Região {REGION[pinned]}</div>
            <div className="total">{fmt(value(pinned))} <small>espécies (selecionadas)</small></div>
            {!selGroups.length && <p className="empty" style={{ marginTop: 12 }}>Nenhum grupo selecionado.</p>}
            {KINGDOMS.map((k) => {
              const gs = k.groups.filter((g) => selected.has(g.key));
              if (!gs.length) return null;
              return (
                <div key={k.id}>
                  <div className="grphead">{k.label}</div>
                  <div className="bars">
                    {gs.map((g) => <Bar key={g.key} label={g.label} val={data.data[pinned]?.[g.key] || 0} color={g.color} max={detailMax} />)}
                  </div>
                </div>
              );
            })}
          </>
        ) : (
          <div className="empty">
            <h2 style={{ marginBottom: 8 }}>Como usar</h2>
            <p>• Marque grupos de <b>Animais</b>, <b>Plantas e Fungos</b> — combine vários ou veja um só.</p>
            <p>• O mapa pinta cada estado pela soma das espécies. A escala <b>Absoluto/Log/Relativo</b> no topo evita que insetos dominem a cor.</p>
            <p>• Busque uma <b>espécie</b> pelo nome popular (ex.: <i>arara-azul</i>) para destacar os estados de ocorrência.</p>
            <p>• Clique num estado para o detalhamento por grupo.</p>
            <p style={{ marginTop: 10, fontSize: 12 }}>Números ao lado de cada grupo = total nacional de espécies com ocorrência registrada.</p>
          </div>
        )}
      </aside>
    </div>
  );
}
