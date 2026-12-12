export type Subject = 'DS' | 'CO' | 'OS' | 'CN';

export type SyllabusTag = 'core' | 'new' | 'extension';

export type SourceType = 'textbook' | 'real_exam' | 'simulated';

export type CardType = 'qa' | 'cloze' | 'choice';

export interface DiagramItem {
  id: string;
  url: string;
  caption?: string;
  placement: 'front' | 'back';
}

export interface ChoiceOption {
  label: 'A' | 'B' | 'C' | 'D';
  text: string;
}

export interface Card {
  id: string;
  subject: Subject;
  wangdaoPath: string[];
  syllabusPath: string[];
  orderIndex: number;
  syllabusTag: SyllabusTag;
  sourceType: SourceType;
  examYear?: string;
  cardType: CardType;
  front: string;
  options?: ChoiceOption[];
  correctOption?: 'A' | 'B' | 'C' | 'D';
  backConclusion: string;
  backDetail: string;
  diagrams?: DiagramItem[];
}

export type CardPatch = Partial<
  Pick<
    Card,
    'front' | 'backConclusion' | 'backDetail' | 'options' | 'correctOption' | 'syllabusTag'
  >
>;

export type RatingValue = 'again' | 'hard' | 'good';

export interface CardProgress {
  cardId: string;
  fsrsCard: Record<string, any>;
  isNewLearned: boolean;
  sessionHits: number;
  suspended: boolean;
  starred: boolean;
  note: string;
  customPatch?: CardPatch;
  lastReviewedAt?: string;
  lastWrongAt?: string;
  lastRating?: RatingValue;
}

export interface UserSettings {
  dailyNewLimit: number;
  dailyReviewLimit: number;
  newCardOrder: 'sequential' | 'random';
  includeExamCards: boolean;
  activeSubjectFilter: Subject | 'ALL';
  requestRetention: number;
  theme: 'system' | 'light' | 'dark';
  lastBackupAt?: string;
}

export interface DailyStats {
  date: string;
  newCompletedIds: string[];
  reviewedIds: string[];
  ratingCounts: {
    again: number;
    hard: number;
    good: number;
  };
}

export type CramSourceType =
  | 'starred'
  | 'recent_wrong'
  | 'syllabus_new'
  | 'exam_only'
  | 'chapter';

export interface CramConfig {
  source: CramSourceType;
  title: string;
  chapterPath?: string[];
  treeMode?: 'syllabus' | 'wangdao';
  subject?: Subject;
}

export const SUBJECT_META: Record<
  Subject,
  { name: string; shortName: string; scoreWeight: string; colorClass: string }
> = {
  DS: {
    name: '数据结构',
    shortName: '数据结构',
    scoreWeight: "45'",
    colorClass: 'text-sky-600 dark:text-sky-400',
  },
  CO: {
    name: '计算机组成原理',
    shortName: '计组',
    scoreWeight: "45'",
    colorClass: 'text-amber-600 dark:text-amber-400',
  },
  OS: {
    name: '操作系统',
    shortName: '操作系统',
    scoreWeight: "35'",
    colorClass: 'text-emerald-600 dark:text-emerald-400',
  },
  CN: {
    name: '计算机网络',
    shortName: '计网',
    scoreWeight: "25'",
    colorClass: 'text-indigo-600 dark:text-indigo-400',
  },
};

export const DEFAULT_USER_SETTINGS: UserSettings = {
  dailyNewLimit: 20,
  dailyReviewLimit: 200,
  newCardOrder: 'sequential',
  includeExamCards: true,
  activeSubjectFilter: 'ALL',
  requestRetention: 0.9,
  theme: 'system',
};
