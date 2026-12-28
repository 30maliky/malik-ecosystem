export interface MathSection {
  id: number;
  code: string;
  title: string;
}

export interface MathQuestion {
  id: number;
  section: number;
  sectionTitle: string;
  sectionCode: string;
  source: string;
  isFinal: boolean;
  rawText: string;
  html: string;
}

export interface MathContentPayload {
  version: string;
  updatedAt: string;
  sections: MathSection[];
  questions: MathQuestion[];
}

export interface MathProgressState {
  schemaVersion?: number;
  solvedIds: number[];
  flaggedIds: number[];
  updatedAt: string;
}
