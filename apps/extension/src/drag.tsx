import type { ReactNode } from "react";
export const nativeDrag = true;
export function DragSurface({
  children,
}: {
  children: ReactNode;
  onMove: (from: string, to: string) => void;
}) {
  return <>{children}</>;
}
export function DragItem({
  children,
}: {
  children: ReactNode;
  id: string;
  enabled: boolean;
}) {
  return <>{children}</>;
}

export function BoardDropZone({ children }: { id: string; enabled: boolean; children: ReactNode }) {
  return <>{children}</>;
}
