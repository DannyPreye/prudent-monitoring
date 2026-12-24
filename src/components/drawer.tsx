"use client";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { Icon, type IconName } from "./icons";

const Close = createContext<(() => void) | null>(null);
/** Lets a form inside a side panel close it once it has saved. */
export const useDrawer = () => useContext(Close);

export function Drawer({ open, onClose, title, intro, children }: { open: boolean; onClose: () => void; title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId(), [filled, setFilled] = useState(false);
  if (open && !filled) setFilled(true);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    if (open) return;
    // Emptied after it has slid away, so it opens fresh next time.
    const t = setTimeout(() => setFilled(false), 300);
    return () => clearTimeout(t);
  }, [open]);
  return (
    <dialog ref={ref} className="drawer" aria-labelledby={id} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {filled && (
        <div className="p-5 pb-8 sm:p-7">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 id={id} className="text-xl tracking-[-0.018em]">{title}</h2>
              {intro && <div className="mt-1.5 text-soft">{intro}</div>}
            </div>
            <button type="button" className="-mt-1.5 -mr-2 grid size-11 shrink-0 place-items-center rounded-xl text-soft hover:bg-canvas hover:text-ink" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
          </div>
          <Close value={onClose}>{children}</Close>
        </div>
      )}
    </dialog>
  );
}

/** A button that opens a side panel. Links can open it too, by adding `do=` to the address. */
export function DrawerButton({ label, icon, look = "", title, intro, startOpen = false, children }: { label: string; icon?: IconName; /** Extra button classes: "second", "small", "risky". */ look?: string; title?: string; intro?: React.ReactNode; startOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(startOpen), [asked, setAsked] = useState(startOpen);
  if (asked !== startOpen) { setAsked(startOpen); if (startOpen) setOpen(true); }
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!startOpen) return;
    const url = new URL(window.location.href);
    for (const p of ["do", "alert", "commodity"]) url.searchParams.delete(p);
    window.history.replaceState(null, "", url);
  }, [startOpen]);
  return (
    <>
      <button type="button" className={`btn ${look}`} onClick={() => setOpen(true)}>{icon && <Icon name={icon} size={18} />}{label}</button>
      <Drawer open={open} onClose={close} title={title ?? label} intro={intro}>{children}</Drawer>
    </>
  );
}
