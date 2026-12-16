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
  /** Predict-Observe-Explain prompt guiding what to test in 3D */
  experimentPrompt?: string;
  cutaway?: boolean;
  afterburner?: boolean;
  reverser?: boolean;
  vtolAngle?: number;
  bypassRatio?: number;
  highlightStation?: EngineStationId;
}

export type Aero61SceneId = "atmosphere" | "pitot" | "venturi" | "magnus";

export interface Aero61Preset {
  scene: Aero61SceneId;
  title: string;
  caption: string;
  experimentPrompt?: string;
}

export interface AeroTermItem {
  term: string;
  meaning: string;
}

export type AeroBlock =
  | {
      type: "concept";
      title?: string;
      paragraphs: string[];
    }
  | {
      type: "callout";
      tone: "info" | "accent" | "warning";
      title: string;
      body: string;
    }
  | {
      type: "formula";
      label: string;
      latex: string;
      intuition: string;
      variables: Array<{ symbol: string; meaning: string; unit?: string }>;
    }
  | {
      type: "compare";
      title: string;
      columns: string[];
      rows: string[][];
    }
  | {
      type: "steps";
      title: string;
      items: Array<{ badge: string; title: string; detail: string }>;
    }
  | {
      type: "diagram3d";
      preset: Engine3DPreset;
    }
  | {
      type: "aero3d";
      preset: Aero61Preset;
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
  shortTitle: string;
  title: string;
  englishTitle: string;
  summary: string;
  whyLearn: string;
  examFocus: string[];
  terms: AeroTermItem[];
  blocks: AeroBlock[];
}

export type AeroUnitId = "aerodynamics" | "engines" | "ethics";

export type AeroQuestionType =
  | "Akış & Bernoulli"
  | "Aerostatik & Kuvvetler"
  | "Airfoil & Stall"
  | "Kanat Konfigürasyonu"
  | "Kontrol & Helikopter"
  | "İstasyon Profili"
  | "Karşılaştırma & Neden?"
  | "Sayısal & Oran"
  | "Mekanizma & Tuzak"
  | "Görev–Motor Seçimi"
  | "Kavram & Matris"
  | "NSPE & İlkeler"
  | "Etik İkilem"
  | "Vaka Analizi"
  | "Akademik Dürüstlük";

export interface AeroUnit {
  id: AeroUnitId;
  routeId: "aerodynamics" | "study" | "ethics";
  number: number;
  title: string;
  englishTitle: string;
  subtitle: string;
  courseCode: string;
  instructor: string;
  sections: AeroSection[];
  questions: AeroQuestion[];
}

export interface AeroQuestion {
  id: string;
  sectionId: string;
  questionType: AeroQuestionType;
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
