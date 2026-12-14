/**
 * The working desktop on the desk screen. Everything shown is published content,
 * and every frame is a pure function of `p` (0 to 1), so scrolling back rewinds it.
 * Decorative: the same content is in the page as ordinary HTML.
 */
import type { Ref } from "react";

export type ScreenData = {
  name: string;
  headline: string;
  skills: { category: string; names: string[] }[];
  projects: { slug: string; title: string; summary: string; technologies: string[] }[];
};

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const typed = (text: string, t: number) => text.slice(0, Math.round(text.length * clamp(t)));

function Terminal({ data, t }: { data: ScreenData; t: number }) {
  const lines = [
    { cmd: "whoami", out: [data.name, data.headline].filter(Boolean) },
    { cmd: "ls skills/", out: [data.skills.map((s) => `${s.category}/`).join("  ")] },
    { cmd: "cat skills/*", out: data.skills.map((s) => `${s.category}: ${s.names.join(", ")}`) },
  ];
  return (
    <>
      {lines.map((line, i) => {
        const local = t * lines.length - i;
        if (local <= 0) return null;
        return (
          <div key={line.cmd}>
            <p><span className="os-prompt">~ $</span> {typed(line.cmd, local / 0.35)}</p>
            {local > 0.45 && line.out.slice(0, Math.ceil(line.out.length * clamp((local - 0.45) / 0.45))).map((o) => <p key={o} className="os-out">{o}</p>)}
          </div>
        );
      })}
    </>
  );
}

function Browser({ data, t }: { data: ScreenData; t: number }) {
  const count = Math.min(4, data.projects.length);
  const at = Math.min(count - 1, Math.floor(t * count));
  const project = data.projects[at]!;
  const local = t * count - at;
  return (
    <>
      <p className="os-address">/projects/{typed(project.slug, local / 0.25)}</p>
      <ul className="os-tabs">{data.projects.slice(0, count).map((p, i) => <li key={p.slug} data-on={i === at || undefined}>{p.title}</li>)}</ul>
      <div className="os-page" style={{ opacity: clamp((local - 0.2) / 0.2) }}>
        <h4>{project.title}</h4>
        <p>{project.summary}</p>
        <ul className="os-tags">{project.technologies.slice(0, 8).map((x) => <li key={x}>{x}</li>)}</ul>
      </div>
    </>
  );
}

function Editor({ data, t }: { data: ScreenData; t: number }) {
  const list = (items: string[]) => items.map((x) => `    ${JSON.stringify(x)},`).join("\n");
  const code = `const developer = {\n  name: ${JSON.stringify(data.name)},\n  stack: [\n${list(data.skills.flatMap((s) => s.names).slice(0, 7))}\n  ],\n  shipped: [\n${list(data.projects.slice(0, 3).map((p) => p.title))}\n  ],\n};\n\nexport default developer;`;
  return (
    <>
      <pre>{typed(code, t / 0.8)}<span className="os-caret" /></pre>
      {t > 0.85 && <p className="os-ok">✓ compiled, ready to ship</p>}
    </>
  );
}

export function DeskScreen({ ref, data, p }: { ref: Ref<HTMLDivElement>; data: ScreenData; p: number }) {
  const apps = [
    { id: "terminal", label: "Terminal", show: data.skills.length > 0 || !!data.headline, body: (t: number) => <Terminal data={data} t={t} /> },
    { id: "browser", label: "Browser", show: data.projects.length > 0, body: (t: number) => <Browser data={data} t={t} /> },
    { id: "editor", label: "Editor", show: true, body: (t: number) => <Editor data={data} t={t} /> },
  ].filter((a) => a.show);
  const at = Math.min(apps.length - 1, Math.floor(p * apps.length));
  const app = apps[at]!;
  const local = clamp(p * apps.length - at);
  const minutes = 9 * 60 + Math.round(p * 110);
  // The pointer travels from the dock icon of this app into its window.
  const travel = clamp(local / 0.3);
  const dock = 50 + (at - (apps.length - 1) / 2) * 7;
  const cursor = { left: `${dock + (66 - dock) * travel}%`, top: `${93 - 52 * travel + Math.sin(local * 9) * 1.5}%` };
  return (
    <div ref={ref} className="desk-os" aria-hidden="true">
      <div className="os-bar"><span>{data.name}</span><span>{String(Math.floor(minutes / 60)).padStart(2, "0")}:{String(minutes % 60).padStart(2, "0")}</span></div>
      <div className="os-window" key={app.id}>
        <div className="os-title"><i /><i /><i /><span>{app.label}</span></div>
        <div className={`os-body os-${app.id}`}>{app.body(local)}</div>
      </div>
      <ul className="os-dock">{apps.map((a) => <li key={a.id} data-on={a === app || undefined}>{a.label}</li>)}</ul>
      <span className="os-cursor" style={cursor} />
    </div>
  );
}
