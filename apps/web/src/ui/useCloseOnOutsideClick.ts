import { useEffect, useRef } from "react";

// A <details> menu stays open until its summary is clicked again; close it on any click elsewhere, as GitHub's do.
export function useCloseOnOutsideClick() {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function closeIfOutside(mouseEvent: MouseEvent) {
      const detailsElement = detailsRef.current;
      if (detailsElement?.open && !detailsElement.contains(mouseEvent.target as Node)) detailsElement.open = false;
    }
    document.addEventListener("mousedown", closeIfOutside);
    return () => document.removeEventListener("mousedown", closeIfOutside);
  }, []);
  return detailsRef;
}
