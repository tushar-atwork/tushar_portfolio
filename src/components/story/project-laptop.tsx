"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { storyStore } from "@/lib/story/store";

const noSubscribe = () => () => {};

/**
 * The project showcase as a laptop window. Every project is ordinary HTML: before
 * JavaScript runs they are all listed; afterwards they become tabs. Scrolling the
 * story flips through them until the visitor picks one.
 */
export function ProjectLaptop({ names, panels }: { names: string[]; panels: React.ReactNode[] }) {
  const id = useId();
  const ready = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [selected, setSelected] = useState(0);
  const picked = useRef(false);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const follow = (e: Event) => { if (!picked.current) setSelected((e as CustomEvent<number>).detail); };
    window.addEventListener("story:project", follow);
    return () => window.removeEventListener("story:project", follow);
  }, []);
  useEffect(() => { storyStore.project = selected; }, [selected]);

  const choose = (i: number) => { picked.current = true; setSelected((i + names.length) % names.length); };
  const onKey = (e: React.KeyboardEvent) => {
    const next = { ArrowRight: selected + 1, ArrowLeft: selected - 1, Home: 0, End: names.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    choose(next);
    tabs.current[(next + names.length) % names.length]?.focus();
  };

  return (
    <div className="laptop">
      {ready && (
        <div className="laptop-tabs" role="tablist" aria-label="Projects" onKeyDown={onKey}>
          {names.map((name, i) => (
            <button key={name} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={`${id}-t${i}`} aria-controls={`${id}-p${i}`}
              aria-selected={i === selected} tabIndex={i === selected ? 0 : -1} onClick={() => choose(i)}>
              {name}
            </button>
          ))}
        </div>
      )}
      {panels.map((panel, i) => (
        <div key={names[i]} className="laptop-screen" id={`${id}-p${i}`} {...(ready ? { role: "tabpanel", "aria-labelledby": `${id}-t${i}`, tabIndex: 0, hidden: i !== selected } : {})}>
          {panel}
        </div>
      ))}
    </div>
  );
}
