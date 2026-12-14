"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const FILE_NAME = "Tushar-Kumar-Resume.pdf";

const DownArrow = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v13M6 11l6 6 6-6M4 21h16" />
  </svg>
);

function Preview({ href, onClose }: { href: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Phones often cannot show a PDF inside a page; browsers say so here.
  const canShow = navigator.pdfViewerEnabled !== false;
  const src = href === "/resume" ? "/resume?view=1" : href;

  useEffect(() => {
    const node = dialog.current!;
    if (!node.open) node.showModal();
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => { root.style.overflow = before; };
  }, []);

  return (
    <dialog ref={dialog} className="resume-dialog" aria-label="Resume preview" onClose={onClose} onClick={(e) => { if (e.target === dialog.current) dialog.current.close(); }}>
      <div className="resume-dialog-box">
        <header>
          <h2>Resume</h2>
          <a className="button resume-download" href={href} download={FILE_NAME}><DownArrow /> Download</a>
          <button type="button" className="resume-close" aria-label="Close preview" onClick={() => dialog.current?.close()}>×</button>
        </header>
        {canShow
          ? <iframe src={`${src}#toolbar=0&navpanes=0&view=FitH`} title="Resume preview" />
          : (
            <p className="resume-fallback">
              This browser cannot preview PDFs here. <a href={src} target="_blank" rel="noopener noreferrer">Open it in a new tab</a> or download it.
            </p>
          )}
      </div>
    </dialog>
  );
}

/** Shows the resume first; downloading is a second, deliberate step. Without JavaScript it is a plain download link. */
export function ResumeButton({ href }: { href: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <a
        className="button button-secondary"
        href={href}
        download={FILE_NAME}
        aria-haspopup="dialog"
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || typeof HTMLDialogElement === "undefined") return;
          e.preventDefault();
          setOpen(true);
        }}
      >
        Download resume
      </a>
      {/* Outside the story chapters, which move and fade; inside the themed wrapper for its fonts. */}
      {open && createPortal(<Preview href={href} onClose={() => setOpen(false)} />, document.querySelector(".neon") ?? document.body)}
    </>
  );
}
