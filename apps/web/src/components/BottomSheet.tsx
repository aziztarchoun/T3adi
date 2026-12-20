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
      className="fixed inset-0 z-[1500] flex items-end justify-center bg-black/20 p-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]"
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
        className="w-full max-h-[calc(100dvh-1.5rem)] max-w-md overflow-y-auto rounded-[28px] bg-white shadow-[0_-8px_30px_rgba(15,23,42,0.22)] transition-transform duration-200"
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
        {children}
      </div>
    </div>
  );
}
