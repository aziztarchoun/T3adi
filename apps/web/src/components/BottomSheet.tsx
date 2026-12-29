import { useEffect, useRef } from "react";

export default function BottomSheet({
  children,
  onClose,
  label,
}: {
  children: React.ReactNode;
  onClose: () => void;
  label: string;
}) {
  const startY = useRef<number | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const focusable = dialog.querySelectorAll<HTMLElement>(
      'button, input, textarea, select, a[href], [tabindex]:not([tabindex="-1"])',
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    first?.focus();

    const handleTab = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    dialog.addEventListener("keydown", handleTab);
    return () => dialog.removeEventListener("keydown", handleTab);
  }, []);

  return (
    <div
      className="bottom-sheet-backdrop fixed inset-0 z-[1500] bg-[rgb(15_40_60/38%)]"
      onClick={onClose}
      onTouchStart={(event) => {
        startY.current = event.touches[0]?.clientY ?? null;
      }}
      onTouchEnd={(event) => {
        const endY = event.changedTouches[0]?.clientY;
        if (
          startY.current !== null &&
          endY !== undefined &&
          endY - startY.current > 80
        ) {
          onClose();
        }
        startY.current = null;
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="bottom-sheet-panel absolute bottom-0 left-0 right-0 mx-auto max-h-[calc(100dvh-4rem)] max-w-[440px] overflow-y-auto rounded-t-[22px] bg-white shadow-[0_-4px_20px_rgb(15_40_60/18%)]"
        onClick={(event) => event.stopPropagation()}
        onTouchStart={(event) => {
          startY.current = event.touches[0]?.clientY ?? null;
        }}
        onTouchEnd={(event) => {
          const endY = event.changedTouches[0]?.clientY;
          if (
            startY.current !== null &&
            endY !== undefined &&
            endY - startY.current > 80
          ) {
            onClose();
          }
          startY.current = null;
        }}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-1 mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[#C9D1D6]"
        />
        {children}
      </div>
    </div>
  );
}
