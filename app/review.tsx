import { useEffect, useRef, type ReactNode } from "react";
import type { Assessment } from "../lib/contracts/rfq";

const statusText = { eligible: "合格", needs_clarification: "待澄清", ineligible: "不合格" };
const statusIcon = { eligible: "✓", needs_clarification: "?", ineligible: "×" };
export function Status({ item }: { item: Pick<Assessment, "status"> }) {
  return <span className={"status " + item.status}><span aria-hidden="true">{statusIcon[item.status]}</span>{statusText[item.status]}</span>;
}

export function Section({ title, children, action, id }: { title: string; children: ReactNode; action?: ReactNode; id?: string }) {
  return <section id={id} className="section"><div className="section-heading"><h2>{title}</h2>{action}</div>{children}</section>;
}

export function Drawer({ title, children, onClose, footer }: { title: string; children: ReactNode; onClose: () => void; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { dialog?.close(); };
  }, []);
  return <dialog ref={ref} className="drawer" aria-labelledby="drawer-title" onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className="drawer-header"><h2 id="drawer-title">{title}</h2><button className="icon-button" onClick={onClose} aria-label="关闭">×</button></header>
    <div className="drawer-body">{children}</div>
    {footer && <footer className="drawer-footer">{footer}</footer>}
  </dialog>;
}
