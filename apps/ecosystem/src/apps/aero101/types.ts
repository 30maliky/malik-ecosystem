export type EngineModel3DId =
  | "turbofan"
  | "turbojet"
  | "turboprop"
  | "ramjet"
  | "rocket"
  | "vtol";

export type EngineStationId =
  | "intake"
  | "fan"
  | "compressor"
  | "combustor"
  | "turbine"
  | "nozzle";

export interface Engine3DPreset {
  engine: EngineModel3DId;
  title: string;
  caption: string;
  cutaway?: boolean;
  afterburner?: boolean;
  reverser?: boolean;
  vtolAngle?: number;
  bypassRatio?: number;
  highlightStation?: EngineStationId;
}

export type AeroBlock =
  | {
      type: "text";
      paragraphs: string[];
    }
  | {
      type: "callout";
      tone: "info" | "accent" | "warning" | "tip";
      title: string;
      body: string;
    }
  | {
      type: "formula";
      label: string;
      latex: string;
      note?: string;
      variables?: Array<{ symbol: string; meaning: string; unit?: string }>;
    }
  | {
      type: "compare";
      title?: string;
      columns: string[];
      rows: string[][];
    }
  | {
      type: "steps";
      title: string;
      items: Array<{ title: string; detail: string; badge?: string }>;
    }
  | {
      type: "diagram3d";
      preset: Engine3DPreset;
    }
  | {
      type: "checkpoint";
      id: string;
      prompt: string;
      options: string[];
      correctIndex: number;
      explanation: string;
    };

export interface AeroSection {
  id: string;
  number: string;
  title: string;
  englishTitle: string;
  slideRange: string;
  summary: string;
  keyTakeaways: string[];
  blocks: AeroBlock[];
}

export interface AeroQuestion {
  id: string;
  sectionId: string;
  difficulty: "temel" | "orta" | "sınav";
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export type AeroQuestionStatus = "correct" | "wrong";

export interface AeroProgress {
  version: 1;
  completedSections: string[];
  checkpointAnswers: Record<string, number>;
  questionAnswers: Record<string, number>;
  questionStatus: Record<string, AeroQuestionStatus>;
  stats: {
    questionsSolved: number;
    questionsCorrect: number;
  };
}
