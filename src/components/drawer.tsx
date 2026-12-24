"use client";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { useAddress } from "./address";
import { Icon, type IconName } from "./icons";

const Close = createContext<(() => void) | null>(null);
/** Lets a form inside a side panel close it once it has saved. */
export const useDrawer = () => useContext(Close);

export function Drawer({
  open,
  onClose,
  title,
  intro,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId(),
    [filled, setFilled] = useState(false);
  if (open && !filled) setFilled(true);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // With a keyboard, start at the first field. On a touch screen that would cover the panel with keys.
      const field =
        matchMedia("(pointer: fine)").matches &&
        d.querySelector<HTMLElement>("input:not([type=hidden], [type=checkbox]), select, textarea");
      (field || d.querySelector<HTMLElement>("h2"))?.focus();
    }
    if (!open && d.open) d.close();
    if (open) return;
    // Emptied after it has slid away, so it opens fresh next time.
    const t = setTimeout(() => setFilled(false), 300);
    return () => clearTimeout(t);
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="drawer"
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {filled && (
        <div className="p-5 pb-8 sm:p-7">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 id={id} tabIndex={-1} className="text-xl tracking-[-0.018em] outline-none">
                {title}
              </h2>
              {intro && <div className="mt-1.5 text-soft">{intro}</div>}
            </div>
            <button
              type="button"
              className="-mt-1.5 -mr-2 grid size-11 shrink-0 place-items-center rounded-xl text-soft hover:bg-canvas hover:text-ink"
              aria-label="Close"
              onClick={onClose}
            >
              <Icon name="close" />
            </button>
          </div>
          <Close value={onClose}>{children}</Close>
        </div>
      )}
    </dialog>
  );
}

type DrawerButtonProps = {
  label: string;
  icon?: IconName;
  /** Extra button classes: "second", "small", "risky". */
  look?: string;
  title?: string;
  intro?: React.ReactNode;
  /** Lets a link open this panel, when the address asks for it with `do=` (and `alert=`). */
  opensOn?: { do: string; alert?: string };
  children: React.ReactNode;
};
/** A button that opens a side panel. */
export function DrawerButton({ label, icon, look = "", title, intro, opensOn, children }: DrawerButtonProps) {
  const [address, change] = useAddress(),
    [clicked, setClicked] = useState(false);
  const asked =
    !!opensOn && address.get("do") === opensOn.do && (!opensOn.alert || address.get("alert") === opensOn.alert);
  const close = useCallback(() => {
    setClicked(false);
    // Taken out of the address, so the same link can open the panel again.
    if (asked)
      change((p) => {
        for (const name of ["do", "alert", "commodity"]) p.delete(name);
      });
  }, [asked, change]);
  return (
    <>
      <button type="button" className={`btn ${look}`} onClick={() => setClicked(true)}>
        {icon && <Icon name={icon} size={18} />}
        {label}
      </button>
      <Drawer open={clicked || asked} onClose={close} title={title ?? label} intro={intro}>
        {children}
      </Drawer>
    </>
  );
}
