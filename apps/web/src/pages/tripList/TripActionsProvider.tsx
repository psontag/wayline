import { Toast, ToastProvider, ToastViewport } from "@wayline/ui";
import { createContext, type ReactNode, useContext } from "react";
import { type TripActionsState, useTripActionsState } from "./useTripActions";

const TripActionsContext = createContext<TripActionsState | null>(null);

/**
 * Trip actions and their note. Above the screens, so Undo stays when the
 * user opens another one.
 */
export function TripActionsProvider({ children }: { children: ReactNode }) {
  const actions = useTripActionsState();
  const { note } = actions;
  return (
    <TripActionsContext.Provider value={actions}>
      <ToastProvider>
        {children}
        {note && (
          <Toast
            key={note.id}
            open
            onOpenChange={(on) => !on && actions.closeNote()}
            duration={8000}
            message={note.message}
            {...(note.action && { action: note.action })}
          />
        )}
        <ToastViewport />
      </ToastProvider>
    </TripActionsContext.Provider>
  );
}

export function useTripActions(): TripActionsState {
  const actions = useContext(TripActionsContext);
  if (!actions) throw new Error("useTripActions needs a TripActionsProvider");
  return actions;
}
