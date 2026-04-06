import { create } from 'zustand';

type DraftState = {
  activeSurveyId: string | null;
  stepIndex: number;
  setActiveSurvey: (id: string | null, stepIndex?: number) => void;
  setStepIndex: (stepIndex: number) => void;
};

export const useSurveyDraftStore = create<DraftState>((set) => ({
  activeSurveyId: null,
  stepIndex: 0,
  setActiveSurvey: (id, stepIndex = 0) => set({ activeSurveyId: id, stepIndex }),
  setStepIndex: (stepIndex) => set({ stepIndex }),
}));
