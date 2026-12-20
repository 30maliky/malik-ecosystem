export interface BodyViewPaths {
  vb: string;
  p: Record<string, string[]>;
}

export interface BodyGenderPaths {
  front: BodyViewPaths;
  back: BodyViewPaths;
}

export interface BodyPathsData {
  male: BodyGenderPaths;
  female: BodyGenderPaths;
}

declare const bodyPaths: BodyPathsData;
export default bodyPaths;
