import { useState } from "react";
import { PromptField } from "../components/PromptModal";
import { ListPickerItem } from "../components/ListPickerModal";

export interface ActiveModal {
  title: string;
  fields: PromptField[];
  onSubmit: (values: Record<string, string>) => void;
}

export interface ActiveListPicker {
  title: string;
  items: ListPickerItem[];
  onPick: (id: string) => void;
}

export type ModalsApi = ReturnType<typeof useModals>;

/** The generic form dialog and list picker that commands open for their input. */
export function useModals() {
  const [activeModal, setActiveModal] = useState<ActiveModal | null>(null);
  const [activeListPicker, setActiveListPicker] = useState<ActiveListPicker | null>(null);

  return {
    activeModal,
    activeListPicker,
    openModal(title: string, fields: PromptField[], onSubmit: (values: Record<string, string>) => void) {
      setActiveModal({ title, fields, onSubmit });
    },
    closeModal() {
      setActiveModal(null);
    },
    openListPicker(title: string, items: ListPickerItem[], onPick: (id: string) => void) {
      setActiveListPicker({ title, items, onPick });
    },
    closeListPicker() {
      setActiveListPicker(null);
    }
  };
}
