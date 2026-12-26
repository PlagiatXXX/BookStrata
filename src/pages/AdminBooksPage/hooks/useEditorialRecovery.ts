import { useEffect, useRef, useState } from "react";
import type { EditorialChanges } from "@/lib/adminBooksApi";
import { clearEditorCopies, discardEditorCopy, readEditorCopies, writeEditorCopy, type EditorCopy } from "@/lib/editorialRecovery";

interface RecoveryState {
  scope: string;
  copies?: EditorCopy[];
  unavailable?: boolean;
}

export function useEditorialRecovery(adminId: number, bookId: number, changes: EditorialChanges | null) {
  const scope = `${adminId}:${bookId}`;
  const [state, setState] = useState<RecoveryState>();
  const [copyId] = useState(() => crypto.randomUUID());
  const [selected, select] = useState<string>();
  const restored = useRef<EditorCopy | undefined>(undefined);
  const ready = state?.scope === scope;
  const copies = ready ? state.copies ?? [] : [];
  const copy = copies.find(item => item.copyId === selected) ?? copies[0];

  useEffect(() => {
    let active = true;
    readEditorCopies(adminId, bookId).then(
      copies => { if (active) setState({ scope, copies }); },
      () => { if (active) setState({ scope, unavailable: true }); },
    );
    return () => { active = false; };
  }, [adminId, bookId, scope]);

  useEffect(() => {
    if (!ready || !changes) return;
    let active = true;
    const source = restored.current;
    restored.current = undefined;
    writeEditorCopy(adminId, bookId, changes, copyId, source).catch(() => {
      if (active) setState({ scope, unavailable: true });
    });
    return () => { active = false; };
  }, [adminId, bookId, changes, ready, scope, copyId]);

  async function clear() {
    try {
      if (copy) await discardEditorCopy(copy);
      else await clearEditorCopies(adminId, bookId, copyId);
      setState({ scope });
    } catch {
      setState({ scope, unavailable: true });
    }
  }

  return {
    ready, unavailable: ready && !!state.unavailable, copies, copy, select,
    dismiss() { restored.current = copy; setState({ scope }); }, clear,
  };
}
